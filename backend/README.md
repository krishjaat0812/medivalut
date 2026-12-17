# MediVault ZK — Backend

Privacy-first, patient-controlled digital health locker for hackathon problem statement **EN2-58**.

> **Frontend handoff (Member 2):** talk to the `/api/...` endpoints below from ONE base URL. They implement ABDM-style HL7 FHIR R4-like interoperability, granular patient consent, a zero-leakage doctor gateway, real Groth16 ZKP verification and a tamper-aware audit log. The earlier full-MVP routes (`/auth`, `/records`, `/consents`, `/zkp`, ...) are still present and tested.

This is a working FastAPI backend with:

- JWT auth (patient / doctor / admin), bcrypt password hashing, refresh-token rotation, access-token denylist on logout
- Encrypted health-record storage (Fernet), upload validation, soft delete
- Full consent lifecycle (request, pending, approve, deny, revoke, expiry) enforced server-side
- Deterministic policy engine (no LLM) with allow/deny decisions and reason codes
- Selective disclosure through **real Circom + snarkjs Groth16 proofs** (private value < public threshold, without revealing the value)
- Tamper-evident **SHA-256 hash-chain audit log** (not a blockchain)
- Simulated break-glass emergency access (reason required, scope-limited, time-limited, fully audited)
- Mock ABDM adapter, clearly labelled as synthetic
- 28 automated pytest tests (all passing), including 6 Member 2 integration tests

## Member 2 API — Interoperable ABDM Locker (`/api`)

Base URL: `http://127.0.0.1:8000`. CORS is enabled for local frontend origins (`http://localhost:*` and `http://127.0.0.1:*`). The store is in-memory and is auto-seeded at startup, so the live demo never starts with an empty database.

### Seeded demo data

| Item | Value |
|---|---|
| Patient ABHA | `91-4821-7390-1104` (Aarav Sharma) |
| Doctor ID | `DR-JAIPUR-01` (Dr. Meera Rathore); second doctor `DR-JAIPUR-02` |
| SMS Hospital, Jaipur (`HIP-SMS-JAIPUR`) | `Observation` LDL lab report; synthetic private value `142`, ZKP claim threshold `150` -> public signals `["1", "150"]` |
| Fortis Escorts, Jaipur (`HIP-FORTIS-JAIPUR`) | `Immunization` (influenza vaccine) |
| Apollo Clinic, Jaipur (`HIP-APOLLO-JAIPUR`) | `AllergyIntolerance` + medication summary |
| AIIMS Jodhpur (`HIP-AIIMS-JODHPUR`) | Sensitive psychiatric `ClinicalImpression`; **default `HIDDEN`** |

All data is synthetic. Login accepts any `abhaId` for the demo; unknown IDs get a lightweight session.

### Endpoint list

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/login` | Body `{ abhaId, role: "patient"\|"doctor", name? }`; returns demo session object |
| POST | `/api/auth/register-consent` | Body `{ abhaId, consentGiven: true, name? }`; records initial locker registration consent timestamp |
| GET | `/api/hospitals` | Lists the 4 connected HIP nodes + FHIR R4-like compliance status |
| GET | `/api/patient/{abhaId}/records` | Unified FHIR R4-like `Bundle` from all 4 HIPs. Optional `?doctorId=` adds effective consent per record |
| POST | `/api/consent/update` | Body `{ abhaId, doctorId, mode: "HIDDEN"\|"ZKP_ONLY"\|"FULL_RECORD", hospitalId? or recordId?, expiresInMinutes? }` |
| POST | `/api/consent/revoke/{consentId}` | Immediately revokes consent; doctor access is cut off on the next request |
| GET | `/api/doctor/{doctorId}/patient/{abhaId}/view` | Zero-leakage doctor view enforced on the server |
| POST | `/api/zkp/prove` | Generates a **real Groth16 proof**. Body `{ abhaId?, doctorId?, recordId?, threshold?, value? }` |
| POST | `/api/zkp/verify` | Accepts ONLY `{ proof, publicSignals, claimMeta? }`. `200 { verified: true, verifyTimeMs }` or `400 { verified: false, error }` |
| POST | `/api/zkp/tamper-demo` | Tampers a proof (or generates a real one and tampers it) then returns `400 verified=false` with an audit event id |
| GET | `/api/patient/{abhaId}/audit-log?limit=200` | Newest-first patient audit events + SHA-256 hash-chain status |

### Consent modes (enforced server-side)

- `HIDDEN`: record is omitted completely from the doctor view JSON (no mask, no placeholder, zero trace). This is the default for every unconsented record and for the sensitive AIIMS record.
- `ZKP_ONLY`: raw `valueQuantity` is stripped from the FHIR resource. The doctor sees claim metadata (`zkpClaim`) and verification state (`NOT_VERIFIED`, `VERIFIED`, `TAMPERED_REJECTED`, `CLAIM_FALSE`) only. Available only for records with a ZKP claim (SMS Hospital Observation).
- `FULL_RECORD`: the specific FHIR resource is visible.
- `hospitalId` applies the mode to all patient records at one hospital; `recordId` targets one record. `expiresInMinutes` defaults to 60 when omitted. Expired or revoked consents grant zero records.

### ZKP wiring (no mocking)

- Proof generation and verification call the existing real Circom + snarkjs Groth16 engine in `app/services/zkp_service.py` (`backend/circuits/build/threshold_check.wasm`, `threshold_check_final.zkey`, `verification_key.json`) through untouched `scripts/generate_proof.js` and `scripts/verify_proof.js`.
- The circuit, build artifacts and verifier script are not modified. No `zk/` folder or `INTEGRATION_CONTRACT.md` existed in this workspace; the already-working Groth16 engine under `backend/` was reused directly.
- `/api/zkp/verify` rejects extra fields (so raw values such as `value` return `422`) and rejects raw-value keys inside `claimMeta`.
- When `recordId`/`abhaId` is sent to `/api/zkp/prove`, the server reads the private value from the seeded store. The raw value is never returned or logged.
- Each verification writes `ZKP_VERIFICATION` to the patient audit log with outcome `VERIFIED`, `TAMPERED_REJECTED` or `CLAIM_FALSE`. The audit log is a SHA-256 hash chain (tamper-aware prototype, not a blockchain).

### Quick demo flow with curl

```bash
BASE=http://127.0.0.1:8000

# 1. Login
curl -s -X POST $BASE/api/auth/login -H "Content-Type: application/json" \
  -d '{"abhaId":"91-4821-7390-1104","role":"patient"}'
curl -s -X POST $BASE/api/auth/login -H "Content-Type: application/json" \
  -d '{"abhaId":"DR-JAIPUR-01","role":"doctor"}'

# 2. Registration consent + hospitals + unified FHIR locker
curl -s -X POST $BASE/api/auth/register-consent -H "Content-Type: application/json" \
  -d '{"abhaId":"91-4821-7390-1104"}'
curl -s $BASE/api/hospitals
curl -s $BASE/api/patient/91-4821-7390-1104/records

# 3. Patient allows only a ZKP claim for the SMS Hospital lab report
curl -s -X POST $BASE/api/consent/update -H "Content-Type: application/json" \
  -d '{"abhaId":"91-4821-7390-1104","doctorId":"DR-JAIPUR-01","recordId":"sms-obs-ldl","mode":"ZKP_ONLY","expiresInMinutes":30}'

# 4. Doctor view: AIIMS is absent, SMS valueQuantity is stripped
curl -s $BASE/api/doctor/DR-JAIPUR-01/patient/91-4821-7390-1104/view

# 5. Real Groth16 prove -> verify
curl -s -X POST $BASE/api/zkp/prove -H "Content-Type: application/json" \
  -d '{"abhaId":"91-4821-7390-1104","doctorId":"DR-JAIPUR-01","recordId":"sms-obs-ldl"}' > /tmp/proof.json
# submit proof, publicSignals and claimMeta to POST /api/zkp/verify (or use /api/zkp/tamper-demo)

# 6. Tamper demo -> 400 verified=false and TAMPERED_REJECTED in the audit log
curl -s -X POST $BASE/api/zkp/tamper-demo -H "Content-Type: application/json" \
  -d '{"abhaId":"91-4821-7390-1104","doctorId":"DR-JAIPUR-01","recordId":"sms-obs-ldl"}'

# 7. Instant revoke (use consentId from step 3) and audit log
curl -s -X POST $BASE/api/consent/revoke/consent-1
curl -s $BASE/api/patient/91-4821-7390-1104/audit-log
```

### Member 2 tests

With the server running, an optional live end-to-end check is:

```bash
python scripts/demo_member2_flow.py
```

`python -m pytest tests/test_member2_integration.py -q` proves:

- Hidden AIIMS record never appears in the doctor view payload.
- `ZKP_ONLY` SMS record hides the raw reading while real Groth16 verification returns `200 verified=true`.
- A tampered proof returns `400 verified=false` and is recorded in the patient audit log as `TAMPERED_REJECTED`.
- Revoking consent immediately removes that hospital's record.
- Expired consent returns zero records for that hospital.
- Hospitals, login, registration consent and the unified 4-HIP FHIR bundle work.

## Disclaimer and limitations

- **ZKP limitation:** the threshold comparator proves a mathematical condition over a synthetic numeric input. It does **not** prove that a hospital or laboratory issued the underlying value. Production needs issuer-authenticated credentials, trusted keys, revocation handling and credential verification.
- The ZKP trusted setup in `scripts/setup_zkp.sh` is a local development ceremony only. Production needs a secure multi-party ceremony and secret management.
- The audit log is a **tamper-evident hash-chain prototype**, not a blockchain.
- SQLite, in-memory rate limiting, and derived Fernet keys are for local hackathon use only.
- ABDM integration is a **mock adapter** with synthetic data. It is not live ABDM and is not certified.
- All test and seed data is synthetic. Do not use real patient information.

## Project structure

```
backend/
  app/
    main.py                 FastAPI app, CORS, rate limit, routers
    deps.py                 auth dependencies and role guards
    core/
      config.py             env-based settings
      security.py           bcrypt hashing, JWT, refresh tokens
      encryption.py         Fernet file encryption
      rate_limit.py         in-memory per-IP rate limit middleware
      utils.py              naive UTC time helper
    db/
      database.py           SQLAlchemy engine/session/init
      models.py             10 tables with FKs, indexes, timestamps
    schemas/                Pydantic v2 request/response models
    api/
      auth.py patients.py records.py consents.py
      zkp.py audit.py policy.py emergency.py abdm.py health.py
    member2/                Member 2 /api ABDM locker (seeded store, consent gateway, ZKP wiring)
      store.py schemas.py service.py router.py
    services/
      auth_service.py consent_service.py record_service.py
      zkp_service.py audit_service.py policy_service.py abdm_adapter.py
  circuits/
    threshold_check.circom  self-contained LessThan(32) comparator circuit
    package.json            circom2 + snarkjs + circomlib
    build/                  compiled wasm, zkey, verification key (generated)
  scripts/
    setup_zkp.sh            compile circuit + local Groth16 setup
    generate_proof.js       proof generation (private value via stdin only)
    verify_proof.js         snarkjs verification
    seed.py                 synthetic demo accounts + sample record
    demo_flow.py            end-to-end live demo script
  storage/                  encrypted uploaded files
  tests/                    pytest suite
  requirements.txt
  .env.example
  README.md
```

## Database tables

`users`, `patient_profiles`, `doctor_profiles`, `health_records`, `consent_requests`, `consent_permissions`, `proof_verifications`, `audit_logs`, `emergency_access_logs`, `refresh_tokens`, `token_denylist`.

Tables are created automatically at startup and by `scripts/seed.py`. To reset the database, delete `backend/medivault.db` and rerun the seed script.

## Setup and run (exact commands)

Prerequisites: Python 3.11+, Node.js 18+, npm. On this machine Python 3.13 and Node 24 are installed.

### 1. Go to the backend folder

```bash
cd backend
```

### 2. Create a virtual environment and install Python dependencies

Windows (Git Bash):

```bash
python -m venv .venv
source .venv/Scripts/activate
python -m pip install -r requirements.txt
```

macOS / Linux:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

(If you prefer not to use a venv, `python -m pip install -r requirements.txt` also works.)

### 3. Environment variables

```bash
cp .env.example .env
```

For production, set a strong `SECRET_KEY` and an explicit `FERNET_KEY`. For local demo, defaults work.

### 4. ZKP circuit setup (compile + local trusted setup)

```bash
bash scripts/setup_zkp.sh
```

This installs `circom2`/`snarkjs`/`circomlib` into `circuits/node_modules`, compiles `threshold_check.circom`, runs the local Groth16 setup, and writes `circuits/build/threshold_check.wasm`, `threshold_check_final.zkey`, and `verification_key.json`.

### 5. Initialize the database and seed synthetic demo accounts

```bash
python scripts/seed.py
```

Demo login credentials (synthetic only):

| Role | Email | Password |
|---|---|---|
| Admin | `admin@medivault.example.com` | `Admin@12345` |
| Patient | `patient@medivault.example.com` | `Patient@12345` |
| Doctor | `doctor@medivault.example.com` | `Doctor@12345` |
| Doctor 2 | `doctor2@medivault.example.com` | `Doctor@12345` |

The seeded patient has a synthetic lab record and `synthetic_metric_value = 42` (an integer used for the ZKP demo).

### 6. Start the server

```bash
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

- API base URL: http://127.0.0.1:8000
- Swagger UI: http://127.0.0.1:8000/docs
- Health check: http://127.0.0.1:8000/health

### 7. Run the tests

```bash
python -m pytest
```

Tests use their own SQLite file and storage folder, set via `tests/conftest.py`.

### 8. Optional: live end-to-end demo

With the server running and seeded:

```bash
python scripts/demo_flow.py
```

## API endpoints

All routes except `/health`, `/auth/register`, `/auth/login`, `/auth/refresh` require `Authorization: Bearer <access_token>`.

### Auth
- `POST /auth/register` — register patient or doctor (admin cannot self-register)
- `POST /auth/login` — JSON body `{email, password}` returns access + refresh tokens
- `POST /auth/refresh` — rotate refresh token
- `GET /auth/me` — current user
- `POST /auth/logout` — revokes access token (jti denylist) and optional refresh token

### Patients
- `GET /patients/me` — own profile (patient only)
- `PUT /patients/me` — update own profile (patient only)

### Records
- `POST /records/upload` — multipart: `file`, `title`, `category`, `description` (patient only)
- `GET /records` — patient: own records; doctor: requires `patient_id` and returns only consented records; admin: metadata list
- `GET /records/{record_id}` — metadata only (no contents)
- `GET /records/{record_id}/download` — decrypted file (owner or consented doctor)
- `DELETE /records/{record_id}` — soft delete (owner only)

Doctors pass `?purpose=treatment` (or another allowed purpose); `?purpose=emergency` uses an active break-glass emergency access.

### Consents
- `POST /consents/request` — doctor creates request (`patient_id`, `record_id` or `category`, `purpose`, optional `expires_at`, `can_download`)
- `GET /consents/pending` — patient's pending requests
- `GET /consents/history` — patient/doctor own history; admin all
- `POST /consents/{consent_id}/approve` — patient approves (optional body `{expires_at, note}`)
- `POST /consents/{consent_id}/deny` — patient denies
- `POST /consents/{consent_id}/revoke` — patient revokes an approved consent

### ZKP / selective disclosure
- `POST /zkp/verify` — doctor submits `{patient_id, purpose, proof_type: "threshold_below", threshold, proof, public_signals, record_id?, category?}`. Runs real snarkjs verification, checks public signals, requires active consent with `selective_disclosure` permission, returns only `{verified, proof_type, threshold, public_result, verification_id, reason}`.
- `GET /zkp/status` — circuit/toolchain status

Generate a proof locally without sending the private value:

```bash
echo '{"value":42,"threshold":100,"out_dir":"../circuits/build/proofs/demo"}' | node scripts/generate_proof.js
```

The private value is read from stdin and is never logged or returned.

### Policy
- `POST /policy/evaluate` — deterministic decision `{patient_id, purpose, action, record_id?, category?}` where action is `view_metadata`, `download_record`, or `selective_disclosure`. Returns `{allow, decision, reason_code, reason, consent_id, emergency}`.

### Audit
- `GET /audit/logs` — admin: all events; other users: only their own events. Filters: `action`, `resource_type`, `limit`, `offset`
- `GET /audit/verify` — recomputes the SHA-256 hash chain and reports `{valid, total_events, first_invalid_id, message}`

### Emergency (break-glass)
- `POST /emergency/request` — doctor only: `{patient_id, reason, scope?, duration_minutes?}`. Default scope = `general,lab_report,prescription`, max 240 minutes. Clearly logged as emergency.
- `GET /emergency/history` — doctor/patient own entries; admin all

### ABDM (mock)
- `GET /abdm/status` — reports mock mode
- `GET /abdm/mock/records/{abha_id}` — doctor/admin, labelled synthetic mock data

### Health
- `GET /health`

## Consent and policy enforcement rules

- Consent is tied to one doctor, one patient, one purpose, one record or category, and an expiry.
- Consent status must be `approved`, not expired, purpose must match, category/record must match, and the action (`view_metadata`, `download_record`, `selective_disclosure`) must be permitted.
- Denied, pending, revoked, and expired consents never grant access.
- Patient ownership is checked on every record endpoint.
- Doctors need a valid doctor profile (license number).
- Emergency access requires an explicit `purpose=emergency` request, an active unexpired break-glass log, and only covers the allowed scope. It never silently bypasses consent checking for normal purposes.
- All decisions are deterministic and enforced on the server.

## Test coverage (must actually run)

Tests cover: registration/login, refresh rotation and logout invalidation, role protection, record ownership isolation, upload validation, encryption at rest, consent approve/deny/revoke/expiry, doctor access without consent, selective disclosure, valid ZKP proof, tampered ZKP proof, threshold-not-met proof, public-signal mismatch, audit-chain integrity and tamper detection, emergency access logging and expiry, policy rejection reasons, health and mock ABDM. Member 2 tests additionally cover the `/api` ABHA login, registration consent, 4-HIP FHIR bundle, HIDDEN/ZKP_ONLY/FULL_RECORD gateway, consent expiry/revocation and tamper-aware ZKP audit logging.

Run them with `python -m pytest`.

## Security notes

- Passwords are hashed with bcrypt. Plaintext passwords are never stored or returned.
- Secrets come from environment variables; no hardcoded secrets.
- Uploads are validated by extension, content type, magic bytes, and size limit (default 5 MB).
- Stored files are Fernet-encrypted; metadata responses never include stored paths or contents.
- Private ZKP witness values are never logged or returned.
- Error messages are generic for auth failures and unhandled errors.
- CORS origins are configured via `CORS_ORIGINS`.

## Database migrations

This prototype uses `Base.metadata.create_all()` at startup (and in `scripts/seed.py`). For production, add Alembic migrations against PostgreSQL and move secrets to a secret manager.

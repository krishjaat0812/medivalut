# API integration notes

Base URL: `process.env.NEXT_PUBLIC_API_BASE_URL` (default `http://127.0.0.1:8000`).

All authenticated calls send `Authorization: Bearer <access_token>`. The client strips trailing slashes and handles FastAPI error shapes (`detail` string or validation list).

**Important:** no `API_CONTRACT.md` was available when this frontend was built. The shapes below are what the client currently sends and expects. Response normalizers in `src/lib/api.ts` accept several common aliases. Update them if the real contract differs.

## Auth

### `POST /auth/register`
Request:
```json
{ "name": "Asha Verma", "email": "asha@example.com", "password": "secret123", "role": "patient" }
```
Role is `patient` or `doctor`.

### `POST /auth/login`
Request:
```json
{ "email": "asha@example.com", "password": "secret123" }
```
Expected response (aliases accepted: `token`, `accessToken`, `jwt` for the token):
```json
{
  "access_token": "jwt...",
  "token_type": "bearer",
  "user": { "id": "u1", "name": "Asha Verma", "email": "asha@example.com", "role": "patient" }
}
```
If register returns no token, the client calls login right after.

### `GET /auth/me`
Response: a user object, or `{ "user": { ... } }`. Role is normalised: anything containing "doctor" or "physician" maps to `doctor`, else `patient`.

## Patient

### `GET /patients/me`
Response: flat profile or `{ "profile": {...} }` / `{ "patient": {...} }`.
Accepted fields: `id`, `full_name` or `name`, `email`, `date_of_birth`, `blood_group`, `phone`, `address`, `emergency_contact`.

### `PUT /patients/me`
Request body:
```json
{
  "full_name": "Asha Verma",
  "name": "Asha Verma",
  "date_of_birth": "1998-04-12",
  "blood_group": "O+",
  "phone": "+91...",
  "address": "Bhopal",
  "emergency_contact": "..."
}
```
The client sends both `full_name` and `name` so either convention works. If the backend model forbids extra fields, remove the unused key in `patientApi.update`.

## Records

### `POST /records/upload`
`multipart/form-data` with:
- `file` (required)
- `title` (optional)
- `category` (optional)

Expected response: record object, or `{ "record": {...} }`.

### `GET /records`
Response: array, or `{ "items" | "records" | "data" | "results": [...] }`.

Record fields normalised: `id` (or `record_id`), `title` (or `name`/`filename`), `file_name` (or `filename`/`original_filename`), `file_type` (or `mime_type`/`content_type`), `category` (or `record_type`), `size_bytes`, `encrypted` (or `is_encrypted`), `status`, `created_at` (or `uploaded_at`).

### `GET /records/{record_id}`
Same record shape.

### `DELETE /records/{record_id}`
Any 2xx response, including `204`.

## Consents

### `POST /consents/request` (doctor)
```json
{
  "patient_id": "p1",
  "doctor_id": "d1",
  "record_id": "r1",
  "claim": "hba1c",
  "purpose": "Confirm diabetes control",
  "expires_at": "2026-12-20T10:00:00.000Z"
}
```
`doctor_id` and `record_id` are not sent from the doctor form; `patient_id` is required.

### `GET /consents/pending`
Response: array or `{ "items" | "consents" | "requests": [...] }`. Used for the patient's pending incoming requests and the doctor's open requests.

### `GET /consents/history`
Response: array or `{ "items" | "consents" | "history": [...] }`. Used for the patient's consent list and the doctor's access history.

### `POST /consents/{id}/approve`
Empty JSON body `{}`. Expected response: consent object or `{ "consent": {...} }`.

### `POST /consents/{id}/deny`
Empty JSON body `{}`.

### `POST /consents/{id}/revoke`
Empty JSON body `{}`.

Consent fields normalised: `id` (or `consent_id`/`request_id`), `doctor_name` (or nested `doctor.name`/`doctor.full_name`), `patient_name` (or nested `patient.name`), `claim` (or `claim_type`/`requested_claim`), `scope`, `requested_information`, `purpose` (or `reason`), `status`, `expires_at` (or `expiry`), `created_at` (or `requested_at`), `record_title`, `record_id`, `patient_id`, `doctor_id`.

## ZKP

### `POST /zkp/verify`
Request:
```json
{
  "claim": "hba1c",
  "threshold": 6.5,
  "private_value": 6.8,
  "operator": ">="
}
```
Expected response (flat or under `result`/`data`):
```json
{
  "verified": true,
  "proof_id": "optional-proof-id",
  "message": "optional message"
}
```
The UI shows success only when `verified` (or `valid`/`success`) is `true`. A response without that boolean is treated as not verified.

## Audit

### `GET /audit/logs`
Response: array or `{ "items" | "logs" | "audit_logs": [...] }`.
Accepted fields: `id`, `action` (or `event`/`event_type`), `actor` (or `user_name`), `actor_role` (or `role`), `target` (or `resource`/`record_id`), `details` (or `description`), `created_at` (or `timestamp`), `hash`.

### `GET /audit/verify`
Expected response: `{ "valid": true }` (also accepts `verified` or `intact`, flat or under `result`). Optional: `message`, `checked` or `count`.

## Policy

### `POST /policy/evaluate`
Request:
```json
{ "patient_id": "p1", "claim": "hba1c", "purpose": "..." }
```
Expected response: `{ "allowed": true }` (also accepts `permitted` or `valid`, flat or under `result`), optional `reasons: string[]`.

## Upgrade endpoints (ASSUMED — not confirmed)

No `INTEGRATION_CONTRACT.md`, `backend/API_DOCS.md`, backend routes or `zk/python/api.py` were present in this workspace. The original endpoints above were also assumed. The endpoints below were added for the upgrade and must be checked against the real FastAPI routes before the demo. Every screen shows the real HTTP status and server error when a call fails.

### `GET /health` (no auth)
Used by the mode switcher header for the backend and Groth16 status.
Accepted fields: `status`, `groth16_ready` / `zkp_ready` / `zkp_engine.ready` / `zkp_engine.status` / `groth16.ready` / `zkp.ready`.
`true` or strings like `ready` / `ok` mean ready; `false` or `unavailable` / `down` mean not ready; missing means unknown.

### `PATCH /records/{record_id}/authorization`
Request body: `{ "authorization": "hidden" | "zkp_only" | "full_record" }`.
Expected response: record object or `{ "record": {...} }`.
Record fields read by the UI (accepted aliases): `hospital` (`hospital_name`, `issuer`, `facility`), `fhir_resource_type` (`resource_type`, `fhir.fhir_resourceType`), `fhir_resource_id` (`fhir_id`, `fhir.id`), `authorization` (`access_policy`, `disclosure`, `visibility`), `sensitive` (`is_sensitive`), `fhir` (`fhir_resource_json`, `fhir_resource`).

### `POST /records/{record_id}/revoke`
Empty JSON body `{}`. Expected response: record object or `{ "record": {...} }`.

### `POST /zkp/generate`
Request body: `{ "claim": "hba1c", "private_value": 5.8, "threshold": 6.5, "operator": "<" }`.
Expected response (flat or under `proof` / `groth16_proof` / `groth16` / `result` / `data`):
```json
{
  "proof": { "pi_a": [...], "pi_b": [...], "pi_c": [...] },
  "publicSignals": [...],
  "proofTimeMs": 421,
  "proof_id": "optional"
}
```
Accepted time aliases: `proof_time_ms`, `time_ms`, `elapsed_ms`, `duration_ms`, `generation_time_ms`. Accepted signal aliases: `public_signals`, `public_inputs`.
If `pi_a`, `pi_b`, `pi_c` are missing, the UI shows an error and no proof.

### `POST /zkp/share`
Request body = the exact public proof payload:
```json
{ "claim": "hba1c", "threshold": 6.5, "operator": "<", "proof": { "pi_a": [], "pi_b": [], "pi_c": [] }, "publicSignals": [] }
```
The private value is never included. The header `Zero-Leakage Payload Inspector` shows this exact object. Any 2xx response counts as sent.

### `POST /zkp/verify-proof`
Request body: `{ "proof": { "pi_a": [], "pi_b": [], "pi_c": [] }, "publicSignals": [], "claim": "hba1c", "threshold": 6.5, "operator": "<" }`.
The UI reads `verified` (or `valid` / `success`) and `verifyTimeMs` (or `verify_time_ms` / `time_ms`). The HTTP status and raw response body are shown as returned, including for non-2xx responses.
The tamper test changes one valid coordinate of `pi_a` (subtracts 1 from the first field element) before sending.

### Patient profile additions (`GET /patients/me`, `PUT /patients/me`)
Fields read: `abha_id` (`abha`, `abha_number`, `health_id`), `hospital` (`hospital_name`, `connected_hospital`), `fhir_r4` (`fhir_enabled`, `fhir`).

### Synthetic hospital records
The four hospital cards (SMS Hospital Jaipur, Fortis Escorts, Apollo Clinic, AIIMS Jodhpur) are built into the frontend in `src/lib/syntheticRecords.ts`. They are labelled `Synthetic demo data` in the UI and are never merged into backend records. The AIIMS sensitive card is hidden by default.

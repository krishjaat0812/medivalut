"""FastAPI routes for the Member 2 backend, mounted under /api."""
from __future__ import annotations

from fastapi import APIRouter, Query
from fastapi.responses import JSONResponse

from app.member2 import service
from app.member2.schemas import (
    ConsentUpdateRequest,
    LoginRequest,
    RegisterConsentRequest,
    TamperDemoRequest,
    ZKPProveRequest,
    ZKPVerifyRequest,
)

router = APIRouter(prefix="/api", tags=["member2-abdm-locker"])


# ---------------------------------------------------------------------------
# 1. Lightweight ABHA login & registration consent
# ---------------------------------------------------------------------------
@router.post("/auth/login", summary="Lightweight ABHA demo login")
def login(payload: LoginRequest):
    """Login with `{ abhaId, role: "patient" | "doctor", name? }`.

    Seeded demo IDs: patient `91-4821-7390-1104`, doctor `DR-JAIPUR-01`.
    Unknown IDs get a lightweight demo session too so the live demo never blocks.
    """
    return service.login(payload)


@router.post("/auth/register-consent", summary="Record initial locker registration consent")
def register_consent(payload: RegisterConsentRequest):
    """Record the patient's initial locker registration consent timestamp."""
    return service.register_consent(payload)


# ---------------------------------------------------------------------------
# 2. Multi-hospital FHIR interoperability
# ---------------------------------------------------------------------------
@router.get("/hospitals", summary="Connected interoperable HIP nodes")
def hospitals():
    """Show the 4 connected hospital nodes and their FHIR R4-like compliance status."""
    return service.list_hospitals()


@router.get("/patient/{abhaId}/records", summary="Patient unified FHIR locker bundle")
def patient_records(
    abhaId: str,
    doctorId: str | None = Query(default=None, description="Optional: include effective consent per record for this doctor"),
):
    """Return the patient's unified FHIR R4-like Bundle from all 4 HIP nodes."""
    return service.patient_records(abhaId, doctor_id=doctorId)


# ---------------------------------------------------------------------------
# 3. Patient consent, granular access & instant revocation
# ---------------------------------------------------------------------------
@router.post("/consent/update", summary="Set per-hospital or per-record consent mode")
def consent_update(payload: ConsentUpdateRequest):
    """Set HIDDEN, ZKP_ONLY or FULL_RECORD access for one doctor.

    Use `hospitalId` to apply the mode to all patient records at one hospital,
    or `recordId` for one record. `expiresInMinutes` sets a time-bound expiry.
    """
    return service.update_consent(payload)


@router.post("/consent/revoke/{consentId}", summary="Immediately revoke a consent")
def consent_revoke(consentId: str):
    """Revoke a consent. Doctor access is cut off immediately on the next request."""
    return service.revoke_consent(consentId)


# ---------------------------------------------------------------------------
# 4. Zero-leakage doctor / verifier gateway
# ---------------------------------------------------------------------------
@router.get(
    "/doctor/{doctorId}/patient/{abhaId}/view",
    summary="Doctor view with server-enforced consent",
)
def doctor_view(doctorId: str, abhaId: str):
    """Return only records the patient allows for this doctor.

    - `HIDDEN` records are omitted completely (zero trace in JSON).
    - `ZKP_ONLY` records have raw `valueQuantity` stripped and expose claim metadata.
    - Revoked or expired consents return no record for that hospital.
    """
    return service.doctor_view(doctorId, abhaId)


# ---------------------------------------------------------------------------
# 5. ZKP wiring + tamper-aware audit log
# ---------------------------------------------------------------------------
@router.post("/zkp/prove", summary="Generate a real Groth16 threshold proof")
def zkp_prove(payload: ZKPProveRequest):
    """Generate a real Circom/snarkjs Groth16 proof.

    When `recordId`/`abhaId` is given, the server reads the stored synthetic lab
    value privately. The raw value is never returned or logged. For standalone
    tests, send `{ value, threshold }` without a record.
    """
    return service.prove_zkp(payload)


@router.post("/zkp/verify", summary="Verify a Groth16 proof (no raw medical values)")
def zkp_verify(payload: ZKPVerifyRequest):
    """Verify a proof with only `{ proof, publicSignals, claimMeta? }`.

    Returns `200 { verified: true, verifyTimeMs }` for a genuine proof.
    Returns `400 { verified: false, error }` for a tampered/invalid proof.
    Every verification is written to the patient's tamper-aware audit log.
    """
    status_code, body = service.verify_zkp(payload)
    return JSONResponse(status_code=status_code, content=body)


@router.post("/zkp/tamper-demo", summary="Tamper a real proof and show rejection")
def zkp_tamper_demo(payload: TamperDemoRequest):
    """Tamper a proof (or generate a fresh real proof and tamper it), then verify.

    Returns `400 { verified: false, error, tamperDemo: true, auditEventId }`.
    The rejection is logged as `TAMPERED_REJECTED` in the patient's audit log.
    """
    status_code, body = service.tamper_demo(payload)
    return JSONResponse(status_code=status_code, content=body)


@router.get("/patient/{abhaId}/audit-log", summary="Patient audit log (tamper-aware)")
def patient_audit_log(
    abhaId: str,
    limit: int = Query(default=200, ge=1, le=500),
):
    """Return patient audit events newest-first with SHA-256 hash-chain status.

    Logs doctor access attempts, consent grants/revocations, and ZKP
    verifications (`VERIFIED`, `TAMPERED_REJECTED`, `CLAIM_FALSE`).
    """
    return service.audit_log(abhaId, limit=limit)

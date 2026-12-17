"""Business logic for the Member 2 ABDM/locker API.

Real Groth16 proof generation and verification come from Member 3's engine
mounted in ``app.services.zkp_service``. Nothing in the circuit, build output
or verifier script is modified here.
"""
from __future__ import annotations

import copy
import json
import shutil
import tempfile
import time
from pathlib import Path
from typing import Any

from app.member2 import store as st
from app.member2.schemas import (
    ConsentUpdateRequest,
    LoginRequest,
    RegisterConsentRequest,
    TamperDemoRequest,
    ZKPProveRequest,
    ZKPVerifyRequest,
)
from app.member2.store import Member2Error, public_claim
from app.services import zkp_service

store = st.member2_store


# ---------------------------------------------------------------------------
# Auth / registration consent / hospitals / patient bundle
# ---------------------------------------------------------------------------
def login(payload: LoginRequest) -> dict[str, Any]:
    return store.login(payload.abhaId, payload.role, payload.name)


def register_consent(payload: RegisterConsentRequest) -> dict[str, Any]:
    if not payload.consentGiven:
        raise Member2Error(400, "consentGiven must be true to record registration consent")
    return store.register_consent(payload.abhaId, payload.name)


def list_hospitals() -> dict[str, Any]:
    return store.get_hospitals()


def patient_records(abha_id: str, doctor_id: str | None = None) -> dict[str, Any]:
    return store.get_patient_bundle(abha_id, doctor_id=doctor_id)


# ---------------------------------------------------------------------------
# Consent
# ---------------------------------------------------------------------------
def update_consent(payload: ConsentUpdateRequest) -> dict[str, Any]:
    return store.update_consent(
        abha_id=payload.abhaId,
        doctor_id=payload.doctorId,
        mode=payload.mode,
        hospital_id=payload.hospitalId,
        record_id=payload.recordId,
        expires_in_minutes=payload.expiresInMinutes,
    )


def revoke_consent(consent_id: str) -> dict[str, Any]:
    return store.revoke_consent(consent_id)


def doctor_view(doctor_id: str, abha_id: str) -> dict[str, Any]:
    bundle, _audit_id = store.get_doctor_view(doctor_id.strip(), abha_id.strip())
    return bundle


def audit_log(abha_id: str, limit: int = 200) -> dict[str, Any]:
    return store.get_audit_log(abha_id.strip(), limit=limit)


# ---------------------------------------------------------------------------
# ZKP helpers (real Circom + snarkjs Groth16)
# ---------------------------------------------------------------------------
def _generate_real_proof(private_value: int, threshold: int) -> tuple[dict[str, Any], list[str], float]:
    tmp_dir = tempfile.mkdtemp(prefix="medivault_m2_proof_")
    started = time.perf_counter()
    try:
        result = zkp_service.generate_proof(private_value, threshold, out_dir=tmp_dir)
        proof = json.loads(Path(result["proofFile"]).read_text(encoding="utf-8"))
        signals = json.loads(Path(result["publicFile"]).read_text(encoding="utf-8"))
    except zkp_service.ZKPError as exc:
        raise Member2Error(503, f"ZKP engine unavailable: {exc}") from exc
    except OSError as exc:
        raise Member2Error(503, "ZKP proof generation failed to write proof output") from exc
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)
    elapsed_ms = round((time.perf_counter() - started) * 1000, 2)
    return proof, [str(s) for s in signals], elapsed_ms


def _meta_str(meta: dict[str, Any], *keys: str) -> str | None:
    for key in keys:
        value = meta.get(key)
        if value is None:
            continue
        text = str(value).strip()
        if text:
            return text
    return None


def _prepare_proof_context(
    *,
    abha_id: str | None,
    doctor_id: str | None,
    record_id: str | None,
    threshold: int | None,
    value: int | None,
) -> tuple[int, int, dict[str, Any], dict[str, Any] | None]:
    """Resolve the private value without ever returning or logging it.

    - If a record / patient is given, the server reads the stored synthetic lab
      reading from the seeded store. The raw value never goes to the client.
    - If no record is given, a standalone value can be used by the proof helper.
    """
    rec: dict[str, Any] | None = None
    if record_id or abha_id:
        rec = store.get_claim_record(abha_id, record_id)
        if rec is not None and not rec.get("claim"):
            if value is None:
                raise Member2Error(
                    400, "Record has no ZKP claim. Provide value for a standalone proof."
                )
            rec = None
        elif rec is None and value is None:
            raise Member2Error(404, "No ZKP claim record found for this patient")

    if rec is None and value is None:
        # Demo-friendly default: seeded patient's SMS Hospital Observation.
        rec = store.get_claim_record(st.DEFAULT_PATIENT_ABHA, None)
        if rec is None:
            raise Member2Error(503, "Seeded ZKP claim record is missing")

    if rec is not None and rec.get("claim"):
        claim = rec["claim"]
        record_threshold = int(claim["threshold"])
        if threshold is not None and int(threshold) != record_threshold:
            raise Member2Error(
                400,
                "threshold must match the record's ZKP claim threshold "
                f"({record_threshold}). Omit recordId for a standalone proof.",
            )
        threshold = record_threshold
        private_value = int(claim["privateValue"])
        claim_meta = public_claim(claim) or {}
        claim_meta.update(
            {
                "threshold": threshold,
                "abhaId": rec["abhaId"],
                "recordId": rec["recordId"],
                "hospitalId": rec["hospitalId"],
                "hospitalName": rec["hospitalName"],
            }
        )
        if doctor_id:
            claim_meta["doctorId"] = doctor_id
        return private_value, threshold, claim_meta, rec

    # Standalone proof helper (still real Groth16).
    if value is None:
        raise Member2Error(400, "Provide a ZKP-enabled record or a private value")
    if threshold is None:
        threshold = st.SMS_THRESHOLD
    claim_meta: dict[str, Any] = {
        "claimId": f"standalone-below-{threshold}",
        "claimType": "threshold_below",
        "label": "Private value",
        "statement": f"Private value is below {threshold}",
        "threshold": threshold,
        "comparator": "<",
        "proofSystem": "Groth16 (Circom + snarkjs)",
        "circuit": "threshold_check.circom",
    }
    if abha_id:
        claim_meta["abhaId"] = abha_id
    if doctor_id:
        claim_meta["doctorId"] = doctor_id
    return int(value), threshold, claim_meta, None


def _audit_abha_id(abha_id: str | None) -> str:
    """All patient audit logs can see ZKP events; fall back to seeded demo patient."""
    if abha_id and abha_id in store.patients:
        return abha_id
    return st.DEFAULT_PATIENT_ABHA


def prove_zkp(payload: ZKPProveRequest) -> dict[str, Any]:
    private_value, threshold, claim_meta, rec = _prepare_proof_context(
        abha_id=payload.abhaId,
        doctor_id=payload.doctorId,
        record_id=payload.recordId,
        threshold=payload.threshold,
        value=payload.value,
    )
    proof, signals, elapsed_ms = _generate_real_proof(private_value, threshold)

    audit_abha = rec["abhaId"] if rec else (payload.abhaId or st.DEFAULT_PATIENT_ABHA)
    audit_abha = _audit_abha_id(audit_abha)
    store.append_audit(
        event_type="ZKP_PROOF_GENERATED",
        outcome="PROOF_GENERATED",
        actor_id=audit_abha,
        actor_role="patient",
        patient_abha_id=audit_abha,
        doctor_id=payload.doctorId,
        hospital_id=rec["hospitalId"] if rec else None,
        record_id=rec["recordId"] if rec else None,
        details={
            "threshold": threshold,
            "claimId": claim_meta.get("claimId"),
            "proveTimeMs": elapsed_ms,
            "proofSystem": "Groth16 (Circom + snarkjs)",
        },
    )
    return {
        "proof": proof,
        "publicSignals": signals,
        "threshold": threshold,
        "claimMeta": claim_meta,
        "proveTimeMs": elapsed_ms,
        "generatedAt": st.now_iso(),
        "proofSystem": "Groth16 (Circom + snarkjs)",
    }


def _tamper_proof(proof: dict[str, Any]) -> dict[str, Any]:
    tampered = copy.deepcopy(proof)
    if isinstance(tampered.get("pi_a"), list) and tampered["pi_a"]:
        tampered["pi_a"][0] = "2" if str(tampered["pi_a"][0]) != "2" else "3"
    else:
        tampered["tampered"] = True
    return tampered


def _verify_core(
    payload: ZKPVerifyRequest, *, tamper_demo: bool = False
) -> tuple[int, dict[str, Any], int]:
    """Run real Groth16 verification, write the audit log, return (status, body, auditId)."""
    meta = payload.claimMeta or {}
    raw_signals = payload.publicSignals
    signals = [str(s) for s in raw_signals]
    meta_threshold = _meta_str(meta, "threshold")
    abha_id = _meta_str(meta, "abhaId", "patientAbhaId")
    doctor_id = _meta_str(meta, "doctorId", "doctor_id")
    record_id = _meta_str(meta, "recordId", "record_id")
    hospital_id = _meta_str(meta, "hospitalId", "hospital_id")
    claim_id = _meta_str(meta, "claimId", "claim_id")

    def finish(
        status_code: int,
        body: dict[str, Any],
        *,
        outcome: str,
        elapsed_ms: float,
        threshold_value: int | None,
        crypto_valid: bool | None,
        bound_record: dict[str, Any] | None,
    ) -> tuple[int, dict[str, Any], int]:
        audit_abha = bound_record["abhaId"] if bound_record else _audit_abha_id(abha_id)
        audit_hospital = bound_record["hospitalId"] if bound_record else hospital_id
        audit_record = bound_record["recordId"] if bound_record else record_id
        audit_claim_id = claim_id
        if bound_record and bound_record.get("claim"):
            audit_claim_id = audit_claim_id or bound_record["claim"].get("claimId")
        audit = store.append_audit(
            event_type="ZKP_VERIFICATION",
            outcome=outcome,
            actor_id=doctor_id or "zkp-verifier",
            actor_role="doctor" if doctor_id else "system",
            patient_abha_id=audit_abha,
            doctor_id=doctor_id,
            hospital_id=audit_hospital,
            record_id=audit_record,
            details={
                "publicSignals": signals,
                "threshold": threshold_value,
                "claimId": audit_claim_id,
                "verifyTimeMs": elapsed_ms,
                "cryptoValid": crypto_valid,
                "tamperDemo": tamper_demo,
                "verified": bool(body.get("verified")),
            },
        )
        if bound_record and bound_record.get("claim") and audit_abha:
            store.set_verification_state(
                doctor_id=doctor_id,
                abha_id=audit_abha,
                record_id=bound_record["recordId"],
                state=outcome,
                threshold=threshold_value,
                claim_id=audit_claim_id,
            )
        return status_code, body, audit["id"]

    # Resolve optional claim metadata against a stored record if possible.
    bound_record = store.get_record_for_claim_meta(record_id) if record_id else None
    if bound_record is not None:
        if abha_id and abha_id != bound_record["abhaId"]:
            return finish(
                400,
                {"verified": False, "error": "claimMeta abhaId does not match the record"},
                outcome="TAMPERED_REJECTED",
                elapsed_ms=0.0,
                threshold_value=None,
                crypto_valid=None,
                bound_record=bound_record,
            )
        abha_id = bound_record["abhaId"]
        hospital_id = bound_record["hospitalId"]
        if bound_record.get("claim"):
            claim_id = claim_id or bound_record["claim"].get("claimId")

    # Basic public-signal shape checks: [isBelow, threshold].
    shape_ok = len(signals) == 2 and signals[0] in {"0", "1"} and signals[1].isdigit()
    if not shape_ok:
        return finish(
            400,
            {
                "verified": False,
                "error": "Malformed publicSignals: expected [isBelow, threshold]",
            },
            outcome="TAMPERED_REJECTED",
            elapsed_ms=0.0,
            threshold_value=None,
            crypto_valid=False,
            bound_record=bound_record,
        )
    threshold_value = int(signals[1])
    if meta_threshold is not None and meta_threshold != signals[1]:
        return finish(
            400,
            {"verified": False, "error": "claimMeta threshold does not match publicSignals"},
            outcome="TAMPERED_REJECTED",
            elapsed_ms=0.0,
            threshold_value=threshold_value,
            crypto_valid=None,
            bound_record=bound_record,
        )
    if bound_record is not None and bound_record.get("claim"):
        expected = int(bound_record["claim"]["threshold"])
        if threshold_value != expected:
            return finish(
                400,
                {
                    "verified": False,
                    "error": (
                        "Public threshold does not match the record's ZKP claim "
                        f"threshold ({expected})"
                    ),
                },
                outcome="TAMPERED_REJECTED",
                elapsed_ms=0.0,
                threshold_value=threshold_value,
                crypto_valid=None,
                bound_record=bound_record,
            )

    if not zkp_service.artifacts_ready() or not zkp_service.node_available():
        raise Member2Error(
            503,
            "ZKP engine unavailable: circuit artifacts or Node.js are missing. "
            "Run scripts/setup_zkp.sh.",
        )

    started = time.perf_counter()
    try:
        crypto_valid = zkp_service.verify_proof(payload.proof, signals)
    except zkp_service.ZKPError as exc:
        raise Member2Error(503, f"ZKP verification engine failed: {exc}") from exc
    elapsed_ms = round((time.perf_counter() - started) * 1000, 2)

    if not crypto_valid:
        return finish(
            400,
            {
                "verified": False,
                "error": "Groth16 proof verification failed: tampered or invalid proof",
            },
            outcome="TAMPERED_REJECTED",
            elapsed_ms=elapsed_ms,
            threshold_value=threshold_value,
            crypto_valid=False,
            bound_record=bound_record,
        )

    if signals[0] != "1":
        return finish(
            400,
            {
                "verified": False,
                "error": "Proof is valid but the claim is false: value is not below the threshold",
            },
            outcome="CLAIM_FALSE",
            elapsed_ms=elapsed_ms,
            threshold_value=threshold_value,
            crypto_valid=True,
            bound_record=bound_record,
        )

    return finish(
        200,
        {"verified": True, "verifyTimeMs": elapsed_ms},
        outcome="VERIFIED",
        elapsed_ms=elapsed_ms,
        threshold_value=threshold_value,
        crypto_valid=True,
        bound_record=bound_record,
    )


def verify_zkp(payload: ZKPVerifyRequest) -> tuple[int, dict[str, Any]]:
    status_code, body, _audit_id = _verify_core(payload)
    return status_code, body


def tamper_demo(payload: TamperDemoRequest) -> tuple[int, dict[str, Any]]:
    if payload.proof is not None:
        if not payload.publicSignals:
            raise Member2Error(422, "publicSignals is required when a proof is provided")
        meta = dict(payload.claimMeta or {})
        if payload.abhaId and "abhaId" not in meta:
            meta["abhaId"] = payload.abhaId
        if payload.doctorId and "doctorId" not in meta:
            meta["doctorId"] = payload.doctorId
        if payload.recordId and "recordId" not in meta:
            meta["recordId"] = payload.recordId
        tampered = _tamper_proof(payload.proof)
        request = ZKPVerifyRequest(
            proof=tampered,
            publicSignals=payload.publicSignals,
            claimMeta=meta or None,
        )
        status_code, body, audit_id = _verify_core(request, tamper_demo=True)
        return status_code, {**body, "tamperDemo": True, "auditEventId": audit_id}

    generated = prove_zkp(
        ZKPProveRequest(
            abhaId=payload.abhaId,
            doctorId=payload.doctorId,
            recordId=payload.recordId,
            threshold=payload.threshold,
            value=payload.value,
        )
    )
    tampered = _tamper_proof(generated["proof"])
    request = ZKPVerifyRequest(
        proof=tampered,
        publicSignals=generated["publicSignals"],
        claimMeta=generated["claimMeta"],
    )
    status_code, body, audit_id = _verify_core(request, tamper_demo=True)
    return status_code, {**body, "tamperDemo": True, "auditEventId": audit_id}

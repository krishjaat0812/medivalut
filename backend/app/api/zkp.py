import hashlib
import json
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.db.models import ProofVerification, User
from app.deps import get_current_user, require_roles
from app.schemas.zkp import ZKPStatusResponse, ZKPVerifyRequest, ZKPVerifyResponse
from app.services import audit_service, policy_service, zkp_service

router = APIRouter(prefix="/zkp", tags=["zkp"])


def _normalize_signals(signals: list[Any]) -> list[str]:
    return [str(s) for s in signals]


@router.get("/status", response_model=ZKPStatusResponse)
def zkp_status(current_user: User = Depends(get_current_user)):
    return zkp_service.status()


@router.post("/verify", response_model=ZKPVerifyResponse)
def verify_zkp(
    payload: ZKPVerifyRequest,
    current_user: User = Depends(require_roles("doctor")),
    db: Session = Depends(get_db),
):
    purpose = payload.purpose.strip().lower()

    # Consent + policy check before disclosure. Emergency does not cover selective disclosure.
    decision = policy_service.evaluate_access(
        db,
        current_user,
        patient_id=payload.patient_id,
        purpose=purpose,
        action="selective_disclosure",
        record_id=payload.record_id,
        category=payload.category,
    )
    if not decision["allow"]:
        audit_service.log_event(
            db,
            actor_user_id=current_user.id,
            action="zkp.denied",
            resource_type="patient",
            resource_id=payload.patient_id,
            purpose=purpose,
            details={"reason_code": decision["reason_code"], "proof_type": payload.proof_type},
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"{decision['reason_code']}: {decision['reason']}",
        )

    signals = _normalize_signals(payload.public_signals)
    signals_shape_ok = len(signals) == 2 and signals[0] in ("0", "1")
    threshold_ok = signals_shape_ok and signals[1] == str(payload.threshold)
    is_below = signals_shape_ok and signals[0] == "1"

    if not zkp_service.artifacts_ready() or not zkp_service.node_available():
        audit_service.log_event(
            db,
            actor_user_id=current_user.id,
            action="zkp.unavailable",
            resource_type="patient",
            resource_id=payload.patient_id,
            purpose=purpose,
            details={"proof_type": payload.proof_type},
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="ZKP toolchain is not set up. Run scripts/setup_zkp.sh",
        )

    crypto_valid = False
    try:
        if signals_shape_ok:
            crypto_valid = zkp_service.verify_proof(payload.proof, signals)
    except zkp_service.ZKPError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="ZKP verification failed to run",
        ) from exc

    public_result = is_below if (crypto_valid and threshold_ok) else None
    verified = bool(crypto_valid and threshold_ok and is_below)

    proof_hash = hashlib.sha256(
        json.dumps({"proof": payload.proof, "publicSignals": signals}, sort_keys=True, separators=(",", ":")).encode(
            "utf-8"
        )
    ).hexdigest()

    verification = ProofVerification(
        requester_id=current_user.id,
        patient_id=payload.patient_id,
        proof_type=payload.proof_type,
        purpose=purpose,
        threshold=payload.threshold,
        is_valid=verified,
        public_result=public_result,
        proof_hash=proof_hash,
    )
    db.add(verification)
    db.commit()
    db.refresh(verification)

    reason: str | None = None
    if not signals_shape_ok:
        reason = "public_signal_mismatch"
    elif not crypto_valid:
        reason = "proof_invalid"
    elif not threshold_ok:
        reason = "threshold_mismatch"
    elif not is_below:
        reason = "threshold_not_met"

    audit_service.log_event(
        db,
        actor_user_id=current_user.id,
        action="zkp.verify",
        resource_type="proof_verification",
        resource_id=verification.id,
        purpose=purpose,
        details={
            "patient_id": payload.patient_id,
            "proof_type": payload.proof_type,
            "threshold": payload.threshold,
            "crypto_valid": crypto_valid,
            "verified": verified,
            "public_result": public_result,
            "reason": reason,
            "consent_id": decision["consent_id"],
        },
    )

    return ZKPVerifyResponse(
        verified=verified,
        proof_type=payload.proof_type,
        threshold=payload.threshold,
        public_result=public_result,
        verification_id=verification.id,
        reason=reason,
    )

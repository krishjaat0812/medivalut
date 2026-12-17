from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.db.models import User
from app.deps import get_current_user
from app.schemas.policy import PolicyDecisionOut, PolicyEvaluateRequest
from app.services import audit_service, policy_service

router = APIRouter(prefix="/policy", tags=["policy"])


@router.post("/evaluate", response_model=PolicyDecisionOut)
def evaluate_policy(
    payload: PolicyEvaluateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    decision = policy_service.evaluate_access(
        db,
        current_user,
        patient_id=payload.patient_id,
        purpose=payload.purpose,
        action=payload.action,
        record_id=payload.record_id,
        category=payload.category,
    )
    audit_service.log_event(
        db,
        actor_user_id=current_user.id,
        action="policy.evaluate",
        resource_type="patient",
        resource_id=payload.patient_id,
        purpose=payload.purpose,
        details={
            "requested_action": payload.action,
            "record_id": payload.record_id,
            "category": payload.category,
            "decision": decision["decision"],
            "reason_code": decision["reason_code"],
            "emergency": decision["emergency"],
        },
    )
    return decision

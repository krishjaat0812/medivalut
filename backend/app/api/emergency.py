from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.utils import utcnow
from app.db.database import get_db
from app.db.models import EmergencyAccessLog, User
from app.deps import get_current_user, require_roles
from app.schemas.emergency import EmergencyAccessOut, EmergencyRequestCreate
from app.services import audit_service

router = APIRouter(prefix="/emergency", tags=["emergency"])


@router.post("/request", response_model=EmergencyAccessOut, status_code=status.HTTP_201_CREATED)
def request_emergency_access(
    payload: EmergencyRequestCreate,
    current_user: User = Depends(require_roles("doctor")),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    patient = db.get(User, payload.patient_id)
    if patient is None or patient.role != "patient" or not patient.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found")

    reason = payload.reason.strip()
    if len(reason) < 5:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="A clear reason is required")
    if payload.duration_minutes > settings.EMERGENCY_MAX_DURATION_MINUTES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"duration_minutes cannot exceed {settings.EMERGENCY_MAX_DURATION_MINUTES}",
        )

    allowed_scope = settings.emergency_allowed_categories
    requested = payload.scope or sorted(allowed_scope)
    normalized_scope = sorted({s.strip().lower() for s in requested if s.strip()})
    if not normalized_scope or any(s not in allowed_scope for s in normalized_scope):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid emergency scope. Allowed: {sorted(allowed_scope)}",
        )

    now = utcnow()
    log = EmergencyAccessLog(
        doctor_id=current_user.id,
        patient_id=patient.id,
        reason=reason,
        scope=",".join(normalized_scope),
        status="active",
        expires_at=now + timedelta(minutes=payload.duration_minutes),
    )
    db.add(log)
    db.commit()
    db.refresh(log)

    audit_service.log_event(
        db,
        actor_user_id=current_user.id,
        action="emergency.access.request",
        resource_type="emergency_access",
        resource_id=log.id,
        purpose="emergency",
        details={
            "patient_id": patient.id,
            "scope": normalized_scope,
            "expires_at": log.expires_at.isoformat(),
            "emergency": True,
            "reason": reason,
        },
    )
    return log


@router.get("/history", response_model=list[EmergencyAccessOut])
def emergency_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = select(EmergencyAccessLog).order_by(EmergencyAccessLog.created_at.desc())
    if current_user.role == "doctor":
        query = query.where(EmergencyAccessLog.doctor_id == current_user.id)
    elif current_user.role == "patient":
        query = query.where(EmergencyAccessLog.patient_id == current_user.id)
    rows = db.scalars(query).all()
    return list(rows)

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.db.models import AuditLog, User
from app.deps import get_current_user
from app.schemas.audit import AuditLogOut, AuditVerifyOut
from app.services import audit_service

router = APIRouter(prefix="/audit", tags=["audit"])


@router.get("/logs", response_model=list[AuditLogOut])
def audit_logs(
    action: str | None = Query(default=None, max_length=80),
    resource_type: str | None = Query(default=None, max_length=50),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = select(AuditLog).order_by(AuditLog.id.desc())
    if current_user.role != "admin":
        query = query.where(AuditLog.actor_user_id == current_user.id)
    if action:
        query = query.where(AuditLog.action == action)
    if resource_type:
        query = query.where(AuditLog.resource_type == resource_type)
    rows = db.scalars(query.offset(offset).limit(limit)).all()
    return list(rows)


@router.get("/verify", response_model=AuditVerifyOut)
def verify_audit_chain(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return audit_service.verify_chain(db)

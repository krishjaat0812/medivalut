from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.db.models import User
from app.deps import get_current_user, require_roles
from app.schemas.consent import (
    ConsentActionOut,
    ConsentApproveBody,
    ConsentOut,
    ConsentRequestCreate,
)
from app.services import consent_service

router = APIRouter(prefix="/consents", tags=["consents"])


@router.post("/request", response_model=ConsentActionOut, status_code=status.HTTP_201_CREATED)
def create_consent_request(
    payload: ConsentRequestCreate,
    current_user: User = Depends(require_roles("doctor")),
    db: Session = Depends(get_db),
):
    consent = consent_service.create_request(db, current_user, payload)
    return ConsentActionOut(message="Consent request created", consent=consent)


@router.get("/pending", response_model=list[ConsentOut])
def pending_requests(
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
):
    return consent_service.list_pending(db, current_user)


@router.get("/history", response_model=list[ConsentOut])
def consent_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return consent_service.list_history(db, current_user)


@router.post("/{consent_id}/approve", response_model=ConsentActionOut)
def approve_consent(
    consent_id: int,
    payload: ConsentApproveBody | None = None,
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
):
    consent = consent_service.approve(
        db,
        current_user,
        consent_id,
        expires_at=payload.expires_at if payload else None,
        note=payload.note if payload else None,
    )
    return ConsentActionOut(message="Consent approved", consent=consent)


@router.post("/{consent_id}/deny", response_model=ConsentActionOut)
def deny_consent(
    consent_id: int,
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
):
    consent = consent_service.deny(db, current_user, consent_id)
    return ConsentActionOut(message="Consent denied", consent=consent)


@router.post("/{consent_id}/revoke", response_model=ConsentActionOut)
def revoke_consent(
    consent_id: int,
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
):
    consent = consent_service.revoke(db, current_user, consent_id)
    return ConsentActionOut(message="Consent revoked", consent=consent)

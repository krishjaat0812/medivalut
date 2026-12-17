from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.utils import utcnow
from app.db.models import ConsentPermission, ConsentRequest, HealthRecord, User
from app.schemas.consent import CONSENT_CATEGORIES, CONSENT_PURPOSES, ConsentOut, ConsentRequestCreate
from app.services import audit_service


def consent_to_out(consent: ConsentRequest) -> ConsentOut:
    perm = consent.permissions[0] if consent.permissions else None
    return ConsentOut(
        id=consent.id,
        patient_id=consent.patient_id,
        doctor_id=consent.doctor_id,
        purpose=consent.purpose,
        status=consent.status,
        note=consent.note,
        expires_at=consent.expires_at,
        approved_at=consent.approved_at,
        denied_at=consent.denied_at,
        revoked_at=consent.revoked_at,
        created_at=consent.created_at,
        updated_at=consent.updated_at,
        record_id=perm.record_id if perm else None,
        category=perm.category if perm else None,
        can_view_metadata=perm.can_view_metadata if perm else True,
        can_download=perm.can_download if perm else True,
        permissions=consent.permissions,
    )


def create_request(db: Session, doctor: User, data: ConsentRequestCreate) -> ConsentOut:
    purpose = data.purpose.strip().lower()
    if purpose not in CONSENT_PURPOSES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid purpose. Allowed: {sorted(CONSENT_PURPOSES)}",
        )

    patient = db.get(User, data.patient_id)
    if patient is None or patient.role != "patient" or not patient.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found")

    category: str | None = None
    if data.category is not None:
        category = data.category.strip().lower()
        if category not in CONSENT_CATEGORIES:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Invalid category. Allowed: {sorted(CONSENT_CATEGORIES)}",
            )

    record_id = data.record_id
    if record_id is not None:
        record = db.get(HealthRecord, record_id)
        if record is None or record.is_deleted or record.patient_id != patient.id:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Record not found for this patient")
        if category is None:
            category = record.category
        elif category != record.category:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Category does not match the selected record",
            )

    if record_id is None and category is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Provide a record_id or a category",
        )

    expires_at = data.expires_at
    if expires_at is not None:
        if expires_at.tzinfo is not None:
            expires_at = expires_at.astimezone(timezone.utc).replace(tzinfo=None)
        if expires_at <= utcnow():
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Requested expiry must be in the future",
            )

    consent = ConsentRequest(
        patient_id=patient.id,
        doctor_id=doctor.id,
        purpose=purpose,
        status="pending",
        note=data.note,
        expires_at=expires_at,
    )
    consent.permissions.append(
        ConsentPermission(
            record_id=record_id,
            category=category,
            can_view_metadata=True,
            can_download=bool(data.can_download),
        )
    )
    db.add(consent)
    db.commit()
    db.refresh(consent)

    audit_service.log_event(
        db,
        actor_user_id=doctor.id,
        action="consent.request",
        resource_type="consent_request",
        resource_id=consent.id,
        purpose=purpose,
        details={
            "patient_id": patient.id,
            "category": category,
            "record_id": record_id,
            "expires_at": expires_at.isoformat() if expires_at else None,
        },
    )
    return consent_to_out(consent)


def _get_or_404(db: Session, consent_id: int) -> ConsentRequest:
    consent = db.get(ConsentRequest, consent_id)
    if consent is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Consent request not found")
    return consent


def _check_owner(consent: ConsentRequest, patient: User) -> None:
    if consent.patient_id != patient.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Consent belongs to another patient")


def approve(
    db: Session, patient: User, consent_id: int, expires_at: datetime | None = None, note: str | None = None
) -> ConsentOut:
    consent = _get_or_404(db, consent_id)
    _check_owner(consent, patient)
    if consent.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Consent cannot be approved from status '{consent.status}'",
        )
    now = utcnow()
    if consent.expires_at is not None and consent.expires_at <= now:
        consent.status = "expired"
        db.commit()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Consent request has expired")

    if expires_at is not None:
        if expires_at.tzinfo is not None:
            expires_at = expires_at.astimezone(timezone.utc).replace(tzinfo=None)
        if expires_at <= now:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Expiry must be in the future"
            )
        final_expiry = expires_at
    elif consent.expires_at is not None:
        final_expiry = consent.expires_at
    else:
        final_expiry = now + timedelta(days=get_settings().CONSENT_DEFAULT_EXPIRY_DAYS)

    consent.status = "approved"
    consent.approved_at = now
    consent.expires_at = final_expiry
    if note is not None:
        consent.note = note
    db.commit()
    db.refresh(consent)
    audit_service.log_event(
        db,
        actor_user_id=patient.id,
        action="consent.approve",
        resource_type="consent_request",
        resource_id=consent.id,
        purpose=consent.purpose,
        details={"doctor_id": consent.doctor_id, "expires_at": final_expiry.isoformat()},
    )
    return consent_to_out(consent)


def deny(db: Session, patient: User, consent_id: int) -> ConsentOut:
    consent = _get_or_404(db, consent_id)
    _check_owner(consent, patient)
    if consent.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Consent cannot be denied from status '{consent.status}'",
        )
    consent.status = "denied"
    consent.denied_at = utcnow()
    db.commit()
    db.refresh(consent)
    audit_service.log_event(
        db,
        actor_user_id=patient.id,
        action="consent.deny",
        resource_type="consent_request",
        resource_id=consent.id,
        purpose=consent.purpose,
        details={"doctor_id": consent.doctor_id},
    )
    return consent_to_out(consent)


def revoke(db: Session, patient: User, consent_id: int) -> ConsentOut:
    consent = _get_or_404(db, consent_id)
    _check_owner(consent, patient)
    if consent.status != "approved":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Consent cannot be revoked from status '{consent.status}'",
        )
    consent.status = "revoked"
    consent.revoked_at = utcnow()
    db.commit()
    db.refresh(consent)
    audit_service.log_event(
        db,
        actor_user_id=patient.id,
        action="consent.revoke",
        resource_type="consent_request",
        resource_id=consent.id,
        purpose=consent.purpose,
        details={"doctor_id": consent.doctor_id},
    )
    return consent_to_out(consent)


def list_pending(db: Session, patient: User) -> list[ConsentOut]:
    now = utcnow()
    rows = db.scalars(
        select(ConsentRequest)
        .where(
            ConsentRequest.patient_id == patient.id,
            ConsentRequest.status == "pending",
        )
        .order_by(ConsentRequest.created_at.desc())
    ).all()
    # Hide requests whose requested expiry has already passed.
    return [consent_to_out(c) for c in rows if c.expires_at is None or c.expires_at > now]


def list_history(db: Session, user: User) -> list[ConsentOut]:
    query = select(ConsentRequest).order_by(ConsentRequest.created_at.desc())
    if user.role == "patient":
        query = query.where(ConsentRequest.patient_id == user.id)
    elif user.role == "doctor":
        query = query.where(ConsentRequest.doctor_id == user.id)
    # admin sees all
    rows = db.scalars(query).all()
    return [consent_to_out(c) for c in rows]

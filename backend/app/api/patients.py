from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.db.models import PatientProfile, User
from app.deps import require_roles
from app.schemas.patient import PatientProfileOut, PatientProfileUpdate
from app.services import audit_service

router = APIRouter(prefix="/patients", tags=["patients"])


def _to_out(profile: PatientProfile, user: User) -> PatientProfileOut:
    return PatientProfileOut(
        id=profile.id,
        user_id=profile.user_id,
        email=user.email,
        full_name=user.full_name,
        date_of_birth=profile.date_of_birth,
        gender=profile.gender,
        blood_group=profile.blood_group,
        phone=profile.phone,
        address=profile.address,
        allergies=profile.allergies,
        emergency_contact=profile.emergency_contact,
        synthetic_metric_name=profile.synthetic_metric_name,
        synthetic_metric_value=profile.synthetic_metric_value,
        created_at=profile.created_at,
        updated_at=profile.updated_at,
    )


def _get_profile(db: Session, user: User) -> PatientProfile:
    profile = db.scalars(select(PatientProfile).where(PatientProfile.user_id == user.id)).first()
    if profile is None:
        profile = PatientProfile(user_id=user.id, synthetic_metric_name="synthetic_biomarker")
        db.add(profile)
        db.commit()
        db.refresh(profile)
    return profile


@router.get("/me", response_model=PatientProfileOut)
def get_my_profile(
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
):
    profile = _get_profile(db, current_user)
    return _to_out(profile, current_user)


@router.put("/me", response_model=PatientProfileOut)
def update_my_profile(
    payload: PatientProfileUpdate,
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
):
    profile = _get_profile(db, current_user)
    changes = payload.model_dump(exclude_unset=True)
    for field, value in changes.items():
        setattr(profile, field, value)
    db.commit()
    db.refresh(profile)

    audit_service.log_event(
        db,
        actor_user_id=current_user.id,
        action="patient.profile.update",
        resource_type="patient_profile",
        resource_id=profile.id,
        purpose="patient_management",
        details={"fields": sorted(changes.keys())},
    )
    return _to_out(profile, current_user)

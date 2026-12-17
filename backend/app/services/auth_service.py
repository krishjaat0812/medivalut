import uuid
from datetime import timedelta

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import (
    create_access_token,
    generate_refresh_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.core.utils import utcnow
from app.db.models import DoctorProfile, PatientProfile, RefreshToken, User
from app.schemas.auth import TokenResponse, UserRegister
from app.services import audit_service
from app.services.abdm_adapter import MOCK_LABEL


def register_user(db: Session, data: UserRegister) -> User:
    email = str(data.email).strip().lower()
    existing = db.scalars(select(User).where(User.email == email)).first()
    if existing is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email is already registered")

    if data.role == "doctor" and data.license_number:
        license_number = data.license_number.strip()
        if not license_number:
            license_number = None
    else:
        license_number = None

    if license_number:
        dup = db.scalars(select(DoctorProfile).where(DoctorProfile.license_number == license_number)).first()
        if dup is not None:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="License number is already registered")

    user = User(
        email=email,
        hashed_password=hash_password(data.password),
        role=data.role,
        full_name=data.full_name.strip(),
        is_active=True,
    )
    db.add(user)
    db.flush()

    if data.role == "patient":
        db.add(PatientProfile(user_id=user.id, synthetic_metric_name="synthetic_biomarker"))
    else:
        license_value = license_number or f"PENDING-{uuid.uuid4().hex[:8].upper()}"
        db.add(
            DoctorProfile(
                user_id=user.id,
                license_number=license_value,
                specialization=(data.specialization or "").strip() or None,
                hospital=(data.hospital or "").strip() or None,
            )
        )
    db.commit()
    db.refresh(user)

    audit_service.log_event(
        db,
        actor_user_id=user.id,
        action="auth.register",
        resource_type="user",
        resource_id=user.id,
        purpose="account_management",
        details={"role": user.role},
    )
    return user


def authenticate_user(db: Session, email: str, password: str) -> User | None:
    user = db.scalars(select(User).where(User.email == str(email).strip().lower())).first()
    if user is None:
        return None
    if not verify_password(password, user.hashed_password):
        return None
    return user


def issue_tokens(db: Session, user: User) -> TokenResponse:
    settings = get_settings()
    access_token, _jti, _expires_at = create_access_token(user.id, user.role)
    raw_refresh = generate_refresh_token()
    refresh = RefreshToken(
        user_id=user.id,
        token_hash=hash_token(raw_refresh),
        expires_at=utcnow() + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        revoked=False,
    )
    db.add(refresh)
    db.commit()
    return TokenResponse(
        access_token=access_token,
        refresh_token=raw_refresh,
        token_type="bearer",
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


def refresh_tokens(db: Session, raw_refresh: str) -> TokenResponse:
    token_hash = hash_token(raw_refresh)
    row = db.scalars(select(RefreshToken).where(RefreshToken.token_hash == token_hash)).first()
    if row is None or row.revoked or row.expires_at <= utcnow():
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired refresh token")
    user = db.get(User, row.user_id)
    if user is None or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found or inactive")
    row.revoked = True  # rotate on every refresh
    db.commit()
    return issue_tokens(db, user)


def revoke_refresh_token(db: Session, user: User, raw_refresh: str | None) -> None:
    if not raw_refresh:
        return
    row = db.scalars(select(RefreshToken).where(RefreshToken.token_hash == hash_token(raw_refresh))).first()
    if row is not None and row.user_id == user.id:
        row.revoked = True
        db.commit()


__all__ = [
    "register_user",
    "authenticate_user",
    "issue_tokens",
    "refresh_tokens",
    "revoke_refresh_token",
    "MOCK_LABEL",
]

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import decode_access_token
from app.db.database import get_db
from app.db.models import RefreshToken, TokenDenylist, User
from app.deps import get_current_user
from app.schemas.auth import (
    LogoutRequest,
    MessageResponse,
    RefreshRequest,
    TokenResponse,
    UserLogin,
    UserOut,
    UserRegister,
)
from app.services import audit_service, auth_service

router = APIRouter(prefix="/auth", tags=["auth"])
_bearer = OAuth2PasswordBearer(tokenUrl="/auth/login", auto_error=False)


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegister, db: Session = Depends(get_db)):
    user = auth_service.register_user(db, payload)
    return user


@router.post("/login", response_model=TokenResponse)
def login(payload: UserLogin, db: Session = Depends(get_db)):
    user = auth_service.authenticate_user(db, str(payload.email), payload.password)
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is inactive")
    tokens = auth_service.issue_tokens(db, user)
    audit_service.log_event(
        db,
        actor_user_id=user.id,
        action="auth.login",
        resource_type="user",
        resource_id=user.id,
        purpose="account_management",
        details={"role": user.role},
    )
    return tokens


@router.post("/refresh", response_model=TokenResponse)
def refresh(payload: RefreshRequest, db: Session = Depends(get_db)):
    return auth_service.refresh_tokens(db, payload.refresh_token)


@router.get("/me", response_model=UserOut)
def me(current_user: User = Depends(get_current_user)):
    return current_user


@router.post("/logout", response_model=MessageResponse)
def logout(
    payload: LogoutRequest | None = None,
    current_user: User = Depends(get_current_user),
    token: str | None = Depends(_bearer),
    db: Session = Depends(get_db),
):
    if token:
        try:
            claims = decode_access_token(token)
            jti = str(claims["jti"])
            exp_ts = int(claims["exp"])
            expires_at = datetime.utcfromtimestamp(exp_ts)
            exists = db.scalars(select(TokenDenylist).where(TokenDenylist.jti == jti)).first()
            if exists is None:
                db.add(TokenDenylist(jti=jti, expires_at=expires_at))
                db.commit()
        except (ValueError, KeyError, TypeError):
            pass

    refresh_token = payload.refresh_token if payload else None
    auth_service.revoke_refresh_token(db, current_user, refresh_token)

    audit_service.log_event(
        db,
        actor_user_id=current_user.id,
        action="auth.logout",
        resource_type="user",
        resource_id=current_user.id,
        purpose="account_management",
    )
    return MessageResponse(message="Logged out")

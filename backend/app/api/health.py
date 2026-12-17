from fastapi import APIRouter

from app.core.config import get_settings
from app.services import zkp_service

router = APIRouter(tags=["health"])


@router.get("/health")
def health():
    settings = get_settings()
    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "zkp_artifacts_ready": zkp_service.artifacts_ready(),
        "abdm_mode": "mock",
    }

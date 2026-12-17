from fastapi import APIRouter, Depends

from app.db.models import User
from app.deps import get_current_user, require_roles
from app.services.abdm_adapter import MOCK_LABEL, get_abdm_adapter

router = APIRouter(prefix="/abdm", tags=["abdm (mock)"])


@router.get("/status")
def abdm_status(current_user: User = Depends(get_current_user)):
    return {
        "mock": True,
        "live": False,
        "adapter": "MockABDMAdapter",
        "label": MOCK_LABEL,
    }


@router.get("/mock/records/{abha_id}")
def abdm_mock_records(
    abha_id: str,
    current_user: User = Depends(require_roles("doctor", "admin")),
):
    adapter = get_abdm_adapter()
    return adapter.fetch_health_records(abha_id)

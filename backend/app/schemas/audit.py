from datetime import datetime

from pydantic import BaseModel, ConfigDict


class AuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    actor_user_id: int | None
    action: str
    resource_type: str | None
    resource_id: str | None
    purpose: str | None
    details: str | None
    previous_hash: str
    event_hash: str
    timestamp: datetime


class AuditVerifyOut(BaseModel):
    valid: bool
    total_events: int
    first_invalid_id: int | None = None
    message: str

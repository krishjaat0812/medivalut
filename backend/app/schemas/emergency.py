from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class EmergencyRequestCreate(BaseModel):
    patient_id: int = Field(gt=0)
    reason: str = Field(min_length=5, max_length=1000)
    scope: list[str] | None = None
    duration_minutes: int = Field(default=60, ge=1, le=240)


class EmergencyAccessOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    doctor_id: int
    patient_id: int
    reason: str
    scope: str
    status: str
    expires_at: datetime
    ended_at: datetime | None
    created_at: datetime

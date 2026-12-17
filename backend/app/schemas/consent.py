from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

CONSENT_CATEGORIES = {
    "general",
    "lab_report",
    "prescription",
    "imaging",
    "vitals",
    "mental_health",
    "insurance",
}
CONSENT_PURPOSES = {"treatment", "second_opinion", "research", "insurance", "care_coordination"}


class ConsentRequestCreate(BaseModel):
    patient_id: int = Field(gt=0)
    record_id: int | None = Field(default=None, gt=0)
    category: str | None = None
    purpose: str = Field(min_length=3, max_length=100)
    expires_at: datetime | None = None
    can_download: bool = True
    note: str | None = Field(default=None, max_length=1000)

    @field_validator("purpose")
    @classmethod
    def purpose_lower(cls, v: str) -> str:
        return v.strip().lower()


class ConsentApproveBody(BaseModel):
    expires_at: datetime | None = None
    note: str | None = Field(default=None, max_length=1000)


class ConsentPermissionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    record_id: int | None
    category: str | None
    can_view_metadata: bool
    can_download: bool


class ConsentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    doctor_id: int
    purpose: str
    status: str
    note: str | None
    expires_at: datetime | None
    approved_at: datetime | None
    denied_at: datetime | None
    revoked_at: datetime | None
    created_at: datetime
    updated_at: datetime
    record_id: int | None = None
    category: str | None = None
    can_view_metadata: bool = True
    can_download: bool = True
    permissions: list[ConsentPermissionOut] = []


class ConsentActionOut(BaseModel):
    message: str
    consent: ConsentOut

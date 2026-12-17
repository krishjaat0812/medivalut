from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

MAX_UINT32 = 4294967295


class PatientProfileUpdate(BaseModel):
    date_of_birth: str | None = Field(default=None, max_length=20)
    gender: str | None = Field(default=None, max_length=30)
    blood_group: str | None = Field(default=None, max_length=10)
    phone: str | None = Field(default=None, max_length=30)
    address: str | None = Field(default=None, max_length=255)
    allergies: str | None = None
    emergency_contact: str | None = Field(default=None, max_length=150)
    synthetic_metric_name: str | None = Field(default=None, max_length=80)
    synthetic_metric_value: int | None = Field(default=None, ge=0, le=MAX_UINT32)


class PatientProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    email: str
    full_name: str
    date_of_birth: str | None
    gender: str | None
    blood_group: str | None
    phone: str | None
    address: str | None
    allergies: str | None
    emergency_contact: str | None
    synthetic_metric_name: str
    synthetic_metric_value: int | None
    created_at: datetime
    updated_at: datetime

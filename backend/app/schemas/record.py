from datetime import datetime

from pydantic import BaseModel, ConfigDict


class RecordOut(BaseModel):
    """Document metadata only. Never includes stored file paths or file contents."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    title: str
    category: str
    description: str | None
    original_filename: str
    content_type: str
    size_bytes: int
    sha256: str
    created_at: datetime
    updated_at: datetime


class RecordDeleteOut(BaseModel):
    message: str
    record_id: int

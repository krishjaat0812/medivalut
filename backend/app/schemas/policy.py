from typing import Literal

from pydantic import BaseModel, Field


class PolicyEvaluateRequest(BaseModel):
    patient_id: int = Field(gt=0)
    purpose: str = Field(min_length=3, max_length=100)
    action: Literal["view_metadata", "download_record", "selective_disclosure"]
    record_id: int | None = Field(default=None, gt=0)
    category: str | None = Field(default=None, max_length=50)
    proof_type: str | None = Field(default=None, max_length=50)


class PolicyDecisionOut(BaseModel):
    allow: bool
    decision: str
    reason_code: str
    reason: str
    consent_id: int | None = None
    emergency: bool = False
    matched_category: str | None = None

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

ALLOWED_PROOF_TYPES = {"threshold_below"}


class ZKPVerifyRequest(BaseModel):
    patient_id: int = Field(gt=0)
    purpose: str = Field(min_length=3, max_length=100)
    proof_type: Literal["threshold_below"]
    threshold: int = Field(ge=0, le=4294967295)
    proof: dict[str, Any]
    public_signals: list[str | int]
    record_id: int | None = Field(default=None, gt=0)
    category: str | None = Field(default=None, max_length=50)


class ZKPVerifyResponse(BaseModel):
    verified: bool
    proof_type: str
    threshold: int
    public_result: bool | None
    verification_id: int
    reason: str | None = None


class ZKPStatusResponse(BaseModel):
    enabled: bool
    circuit: str
    proof_type: str
    artifacts_ready: bool
    wasm_present: bool
    zkey_present: bool
    verification_key_present: bool
    node_available: bool
    note: str


class ProofVerificationOut(BaseModel):
    id: int
    requester_id: int
    patient_id: int
    proof_type: str
    purpose: str
    threshold: int | None
    is_valid: bool
    public_result: bool | None
    created_at: datetime

    model_config = {"from_attributes": True}

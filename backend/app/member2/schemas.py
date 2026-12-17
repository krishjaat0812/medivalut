"""Pydantic schemas for the Member 2 API (/api)."""
from __future__ import annotations

from typing import Any

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, field_validator


class LoginRequest(BaseModel):
    abhaId: str = Field(
        validation_alias=AliasChoices("abhaId", "doctorId"),
        min_length=3,
        max_length=64,
    )
    role: str = "patient"
    name: str | None = Field(default=None, max_length=120)

    model_config = ConfigDict(populate_by_name=True, extra="ignore")

    @field_validator("abhaId")
    @classmethod
    def _clean_abha_id(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("abhaId is required")
        return cleaned

    @field_validator("role")
    @classmethod
    def _clean_role(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if cleaned not in {"patient", "doctor"}:
            raise ValueError("role must be 'patient' or 'doctor'")
        return cleaned


class RegisterConsentRequest(BaseModel):
    abhaId: str = Field(min_length=3, max_length=64)
    consentGiven: bool = True
    name: str | None = Field(default=None, max_length=120)

    model_config = ConfigDict(extra="ignore")

    @field_validator("abhaId")
    @classmethod
    def _clean_abha_id(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("abhaId is required")
        return cleaned


class ConsentUpdateRequest(BaseModel):
    abhaId: str = Field(min_length=3, max_length=64)
    doctorId: str = Field(min_length=2, max_length=64)
    mode: str
    hospitalId: str | None = Field(default=None, max_length=80)
    recordId: str | None = Field(default=None, max_length=80)
    expiresInMinutes: int | None = Field(default=None, gt=0, le=10080)

    model_config = ConfigDict(extra="forbid")

    @field_validator("abhaId", "doctorId")
    @classmethod
    def _strip_required(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("field must not be blank")
        return cleaned

    @field_validator("hospitalId", "recordId")
    @classmethod
    def _strip_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("mode")
    @classmethod
    def _clean_mode(cls, value: str) -> str:
        cleaned = value.strip().upper()
        if cleaned not in {"HIDDEN", "ZKP_ONLY", "FULL_RECORD"}:
            raise ValueError("mode must be HIDDEN, ZKP_ONLY or FULL_RECORD")
        return cleaned


class ZKPProveRequest(BaseModel):
    abhaId: str | None = Field(default=None, max_length=64)
    doctorId: str | None = Field(default=None, max_length=64)
    recordId: str | None = Field(default=None, max_length=80)
    threshold: int | None = Field(default=None, ge=0, le=4294967295)
    value: int | None = Field(default=None, ge=0, le=4294967295)

    model_config = ConfigDict(extra="forbid")


class ZKPVerifyRequest(BaseModel):
    """Accepts ONLY proof, publicSignals and optional claimMeta.

    Raw medical values (for example ``value``) are rejected by schema
    validation because extra fields are forbidden.
    """

    proof: dict[str, Any]
    publicSignals: list[Any] = Field(
        validation_alias=AliasChoices("publicSignals", "public_signals")
    )
    claimMeta: dict[str, Any] | None = Field(
        default=None,
        validation_alias=AliasChoices("claimMeta", "claim_meta"),
    )

    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    @field_validator("claimMeta")
    @classmethod
    def _no_private_values_in_claim_meta(cls, value: dict[str, Any] | None) -> dict[str, Any] | None:
        if value is None:
            return None
        forbidden = {
            "value",
            "rawValue",
            "raw_value",
            "privateValue",
            "private_value",
            "labValue",
            "lab_value",
            "reading",
            "valueQuantity",
        }
        bad = sorted(forbidden.intersection(value.keys()))
        if bad:
            raise ValueError(
                "claimMeta must not contain raw medical values: " + ", ".join(bad)
            )
        return value


class TamperDemoRequest(BaseModel):
    proof: dict[str, Any] | None = None
    publicSignals: list[Any] | None = Field(
        default=None,
        validation_alias=AliasChoices("publicSignals", "public_signals"),
    )
    claimMeta: dict[str, Any] | None = Field(
        default=None,
        validation_alias=AliasChoices("claimMeta", "claim_meta"),
    )
    abhaId: str | None = Field(default=None, max_length=64)
    doctorId: str | None = Field(default=None, max_length=64)
    recordId: str | None = Field(default=None, max_length=80)
    threshold: int | None = Field(default=None, ge=0, le=4294967295)
    value: int | None = Field(default=None, ge=0, le=4294967295)

    model_config = ConfigDict(extra="forbid", populate_by_name=True)

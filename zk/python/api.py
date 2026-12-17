"""FastAPI endpoints for the MediVault synthetic ABDM/ZKP demonstration."""

from __future__ import annotations

import json
import os
from copy import deepcopy
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, StrictInt

from zkp_service import ZKPError, generate_proof, verify_proof


_ROOT = Path(__file__).resolve().parents[1]
_FIXTURES = _ROOT / "fixtures"
_UINT32_MAX = (2**32) - 1
_CLAIM_TYPE = "value_below_threshold"
_PATIENT = json.loads((_FIXTURES / "abdm_patient_records.json").read_text(encoding="utf-8"))
_INELIGIBLE = json.loads((_FIXTURES / "ineligible_patient.json").read_text(encoding="utf-8"))
_RECORDS = {bundle["id"]: bundle for bundle in _PATIENT["bundles"]}
_RECORDS[_INELIGIBLE["id"]] = _INELIGIBLE
_VISIBILITY_EXTENSION = "https://medivault.example/fhir/StructureDefinition/record-visibility"
_INTEGER_SCALE_EXTENSION = "https://medivault.example/fhir/StructureDefinition/zkp-integer-scale"
_LOINC_SYSTEM = "http://loinc.org"
_HBA1C_CODE = "4548-4"
_DEFAULT_CORS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]


class StrictBody(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ProveRequest(StrictBody):
    recordId: str = Field(min_length=1, max_length=128)
    threshold: StrictInt = Field(ge=0, le=_UINT32_MAX)


class VerifyRequest(StrictBody):
    proof: Any
    publicSignals: Any


app = FastAPI(title="MediVault ZK demo API", version="1.0.0")
cors_origins = [
    origin.strip()
    for origin in os.environ.get("MEDIVAULT_CORS_ORIGINS", ",".join(_DEFAULT_CORS)).split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


@app.exception_handler(RequestValidationError)
async def request_validation_error_handler(
    request: Request,
    _error: RequestValidationError,
) -> JSONResponse:
    if request.url.path == "/api/zkp/verify":
        return JSONResponse(
            status_code=400,
            content={
                "verified": False,
                "error": {"code": "INVALID_REQUEST", "message": "Expected proof and publicSignals."},
            },
        )
    return JSONResponse(
        status_code=422,
        content={"error": {"code": "INVALID_REQUEST", "message": "Request fields are invalid."}},
    )


def extractPrivateInputFromFhir(fhirBundle: dict[str, Any]) -> int:
    """Extract the scaled private HbA1c witness from a patient-side FHIR Bundle."""
    if not isinstance(fhirBundle, dict) or fhirBundle.get("resourceType") != "Bundle":
        raise ZKPError("INVALID_FIXTURE", "Expected a FHIR Bundle for proof generation.")
    entries = fhirBundle.get("entry")
    if not isinstance(entries, list):
        raise ZKPError("INVALID_FIXTURE", "FHIR Bundle must contain an entry list.")

    observations = []
    for entry in entries:
        if not isinstance(entry, dict):
            continue
        resource = entry.get("resource")
        if not isinstance(resource, dict) or resource.get("resourceType") != "Observation":
            continue
        if _is_hba1c_observation(resource):
            observations.append(resource)

    if len(observations) != 1:
        raise ZKPError("INVALID_FIXTURE", "FHIR Bundle must contain exactly one HbA1c Observation.")

    observation = observations[0]
    quantity_data = observation.get("valueQuantity")
    extensions = observation.get("extension")
    if not isinstance(quantity_data, dict) or not isinstance(extensions, list):
        raise ZKPError("INVALID_FIXTURE", "The HbA1c Observation is missing quantity or scale metadata.")
    try:
        quantity = Decimal(str(quantity_data["value"]))
        if quantity_data.get("system") != "http://unitsofmeasure.org":
            raise ValueError("Unexpected quantity unit system.")
        if quantity_data.get("code") != "%":
            raise ValueError("Unexpected HbA1c quantity unit.")
        scale_value = next(
            extension["valueInteger"]
            for extension in extensions
            if isinstance(extension, dict) and extension.get("url") == _INTEGER_SCALE_EXTENSION
        )
        if isinstance(scale_value, bool) or not isinstance(scale_value, int) or scale_value < 1:
            raise ValueError("Invalid circuit integer scale.")
        scale = Decimal(scale_value)
        encoded = quantity * scale
    except (KeyError, InvalidOperation, StopIteration, TypeError, ValueError) as error:
        raise ZKPError("INVALID_FIXTURE", "The synthetic lab fixture cannot be encoded.") from error
    if not encoded.is_finite() or encoded != encoded.to_integral_value():
        raise ZKPError("INVALID_FIXTURE", "The synthetic lab value does not match its circuit encoding.")
    private_value = int(encoded)
    if private_value < 0 or private_value > _UINT32_MAX:
        raise ZKPError("INVALID_FIXTURE", "The synthetic lab value is outside the circuit range.")
    return private_value


def _entry_visibility(entry: dict[str, Any]) -> str | None:
    for extension in entry.get("extension", []):
        if isinstance(extension, dict) and extension.get("url") == _VISIBILITY_EXTENSION:
            value = extension.get("valueCode")
            return value if isinstance(value, str) else None
    return None


def _is_hba1c_observation(resource: dict[str, Any]) -> bool:
    if not isinstance(resource, dict) or resource.get("resourceType") != "Observation":
        return False
    code = resource.get("code")
    if not isinstance(code, dict) or not isinstance(code.get("coding"), list):
        return False
    return any(
        item.get("system") == _LOINC_SYSTEM and item.get("code") == _HBA1C_CODE
        for item in code["coding"]
        if isinstance(item, dict)
    )


def _doctor_bundle_view(fhir_bundle: dict[str, Any]) -> dict[str, Any]:
    result = deepcopy(fhir_bundle)
    visible_entries = []
    has_hidden_entry = False
    for entry in result.get("entry", []):
        if not isinstance(entry, dict):
            continue
        if _entry_visibility(entry) == "HIDDEN":
            has_hidden_entry = True
            continue

        resource = entry.get("resource")
        if isinstance(resource, dict) and _is_hba1c_observation(resource):
            resource.pop("valueQuantity", None)
            resource["dataAbsentReason"] = {
                "coding": [
                    {
                        "system": "http://terminology.hl7.org/CodeSystem/data-absent-reason",
                        "code": "masked",
                        "display": "Masked",
                    }
                ]
            }
            resource["extension"] = [
                extension
                for extension in resource.get("extension", [])
                if not isinstance(extension, dict)
                or extension.get("url") != _INTEGER_SCALE_EXTENSION
            ]
        visible_entries.append(entry)

    result["entry"] = visible_entries
    if has_hidden_entry:
        result.setdefault("extension", []).append(
            {"url": _VISIBILITY_EXTENSION, "valueCode": "HIDDEN"}
        )
    return result


@app.get("/api/health")
def health() -> dict[str, Any]:
    build = _ROOT / "build"
    artifacts_ready = all(
        path.exists()
        for path in (
            build / "threshold_check_js" / "threshold_check.wasm",
            build / "threshold_check_final.zkey",
            build / "verification_key.json",
        )
    )
    return {"status": "ok", "zkpReady": artifacts_ready}


@app.get("/api/patient/{abha_id}/records", response_model=None)
def patient_records(abha_id: str) -> dict[str, Any]:
    if abha_id != _PATIENT["abhaId"]:
        return JSONResponse(
            status_code=404,
            content={"error": {"code": "PATIENT_NOT_FOUND", "message": "Synthetic patient not found."}},
        )
    return {
        "abhaId": _PATIENT["abhaId"],
        "bundles": [_doctor_bundle_view(bundle) for bundle in _PATIENT["bundles"]],
    }


@app.post("/api/zkp/prove", response_model=None)
def prove(request: ProveRequest) -> dict[str, Any] | JSONResponse:
    record = _RECORDS.get(request.recordId)
    if record is None:
        return JSONResponse(
            status_code=404,
            content={"error": {"code": "RECORD_NOT_FOUND", "message": "Synthetic record not found."}},
        )
    try:
        private_value = extractPrivateInputFromFhir(record)
        generated = generate_proof({
            "privateValue": private_value,
            "threshold": request.threshold,
        })
    except ZKPError as error:
        if error.code == "INELIGIBLE_PATIENT":
            status_code = 422
        elif error.code in {"SETUP_REQUIRED", "NODE_NOT_FOUND", "TIMEOUT"}:
            status_code = 503
        elif error.code in {"INVALID_INPUT", "INVALID_FIXTURE"}:
            status_code = 422
        else:
            status_code = 500
        return JSONResponse(
            status_code=status_code,
            content={"error": {"code": error.code, "message": str(error)}},
        )
    return {
        **generated,
        "recordId": request.recordId,
        "claimType": _CLAIM_TYPE,
    }


@app.post("/api/zkp/verify", response_model=None)
def verify(request: VerifyRequest) -> dict[str, Any] | JSONResponse:
    try:
        result = verify_proof(request.proof, request.publicSignals)
    except ZKPError as error:
        status_code = 503 if error.code in {"SETUP_REQUIRED", "NODE_NOT_FOUND", "TIMEOUT"} else 400
        return JSONResponse(
            status_code=status_code,
            content={
                "verified": False,
                "error": {"code": error.code, "message": str(error)},
            },
        )
    if not result["verified"]:
        return JSONResponse(
            status_code=400,
            content={
                "verified": False,
                "error": {
                    "code": "PROOF_NOT_VERIFIED",
                    "message": "Groth16 verification rejected the proof or public signals.",
                },
                "verifyTimeMs": result["verifyTimeMs"],
            },
        )
    return result

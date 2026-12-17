"""In-memory seeded store for the Member 2 ABDM/locker API.

This module is deliberately lightweight for the hackathon demo:
- 4 synthetic Hospital Information Provider (HIP) nodes
- 1 seeded patient (4 FHIR R4-like records, one sensitive mental-health record)
- 2 seeded doctors
- granular per-doctor consent records with expiry/revocation
- tamper-aware SHA-256 hash-chain audit log
- real Groth16 proofs are produced/verified by app.services.zkp_service
"""
from __future__ import annotations

import copy
import hashlib
import json
import secrets
import threading
from datetime import datetime, timedelta, timezone
from typing import Any

# ---------------------------------------------------------------------------
# Seeded demo identities
# ---------------------------------------------------------------------------
DEFAULT_PATIENT_ABHA = "91-4821-7390-1104"
DEFAULT_PATIENT_NAME = "Aarav Sharma"
DEFAULT_DOCTOR_ID = "DR-JAIPUR-01"
DEFAULT_DOCTOR_NAME = "Dr. Meera Rathore"
SECOND_DOCTOR_ID = "DR-JAIPUR-02"
SECOND_DOCTOR_NAME = "Dr. Kabir Singh"

DEFAULT_CONSENT_MINUTES = 60

SMS_HOSPITAL_ID = "HIP-SMS-JAIPUR"
SMS_RECORD_ID = "sms-obs-ldl"
SMS_PRIVATE_VALUE = 142
SMS_THRESHOLD = 150

AIIMS_HOSPITAL_ID = "HIP-AIIMS-JODHPUR"
AIIMS_RECORD_ID = "aiims-psych-consult"

ALLOWED_MODES = {"HIDDEN", "ZKP_ONLY", "FULL_RECORD"}

# Never allow private witness/raw readings to enter audit details.
_SENSITIVE_DETAIL_KEYS = {
    "value",
    "privateValue",
    "private_value",
    "rawValue",
    "raw_value",
    "labValue",
    "lab_value",
    "reading",
    "valueQuantity",
}


class Member2Error(Exception):
    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


def _now() -> datetime:
    return datetime.now(timezone.utc)


def to_iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def now_iso() -> str:
    return to_iso(_now())


def parse_iso(value: str | None) -> datetime | None:
    if not value:
        return None
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def _safe(obj: Any) -> Any:
    if isinstance(obj, dict):
        return {k: _safe(v) for k, v in obj.items() if k not in _SENSITIVE_DETAIL_KEYS}
    if isinstance(obj, list):
        return [_safe(v) for v in obj]
    return obj


def _consent_sort_key(consent_id: str) -> int:
    try:
        return int(str(consent_id).rsplit("-", 1)[-1])
    except (ValueError, IndexError):
        return 0


def public_claim(claim: dict[str, Any] | None) -> dict[str, Any] | None:
    if not claim:
        return None
    keys = (
        "claimId",
        "claimType",
        "label",
        "statement",
        "threshold",
        "thresholdUnit",
        "comparator",
        "proofSystem",
        "circuit",
    )
    return {k: claim[k] for k in keys if k in claim}


def _seed_hospitals() -> list[dict[str, Any]]:
    return [
        {
            "hospitalId": SMS_HOSPITAL_ID,
            "name": "SMS Hospital, Jaipur",
            "city": "Jaipur",
            "state": "Rajasthan",
            "type": "Government tertiary hospital",
            "role": "HIP",
            "status": "CONNECTED",
            "fhirVersion": "R4-like",
            "fhirR4Compliant": True,
            "fhirR4Compliance": {
                "status": "COMPLIANT",
                "standard": "HL7 FHIR R4-like JSON",
                "resourceTypes": ["Observation"],
                "validator": "Synthetic demo interoperability validator",
            },
            "supportedResources": ["Observation"],
            "nodeEndpoint": f"demo://abdm/hip/{SMS_HOSPITAL_ID}/fhir",
            "connectedAt": "2026-01-15T08:00:00Z",
            "syntheticDemoNode": True,
            "note": "Synthetic HIP node. Not a live ABDM connection.",
        },
        {
            "hospitalId": "HIP-FORTIS-JAIPUR",
            "name": "Fortis Escorts, Jaipur",
            "city": "Jaipur",
            "state": "Rajasthan",
            "type": "Private multi-speciality hospital",
            "role": "HIP",
            "status": "CONNECTED",
            "fhirVersion": "R4-like",
            "fhirR4Compliant": True,
            "fhirR4Compliance": {
                "status": "COMPLIANT",
                "standard": "HL7 FHIR R4-like JSON",
                "resourceTypes": ["Immunization"],
                "validator": "Synthetic demo interoperability validator",
            },
            "supportedResources": ["Immunization"],
            "nodeEndpoint": "demo://abdm/hip/HIP-FORTIS-JAIPUR/fhir",
            "connectedAt": "2026-01-15T08:05:00Z",
            "syntheticDemoNode": True,
            "note": "Synthetic HIP node. Not a live ABDM connection.",
        },
        {
            "hospitalId": "HIP-APOLLO-JAIPUR",
            "name": "Apollo Clinic, Jaipur",
            "city": "Jaipur",
            "state": "Rajasthan",
            "type": "Private clinic / day-care",
            "role": "HIP",
            "status": "CONNECTED",
            "fhirVersion": "R4-like",
            "fhirR4Compliant": True,
            "fhirR4Compliance": {
                "status": "COMPLIANT",
                "standard": "HL7 FHIR R4-like JSON",
                "resourceTypes": ["AllergyIntolerance"],
                "validator": "Synthetic demo interoperability validator",
            },
            "supportedResources": ["AllergyIntolerance", "MedicationStatement"],
            "nodeEndpoint": "demo://abdm/hip/HIP-APOLLO-JAIPUR/fhir",
            "connectedAt": "2026-01-15T08:10:00Z",
            "syntheticDemoNode": True,
            "note": "Synthetic HIP node. Not a live ABDM connection.",
        },
        {
            "hospitalId": AIIMS_HOSPITAL_ID,
            "name": "AIIMS Jodhpur",
            "city": "Jodhpur",
            "state": "Rajasthan",
            "type": "Government tertiary hospital",
            "role": "HIP",
            "status": "CONNECTED",
            "fhirVersion": "R4-like",
            "fhirR4Compliant": True,
            "fhirR4Compliance": {
                "status": "COMPLIANT",
                "standard": "HL7 FHIR R4-like JSON",
                "resourceTypes": ["ClinicalImpression"],
                "validator": "Synthetic demo interoperability validator",
            },
            "supportedResources": ["ClinicalImpression"],
            "nodeEndpoint": "demo://abdm/hip/HIP-AIIMS-JODHPUR/fhir",
            "connectedAt": "2026-01-15T08:15:00Z",
            "syntheticDemoNode": True,
            "sensitiveByDefault": True,
            "note": "Synthetic HIP node. Mental-health record is HIDDEN by default.",
        },
    ]


def _seed_records() -> list[dict[str, Any]]:
    patient_ref = {
        "reference": f"Patient/{DEFAULT_PATIENT_ABHA}",
        "display": DEFAULT_PATIENT_NAME,
    }
    return [
        {
            "recordId": SMS_RECORD_ID,
            "abhaId": DEFAULT_PATIENT_ABHA,
            "hospitalId": SMS_HOSPITAL_ID,
            "hospitalName": "SMS Hospital, Jaipur",
            "sensitive": False,
            "defaultConsentMode": "HIDDEN",
            "resource": {
                "resourceType": "Observation",
                "id": SMS_RECORD_ID,
                "status": "final",
                "category": [
                    {
                        "coding": [
                            {
                                "system": "http://terminology.hl7.org/CodeSystem/observation-category",
                                "code": "laboratory",
                                "display": "Laboratory",
                            }
                        ]
                    }
                ],
                "code": {
                    "coding": [
                        {
                            "system": "http://loinc.org",
                            "code": "2089-1",
                            "display": "LDL Cholesterol",
                        }
                    ],
                    "text": "LDL cholesterol lab report",
                },
                "subject": patient_ref,
                "effectiveDateTime": "2026-11-28T09:15:00Z",
                "issued": "2026-11-28T11:30:00Z",
                "performer": [{"display": "SMS Hospital, Jaipur"}],
                "valueQuantity": {
                    "value": SMS_PRIVATE_VALUE,
                    "unit": "mg/dL",
                    "system": "http://unitsofmeasure.org",
                    "code": "mg/dL",
                },
                "meta": {
                    "versionId": "1",
                    "lastUpdated": "2026-11-28T11:30:00Z",
                    "source": SMS_HOSPITAL_ID,
                },
            },
            "claim": {
                "claimId": "claim-sms-ldl-below-150",
                "claimType": "threshold_below",
                "label": "LDL cholesterol",
                "statement": "LDL cholesterol is below 150 mg/dL",
                "threshold": SMS_THRESHOLD,
                "thresholdUnit": "mg/dL",
                "comparator": "<",
                "proofSystem": "Groth16 (Circom + snarkjs)",
                "circuit": "threshold_check.circom",
                "privateValue": SMS_PRIVATE_VALUE,
            },
        },
        {
            "recordId": "fortis-imm-influenza",
            "abhaId": DEFAULT_PATIENT_ABHA,
            "hospitalId": "HIP-FORTIS-JAIPUR",
            "hospitalName": "Fortis Escorts, Jaipur",
            "sensitive": False,
            "defaultConsentMode": "HIDDEN",
            "resource": {
                "resourceType": "Immunization",
                "id": "fortis-imm-influenza",
                "status": "completed",
                "vaccineCode": {
                    "coding": [
                        {
                            "system": "http://snomed.info/sct",
                            "code": "1119254008",
                            "display": "Influenza vaccine",
                        }
                    ],
                    "text": "Seasonal influenza vaccine",
                },
                "patient": patient_ref,
                "occurrenceDateTime": "2026-10-12T10:00:00Z",
                "performer": [{"actor": {"display": "Fortis Escorts, Jaipur"}}],
                "lotNumber": "SYN-FLU-2026-01",
                "meta": {
                    "versionId": "1",
                    "lastUpdated": "2026-10-12T10:00:00Z",
                    "source": "HIP-FORTIS-JAIPUR",
                },
            },
            "claim": None,
        },
        {
            "recordId": "apollo-allergy-penicillin",
            "abhaId": DEFAULT_PATIENT_ABHA,
            "hospitalId": "HIP-APOLLO-JAIPUR",
            "hospitalName": "Apollo Clinic, Jaipur",
            "sensitive": False,
            "defaultConsentMode": "HIDDEN",
            "resource": {
                "resourceType": "AllergyIntolerance",
                "id": "apollo-allergy-penicillin",
                "clinicalStatus": {
                    "coding": [
                        {
                            "system": "http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical",
                            "code": "active",
                            "display": "Active",
                        }
                    ]
                },
                "verificationStatus": {
                    "coding": [
                        {
                            "system": "http://terminology.hl7.org/CodeSystem/allergyintolerance-verification",
                            "code": "confirmed",
                            "display": "Confirmed",
                        }
                    ]
                },
                "type": "allergy",
                "category": ["medication"],
                "criticality": "high",
                "code": {
                    "coding": [
                        {
                            "system": "http://snomed.info/sct",
                            "code": "91936005",
                            "display": "Penicillin allergy",
                        }
                    ],
                    "text": "Penicillin allergy",
                },
                "patient": patient_ref,
                "onsetDateTime": "2024-03-10",
                "recordedDate": "2026-10-20T12:00:00Z",
                "note": [
                    {
                        "text": (
                            "Medication summary: avoid penicillins. "
                            "Synthetic demo data from Apollo Clinic, Jaipur."
                        )
                    }
                ],
                "meta": {
                    "versionId": "1",
                    "lastUpdated": "2026-10-20T12:00:00Z",
                    "source": "HIP-APOLLO-JAIPUR",
                },
            },
            "claim": None,
        },
        {
            "recordId": AIIMS_RECORD_ID,
            "abhaId": DEFAULT_PATIENT_ABHA,
            "hospitalId": AIIMS_HOSPITAL_ID,
            "hospitalName": "AIIMS Jodhpur",
            "sensitive": True,
            "defaultConsentMode": "HIDDEN",
            "resource": {
                "resourceType": "ClinicalImpression",
                "id": AIIMS_RECORD_ID,
                "status": "completed",
                "subject": patient_ref,
                "date": "2026-09-05T16:20:00Z",
                "description": "Sensitive psychiatric / mental-health clinical impression",
                "summary": (
                    "Synthetic confidential mental-health consultation summary. "
                    "Hidden by default and controlled by patient consent."
                ),
                "category": [
                    {
                        "coding": [
                            {
                                "system": "http://terminology.hl7.org/CodeSystem/condition-category",
                                "code": "mental-health",
                                "display": "Mental health",
                            }
                        ]
                    }
                ],
                "meta": {
                    "versionId": "1",
                    "lastUpdated": "2026-09-05T16:20:00Z",
                    "source": AIIMS_HOSPITAL_ID,
                    "security": [
                        {
                            "system": "http://terminology.hl7.org/CodeSystem/v3-Confidentiality",
                            "code": "R",
                            "display": "Restricted",
                        }
                    ],
                },
            },
            "claim": None,
        },
    ]


def _strip_value_quantities(obj: Any) -> None:
    """Remove raw FHIR valueQuantity fields for ZKP_ONLY views."""
    if isinstance(obj, dict):
        obj.pop("valueQuantity", None)
        for value in list(obj.values()):
            _strip_value_quantities(value)
    elif isinstance(obj, list):
        for value in obj:
            _strip_value_quantities(value)


class Member2Store:
    def __init__(self) -> None:
        self.lock = threading.RLock()
        self.reset_and_seed()

    # ------------------------------------------------------------------
    # Seeding / reset
    # ------------------------------------------------------------------
    def reset_and_seed(self) -> None:
        with self.lock:
            now = now_iso()
            self.patients: dict[str, dict[str, Any]] = {
                DEFAULT_PATIENT_ABHA: {
                    "abhaId": DEFAULT_PATIENT_ABHA,
                    "role": "patient",
                    "name": DEFAULT_PATIENT_NAME,
                    "registrationConsentGiven": False,
                    "registrationConsentAt": None,
                    "createdAt": "2026-01-10T07:00:00Z",
                    "synthetic": True,
                }
            }
            self.doctors: dict[str, dict[str, Any]] = {
                DEFAULT_DOCTOR_ID: {
                    "doctorId": DEFAULT_DOCTOR_ID,
                    "role": "doctor",
                    "name": DEFAULT_DOCTOR_NAME,
                    "createdAt": "2026-01-10T07:00:00Z",
                    "synthetic": True,
                },
                SECOND_DOCTOR_ID: {
                    "doctorId": SECOND_DOCTOR_ID,
                    "role": "doctor",
                    "name": SECOND_DOCTOR_NAME,
                    "createdAt": "2026-01-10T07:00:00Z",
                    "synthetic": True,
                },
            }
            self.hospitals = _seed_hospitals()
            self.records = _seed_records()
            self.consents: dict[str, dict[str, Any]] = {}
            self._consent_counter = 0
            self.audit_entries: list[dict[str, Any]] = []
            self._audit_counter = 0
            self.verification_states: dict[tuple[str, str, str], dict[str, Any]] = {}
            self.seeded_at = now

    # ------------------------------------------------------------------
    # Audit hash chain
    # ------------------------------------------------------------------
    @staticmethod
    def _hash_entry(entry: dict[str, Any]) -> str:
        payload = {k: v for k, v in entry.items() if k != "hash"}
        raw = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True, default=str)
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()

    def append_audit(
        self,
        *,
        event_type: str,
        outcome: str,
        actor_id: str,
        actor_role: str,
        patient_abha_id: str | None = None,
        doctor_id: str | None = None,
        hospital_id: str | None = None,
        record_id: str | None = None,
        consent_id: str | None = None,
        details: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        with self.lock:
            self._audit_counter += 1
            prev_hash = self.audit_entries[-1]["hash"] if self.audit_entries else "GENESIS"
            entry: dict[str, Any] = {
                "id": self._audit_counter,
                "timestamp": now_iso(),
                "eventType": event_type,
                "outcome": outcome,
                "patientAbhaId": patient_abha_id,
                "actorId": actor_id,
                "actorRole": actor_role,
                "doctorId": doctor_id,
                "hospitalId": hospital_id,
                "recordId": record_id,
                "consentId": consent_id,
                "details": _safe(details or {}),
                "previousHash": prev_hash,
            }
            entry["hash"] = self._hash_entry(entry)
            self.audit_entries.append(entry)
            return copy.deepcopy(entry)

    def verify_audit_chain(self) -> dict[str, Any]:
        with self.lock:
            prev_hash = "GENESIS"
            for entry in self.audit_entries:
                if entry.get("previousHash") != prev_hash:
                    return {
                        "valid": False,
                        "totalEvents": len(self.audit_entries),
                        "firstInvalidId": entry.get("id"),
                        "message": "previousHash mismatch",
                    }
                if entry.get("hash") != self._hash_entry(entry):
                    return {
                        "valid": False,
                        "totalEvents": len(self.audit_entries),
                        "firstInvalidId": entry.get("id"),
                        "message": "entry hash mismatch",
                    }
                prev_hash = entry["hash"]
            return {
                "valid": True,
                "totalEvents": len(self.audit_entries),
                "firstInvalidId": None,
                "message": "Audit hash chain is valid",
            }

    def get_audit_log(self, abha_id: str, limit: int = 200) -> dict[str, Any]:
        with self.lock:
            if abha_id not in self.patients:
                raise Member2Error(404, "Patient not found")
            entries = [
                copy.deepcopy(e) for e in self.audit_entries if e.get("patientAbhaId") == abha_id
            ]
            entries.reverse()  # newest first
            entries = entries[:limit]
            chain = self.verify_audit_chain()
            return {
                "abhaId": abha_id,
                "count": len(entries),
                "total": len(entries),
                "chainValid": chain["valid"],
                "tamperAware": {
                    "algorithm": "SHA-256 hash chain",
                    "chainValid": chain["valid"],
                    "firstInvalidId": chain["firstInvalidId"],
                    "totalAuditEvents": chain["totalEvents"],
                },
                "entries": entries,
            }

    # ------------------------------------------------------------------
    # Auth / registration consent
    # ------------------------------------------------------------------
    def login(self, abha_id: str, role: str, name: str | None = None) -> dict[str, Any]:
        with self.lock:
            now = _now()
            if role == "patient":
                patient = self.patients.get(abha_id)
                if patient is None:
                    patient = {
                        "abhaId": abha_id,
                        "role": "patient",
                        "name": (name or "").strip() or "ABHA Patient",
                        "registrationConsentGiven": False,
                        "registrationConsentAt": None,
                        "createdAt": to_iso(now),
                        "synthetic": True,
                    }
                    self.patients[abha_id] = patient
                self.append_audit(
                    event_type="AUTH_LOGIN",
                    outcome="SUCCESS",
                    actor_id=abha_id,
                    actor_role="patient",
                    patient_abha_id=abha_id,
                    details={"demoSession": True},
                )
                return {
                    "sessionId": f"sess_{secrets.token_hex(8)}",
                    "abhaId": abha_id,
                    "doctorId": None,
                    "role": "patient",
                    "name": patient["name"],
                    "loginAt": to_iso(now),
                    "demo": True,
                    "registrationConsentGiven": patient["registrationConsentGiven"],
                    "registrationConsentAt": patient["registrationConsentAt"],
                }

            doctor = self.doctors.get(abha_id)
            if doctor is None:
                doctor = {
                    "doctorId": abha_id,
                    "role": "doctor",
                    "name": (name or "").strip() or f"Doctor {abha_id}",
                    "createdAt": to_iso(now),
                    "synthetic": True,
                }
                self.doctors[abha_id] = doctor
            self.append_audit(
                event_type="AUTH_LOGIN",
                outcome="SUCCESS",
                actor_id=abha_id,
                actor_role="doctor",
                doctor_id=abha_id,
                details={"demoSession": True},
            )
            return {
                "sessionId": f"sess_{secrets.token_hex(8)}",
                "abhaId": abha_id,
                "doctorId": abha_id,
                "role": "doctor",
                "name": doctor["name"],
                "loginAt": to_iso(now),
                "demo": True,
                "registrationConsentGiven": None,
                "registrationConsentAt": None,
            }

    def register_consent(self, abha_id: str, name: str | None = None) -> dict[str, Any]:
        with self.lock:
            now = _now()
            patient = self.patients.get(abha_id)
            if patient is None:
                patient = {
                    "abhaId": abha_id,
                    "role": "patient",
                    "name": (name or "").strip() or "ABHA Patient",
                    "registrationConsentGiven": False,
                    "registrationConsentAt": None,
                    "createdAt": to_iso(now),
                    "synthetic": True,
                }
                self.patients[abha_id] = patient
            already = bool(patient["registrationConsentGiven"])
            if not already:
                patient["registrationConsentGiven"] = True
                patient["registrationConsentAt"] = to_iso(now)
                self.append_audit(
                    event_type="REGISTRATION_CONSENT_RECORDED",
                    outcome="RECORDED",
                    actor_id=abha_id,
                    actor_role="patient",
                    patient_abha_id=abha_id,
                    details={"registrationConsentAt": patient["registrationConsentAt"]},
                )
            return {
                "abhaId": abha_id,
                "consentGiven": True,
                "registrationConsentAt": patient["registrationConsentAt"],
                "alreadyRecorded": already,
                "message": (
                    "Locker registration consent recorded"
                    if not already
                    else "Locker registration consent was already recorded"
                ),
            }

    # ------------------------------------------------------------------
    # Hospitals / patient records
    # ------------------------------------------------------------------
    def get_hospitals(self) -> dict[str, Any]:
        with self.lock:
            return {
                "count": len(self.hospitals),
                "fhirVersion": "R4-like",
                "interoperabilityStandard": "HL7 FHIR R4-like JSON (synthetic demo)",
                "hospitals": copy.deepcopy(self.hospitals),
            }

    def _get_record(self, record_id: str, abha_id: str | None = None) -> dict[str, Any] | None:
        for rec in self.records:
            if rec["recordId"] != record_id:
                continue
            if abha_id is not None and rec["abhaId"] != abha_id:
                continue
            return rec
        return None

    def get_patient_bundle(self, abha_id: str, doctor_id: str | None = None) -> dict[str, Any]:
        with self.lock:
            patient = self.patients.get(abha_id)
            if patient is None:
                raise Member2Error(404, "Patient not found")
            now = _now()
            entries: list[dict[str, Any]] = []
            for rec in self.records:
                if rec["abhaId"] != abha_id:
                    continue
                hospital = next(
                    (h for h in self.hospitals if h["hospitalId"] == rec["hospitalId"]),
                    {"hospitalId": rec["hospitalId"], "name": rec["hospitalName"]},
                )
                entry: dict[str, Any] = {
                    "fullUrl": f"urn:uuid:{rec['recordId']}",
                    "recordId": rec["recordId"],
                    "resource": copy.deepcopy(rec["resource"]),
                    "hospital": {
                        "hospitalId": hospital["hospitalId"],
                        "name": hospital["name"],
                    },
                    "sensitive": rec["sensitive"],
                    "defaultConsentMode": rec["defaultConsentMode"],
                }
                claim = public_claim(rec.get("claim"))
                if claim:
                    entry["zkpClaim"] = claim
                if doctor_id:
                    consent = self._resolve_consent(doctor_id, rec, now)
                    entry["consent"] = {
                        "doctorId": doctor_id,
                        "mode": consent["mode"] if consent else "HIDDEN",
                        "consentId": consent["consentId"] if consent else None,
                        "status": consent["status"] if consent else "NO_CONSENT",
                        "expiresAt": consent["expiresAt"] if consent else None,
                    }
                entries.append(entry)
            return {
                "resourceType": "Bundle",
                "type": "collection",
                "timestamp": to_iso(now),
                "total": len(entries),
                "patient": {
                    "abhaId": abha_id,
                    "name": patient["name"],
                },
                "registrationConsent": {
                    "given": patient["registrationConsentGiven"],
                    "recordedAt": patient["registrationConsentAt"],
                },
                "fhirVersion": "R4-like",
                "connectedHipNodes": [
                    {"hospitalId": h["hospitalId"], "name": h["name"], "status": h["status"]}
                    for h in self.hospitals
                ],
                "entry": entries,
            }

    # ------------------------------------------------------------------
    # Consent resolution / updates / revocation
    # ------------------------------------------------------------------
    def _consent_effective_active(self, consent: dict[str, Any], now: datetime) -> bool:
        if consent["status"] == "ACTIVE":
            exp = parse_iso(consent.get("expiresAt"))
            if exp is not None and exp <= now:
                consent["status"] = "EXPIRED"
                return False
        return consent["status"] == "ACTIVE"

    def _resolve_consent(
        self, doctor_id: str, record: dict[str, Any], now: datetime
    ) -> dict[str, Any] | None:
        applicable: list[dict[str, Any]] = []
        for consent in self.consents.values():
            if consent["abhaId"] != record["abhaId"] or consent["doctorId"] != doctor_id:
                continue
            if record["recordId"] not in consent["recordIds"]:
                continue
            if not self._consent_effective_active(consent, now):
                continue
            if consent["scope"] == "record" and consent["recordId"] == record["recordId"]:
                applicable.append(consent)
            elif consent["scope"] == "hospital" and consent["hospitalId"] == record["hospitalId"]:
                applicable.append(consent)
        if not applicable:
            return None
        record_scoped = [c for c in applicable if c["scope"] == "record"]
        pool = record_scoped or applicable
        return max(pool, key=lambda c: (c["updatedAt"], _consent_sort_key(c["consentId"])))

    def update_consent(
        self,
        *,
        abha_id: str,
        doctor_id: str,
        mode: str,
        hospital_id: str | None = None,
        record_id: str | None = None,
        expires_in_minutes: int | None = None,
    ) -> dict[str, Any]:
        with self.lock:
            patient = self.patients.get(abha_id)
            if patient is None:
                raise Member2Error(404, "Patient not found")
            doctor_id = doctor_id.strip()
            if not doctor_id:
                raise Member2Error(422, "doctorId is required")
            mode = mode.upper()
            if mode not in ALLOWED_MODES:
                raise Member2Error(422, "mode must be HIDDEN, ZKP_ONLY or FULL_RECORD")

            now = _now()
            target_records: list[dict[str, Any]] = []
            if record_id:
                rec = self._get_record(record_id, abha_id)
                if rec is None:
                    raise Member2Error(404, "Record not found for this patient")
                if hospital_id and rec["hospitalId"] != hospital_id:
                    raise Member2Error(400, "recordId does not belong to hospitalId")
                hospital_id = rec["hospitalId"]
                scope = "record"
                target_records = [rec]
            elif hospital_id:
                if not any(h["hospitalId"] == hospital_id for h in self.hospitals):
                    raise Member2Error(404, "Hospital not found")
                target_records = [
                    r for r in self.records
                    if r["abhaId"] == abha_id and r["hospitalId"] == hospital_id
                ]
                if not target_records:
                    raise Member2Error(404, "No records found for this patient at this hospital")
                scope = "hospital"
                record_id = None
            else:
                raise Member2Error(422, "Provide hospitalId or recordId")

            if mode == "ZKP_ONLY":
                missing_claim = [r["recordId"] for r in target_records if not r.get("claim")]
                if missing_claim:
                    raise Member2Error(
                        400,
                        "ZKP_ONLY is only available for records with a ZKP claim "
                        f"(missing claim: {', '.join(missing_claim)})",
                    )

            minutes = expires_in_minutes if expires_in_minutes is not None else DEFAULT_CONSENT_MINUTES
            expires_at = to_iso(now + timedelta(minutes=minutes))
            target_record_ids = [r["recordId"] for r in target_records]

            existing = None
            for c in self.consents.values():
                if c["abhaId"] != abha_id or c["doctorId"] != doctor_id:
                    continue
                if c["scope"] != scope or c["status"] not in ("ACTIVE", "EXPIRED"):
                    continue
                if scope == "record" and c["recordId"] == record_id:
                    existing = c
                    break
                if scope == "hospital" and c["hospitalId"] == hospital_id:
                    existing = c
                    break

            if existing is not None:
                existing.update(
                    {
                        "mode": mode,
                        "hospitalId": hospital_id,
                        "recordId": record_id,
                        "recordIds": target_record_ids,
                        "status": "ACTIVE",
                        "updatedAt": to_iso(now),
                        "expiresAt": expires_at,
                        "expiresInMinutes": minutes,
                        "revokedAt": None,
                    }
                )
                consent = existing
            else:
                self._consent_counter += 1
                consent_id = f"consent-{self._consent_counter}"
                consent = {
                    "consentId": consent_id,
                    "abhaId": abha_id,
                    "doctorId": doctor_id,
                    "scope": scope,
                    "hospitalId": hospital_id,
                    "recordId": record_id,
                    "recordIds": target_record_ids,
                    "mode": mode,
                    "status": "ACTIVE",
                    "createdAt": to_iso(now),
                    "updatedAt": to_iso(now),
                    "expiresAt": expires_at,
                    "expiresInMinutes": minutes,
                    "revokedAt": None,
                }
                self.consents[consent_id] = consent

            event_type = "CONSENT_GRANTED" if mode in ("ZKP_ONLY", "FULL_RECORD") else "CONSENT_HIDDEN_SET"
            outcome = "GRANTED" if mode in ("ZKP_ONLY", "FULL_RECORD") else "HIDDEN"
            self.append_audit(
                event_type=event_type,
                outcome=outcome,
                actor_id=abha_id,
                actor_role="patient",
                patient_abha_id=abha_id,
                doctor_id=doctor_id,
                hospital_id=hospital_id,
                record_id=record_id,
                consent_id=consent["consentId"],
                details={
                    "mode": mode,
                    "scope": scope,
                    "hospitalId": hospital_id,
                    "recordIds": target_record_ids,
                    "expiresAt": expires_at,
                    "expiresInMinutes": minutes,
                },
            )
            return copy.deepcopy(consent)

    def revoke_consent(self, consent_id: str) -> dict[str, Any]:
        with self.lock:
            consent = self.consents.get(consent_id)
            if consent is None:
                raise Member2Error(404, "Consent not found")
            if consent["status"] != "REVOKED":
                now = _now()
                previous_mode = consent["mode"]
                previous_status = consent["status"]
                consent["status"] = "REVOKED"
                consent["revokedAt"] = to_iso(now)
                consent["updatedAt"] = to_iso(now)
                self.append_audit(
                    event_type="CONSENT_REVOKED",
                    outcome="REVOKED",
                    actor_id=consent["abhaId"],
                    actor_role="patient",
                    patient_abha_id=consent["abhaId"],
                    doctor_id=consent["doctorId"],
                    hospital_id=consent["hospitalId"],
                    record_id=consent["recordId"],
                    consent_id=consent_id,
                    details={
                        "previousMode": previous_mode,
                        "previousStatus": previous_status,
                        "hospitalId": consent["hospitalId"],
                        "recordIds": list(consent["recordIds"]),
                        "revokedAt": consent["revokedAt"],
                    },
                )
            return copy.deepcopy(consent)

    # ------------------------------------------------------------------
    # Doctor verifier gateway (zero-leakage)
    # ------------------------------------------------------------------
    def get_doctor_view(self, doctor_id: str, abha_id: str) -> tuple[dict[str, Any], int]:
        with self.lock:
            patient = self.patients.get(abha_id)
            if patient is None:
                raise Member2Error(404, "Patient not found")
            doctor = self.doctors.get(doctor_id)
            now = _now()
            entries: list[dict[str, Any]] = []
            mode_counts: dict[str, int] = {}
            for rec in self.records:
                if rec["abhaId"] != abha_id:
                    continue
                consent = self._resolve_consent(doctor_id, rec, now)
                mode = consent["mode"] if consent else "HIDDEN"
                if mode == "HIDDEN":
                    # Zero trace: hidden records are never added to the payload.
                    continue
                resource = copy.deepcopy(rec["resource"])
                entry: dict[str, Any] = {
                    "fullUrl": f"urn:uuid:{rec['recordId']}",
                    "recordId": rec["recordId"],
                    "resource": resource,
                    "hospital": {
                        "hospitalId": rec["hospitalId"],
                        "name": rec["hospitalName"],
                    },
                    "accessMode": mode,
                    "consentId": consent["consentId"] if consent else None,
                    "consentExpiresAt": consent["expiresAt"] if consent else None,
                }
                if mode == "ZKP_ONLY":
                    _strip_value_quantities(resource)
                    claim = public_claim(rec.get("claim")) or {}
                    state = self.verification_states.get((doctor_id, abha_id, rec["recordId"]))
                    claim["verificationState"] = state["state"] if state else "NOT_VERIFIED"
                    claim["lastVerifiedAt"] = state["verifiedAt"] if state else None
                    entry["resource"] = resource
                    entry["zkpClaim"] = claim
                    entry["zkpVerification"] = {
                        "state": claim["verificationState"],
                        "verifiedAt": claim["lastVerifiedAt"],
                        "claimId": claim.get("claimId"),
                    }
                entries.append(entry)
                mode_counts[mode] = mode_counts.get(mode, 0) + 1

            audit = self.append_audit(
                event_type="DOCTOR_ACCESS_ATTEMPT",
                outcome="ACCESSED" if entries else "NO_ACCESS",
                actor_id=doctor_id,
                actor_role="doctor",
                patient_abha_id=abha_id,
                doctor_id=doctor_id,
                details={
                    "returnedCount": len(entries),
                    "returnedRecordIds": [e["recordId"] for e in entries],
                    "returnedHospitalIds": sorted({e["hospital"]["hospitalId"] for e in entries}),
                    "modes": mode_counts,
                },
            )
            bundle = {
                "resourceType": "Bundle",
                "type": "collection",
                "timestamp": to_iso(now),
                "total": len(entries),
                "patient": {
                    "abhaId": abha_id,
                    "name": patient["name"],
                },
                "doctor": {
                    "doctorId": doctor_id,
                    "name": doctor["name"] if doctor else "External Consulting Doctor",
                },
                "fhirVersion": "R4-like",
                "consentEnforced": True,
                "policy": (
                    "Server-enforced consent: HIDDEN records are omitted completely; "
                    "ZKP_ONLY records remove raw valueQuantity data; revoked or expired "
                    "consents grant no access."
                ),
                "entry": entries,
            }
            return bundle, audit["id"]

    # ------------------------------------------------------------------
    # ZKP helpers
    # ------------------------------------------------------------------
    def get_claim_record(
        self, abha_id: str | None, record_id: str | None
    ) -> dict[str, Any] | None:
        with self.lock:
            if record_id:
                rec = self._get_record(record_id, abha_id)
                if rec is None:
                    raise Member2Error(404, "Record not found for this patient")
                return copy.deepcopy(rec)
            if abha_id:
                if abha_id not in self.patients:
                    raise Member2Error(404, "Patient not found")
                for rec in self.records:
                    if rec["abhaId"] == abha_id and rec.get("claim"):
                        return copy.deepcopy(rec)
                return None
            return None

    def get_record_for_claim_meta(self, record_id: str) -> dict[str, Any] | None:
        with self.lock:
            rec = self._get_record(record_id)
            return copy.deepcopy(rec) if rec else None

    def set_verification_state(
        self,
        *,
        doctor_id: str | None,
        abha_id: str | None,
        record_id: str | None,
        state: str,
        threshold: int | None,
        claim_id: str | None = None,
    ) -> None:
        if not (doctor_id and abha_id and record_id):
            return
        with self.lock:
            self.verification_states[(doctor_id, abha_id, record_id)] = {
                "state": state,
                "verifiedAt": now_iso(),
                "threshold": threshold,
                "claimId": claim_id,
            }


# Global in-memory store. app.main resets/seeds it on startup.
member2_store = Member2Store()

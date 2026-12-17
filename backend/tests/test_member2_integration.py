"""Member 2 integration tests: ABDM/FHIR locker + consent gateway + real ZKP."""
from __future__ import annotations

import copy
import json
from datetime import datetime, timedelta, timezone

from app.member2 import store as member2_store_module

PATIENT_ABHA = "91-4821-7390-1104"
DOCTOR_ID = "DR-JAIPUR-01"
SMS_RECORD_ID = "sms-obs-ldl"
AIIMS_RECORD_ID = "aiims-psych-consult"
RAW_LAB_VALUE = "142"  # seeded synthetic LDL reading (SMS Hospital Observation)
SMS_THRESHOLD = 150


def _login(client, abha_id: str, role: str, name: str | None = None) -> dict:
    body = {"abhaId": abha_id, "role": role}
    if name:
        body["name"] = name
    r = client.post("/api/auth/login", json=body)
    assert r.status_code == 200, r.text
    return r.json()


def _set_consent(
    client,
    *,
    doctor_id: str = DOCTOR_ID,
    mode: str,
    record_id: str | None = None,
    hospital_id: str | None = None,
    expires_in_minutes: int | None = 30,
) -> dict:
    body: dict = {
        "abhaId": PATIENT_ABHA,
        "doctorId": doctor_id,
        "mode": mode,
    }
    if record_id:
        body["recordId"] = record_id
    if hospital_id:
        body["hospitalId"] = hospital_id
    if expires_in_minutes is not None:
        body["expiresInMinutes"] = expires_in_minutes
    r = client.post("/api/consent/update", json=body)
    assert r.status_code == 200, r.text
    return r.json()


def _has_key(obj, key: str) -> bool:
    if isinstance(obj, dict):
        if key in obj:
            return True
        return any(_has_key(v, key) for v in obj.values())
    if isinstance(obj, list):
        return any(_has_key(v, key) for v in obj)
    return False


def _tamper(proof: dict) -> dict:
    tampered = copy.deepcopy(proof)
    tampered["pi_a"][0] = "1" if str(tampered["pi_a"][0]) != "1" else "2"
    return tampered


def test_member2_login_hospitals_and_unified_fhir_bundle(client):
    patient_session = _login(client, PATIENT_ABHA, "patient")
    assert patient_session["role"] == "patient"
    assert patient_session["abhaId"] == PATIENT_ABHA
    assert patient_session["demo"] is True

    doctor_session = _login(client, DOCTOR_ID, "doctor")
    assert doctor_session["role"] == "doctor"
    assert doctor_session["doctorId"] == DOCTOR_ID

    # Registration consent records the initial timestamp (idempotent on repeat).
    r = client.post("/api/auth/register-consent", json={"abhaId": PATIENT_ABHA})
    assert r.status_code == 200, r.text
    consent = r.json()
    assert consent["consentGiven"] is True
    assert consent["alreadyRecorded"] is False
    assert consent["registrationConsentAt"]
    r2 = client.post("/api/auth/register-consent", json={"abhaId": PATIENT_ABHA})
    assert r2.status_code == 200
    assert r2.json()["alreadyRecorded"] is True
    assert r2.json()["registrationConsentAt"] == consent["registrationConsentAt"]

    # 4 connected interoperable hospital nodes with FHIR R4-like compliance status.
    hospitals = client.get("/api/hospitals")
    assert hospitals.status_code == 200, hospitals.text
    hdata = hospitals.json()
    assert hdata["count"] == 4
    names = {h["name"] for h in hdata["hospitals"]}
    assert names == {
        "SMS Hospital, Jaipur",
        "Fortis Escorts, Jaipur",
        "Apollo Clinic, Jaipur",
        "AIIMS Jodhpur",
    }
    for hospital in hdata["hospitals"]:
        assert hospital["status"] == "CONNECTED"
        assert hospital["fhirR4Compliant"] is True
        assert hospital["fhirR4Compliance"]["standard"] == "HL7 FHIR R4-like JSON"

    # Unified FHIR R4-like Bundle pulls from all 4 HIPs in one locker.
    records = client.get(f"/api/patient/{PATIENT_ABHA}/records")
    assert records.status_code == 200, records.text
    bundle = records.json()
    assert bundle["resourceType"] == "Bundle"
    assert bundle["total"] == 4
    assert len(bundle["entry"]) == 4
    resource_types = {e["resource"]["resourceType"] for e in bundle["entry"]}
    assert resource_types == {
        "Observation",
        "Immunization",
        "AllergyIntolerance",
        "ClinicalImpression",
    }
    by_id = {e["recordId"]: e for e in bundle["entry"]}
    assert by_id[SMS_RECORD_ID]["resource"]["valueQuantity"]["value"] == int(RAW_LAB_VALUE)
    assert by_id[AIIMS_RECORD_ID]["sensitive"] is True
    assert by_id[AIIMS_RECORD_ID]["defaultConsentMode"] == "HIDDEN"


def test_hidden_aiims_record_never_appears_in_doctor_view(client):
    _login(client, PATIENT_ABHA, "patient")
    _login(client, DOCTOR_ID, "doctor")

    # No consent yet: every record is hidden, including the sensitive AIIMS record.
    r = client.get(f"/api/doctor/{DOCTOR_ID}/patient/{PATIENT_ABHA}/view")
    assert r.status_code == 200, r.text
    view = r.json()
    assert view["resourceType"] == "Bundle"
    assert view["total"] == 0
    assert view["entry"] == []
    payload = json.dumps(view).lower()
    for forbidden in ("aiims", "clinicalimpression", "mental-health", "psychiatric"):
        assert forbidden not in payload

    # Grant two non-sensitive hospitals; leave AIIMS hidden (default).
    _set_consent(client, mode="FULL_RECORD", record_id=SMS_RECORD_ID)
    _set_consent(client, mode="FULL_RECORD", hospital_id="HIP-FORTIS-JAIPUR")

    r = client.get(f"/api/doctor/{DOCTOR_ID}/patient/{PATIENT_ABHA}/view")
    assert r.status_code == 200, r.text
    view = r.json()
    assert view["total"] == 2
    ids = {e["recordId"] for e in view["entry"]}
    assert ids == {SMS_RECORD_ID, "fortis-imm-influenza"}
    raw = json.dumps(view).lower()
    for forbidden in (
        AIIMS_RECORD_ID,
        "aiims",
        "clinicalimpression",
        "mental-health",
        "psychiatric",
        "hidden by default",
    ):
        assert forbidden not in raw

    # FULL_RECORD for SMS returns the raw lab value as expected.
    sms = next(e for e in view["entry"] if e["recordId"] == SMS_RECORD_ID)
    assert sms["accessMode"] == "FULL_RECORD"
    assert sms["resource"]["valueQuantity"]["value"] == int(RAW_LAB_VALUE)


def test_zkp_only_sms_hides_raw_reading_and_real_groth16_verify_passes(client):
    _login(client, PATIENT_ABHA, "patient")
    _login(client, DOCTOR_ID, "doctor")

    consent = _set_consent(client, mode="ZKP_ONLY", record_id=SMS_RECORD_ID, expires_in_minutes=30)
    assert consent["mode"] == "ZKP_ONLY"
    assert consent["consentId"]
    assert consent["expiresAt"]

    view = client.get(f"/api/doctor/{DOCTOR_ID}/patient/{PATIENT_ABHA}/view")
    assert view.status_code == 200, view.text
    bundle = view.json()
    assert bundle["total"] == 1
    entry = bundle["entry"][0]
    assert entry["recordId"] == SMS_RECORD_ID
    assert entry["accessMode"] == "ZKP_ONLY"
    # Raw valueQuantity is stripped; claim metadata is exposed instead.
    assert _has_key(entry["resource"], "valueQuantity") is False
    assert RAW_LAB_VALUE not in json.dumps(bundle)
    assert entry["zkpClaim"]["claimType"] == "threshold_below"
    assert entry["zkpClaim"]["threshold"] == SMS_THRESHOLD
    assert entry["zkpClaim"]["verificationState"] == "NOT_VERIFIED"
    assert entry["zkpVerification"]["state"] == "NOT_VERIFIED"

    # Generate a REAL Groth16 proof through Member 3's mounted engine.
    prove = client.post(
        "/api/zkp/prove",
        json={
            "abhaId": PATIENT_ABHA,
            "doctorId": DOCTOR_ID,
            "recordId": SMS_RECORD_ID,
            "threshold": SMS_THRESHOLD,
        },
    )
    assert prove.status_code == 200, prove.text
    proved = prove.json()
    assert proved["publicSignals"] == ["1", str(SMS_THRESHOLD)]
    assert "pi_a" in proved["proof"] and "pi_c" in proved["proof"]
    assert proved["claimMeta"]["recordId"] == SMS_RECORD_ID
    assert RAW_LAB_VALUE not in json.dumps(proved["claimMeta"])
    assert RAW_LAB_VALUE not in json.dumps(proved["publicSignals"])

    # Verify with ONLY proof, publicSignals and claimMeta.
    payload = {
        "proof": proved["proof"],
        "publicSignals": proved["publicSignals"],
        "claimMeta": proved["claimMeta"],
    }
    verify = client.post("/api/zkp/verify", json=payload)
    assert verify.status_code == 200, verify.text
    body = verify.json()
    assert body["verified"] is True
    assert set(body.keys()) == {"verified", "verifyTimeMs"}
    assert isinstance(body["verifyTimeMs"], (int, float))

    # Raw medical value is rejected by the verify schema (extra field forbidden).
    bad = client.post("/api/zkp/verify", json={**payload, "value": int(RAW_LAB_VALUE)})
    assert bad.status_code == 422

    # Doctor view now shows the claim verification state, still without raw value.
    view2 = client.get(f"/api/doctor/{DOCTOR_ID}/patient/{PATIENT_ABHA}/view")
    assert view2.status_code == 200
    entry2 = view2.json()["entry"][0]
    assert entry2["zkpClaim"]["verificationState"] == "VERIFIED"
    assert entry2["zkpVerification"]["state"] == "VERIFIED"
    assert RAW_LAB_VALUE not in json.dumps(view2.json())


def test_tampered_proof_returns_400_and_is_recorded_in_audit_log(client):
    _login(client, PATIENT_ABHA, "patient")
    _login(client, DOCTOR_ID, "doctor")

    prove = client.post(
        "/api/zkp/prove",
        json={
            "abhaId": PATIENT_ABHA,
            "doctorId": DOCTOR_ID,
            "recordId": SMS_RECORD_ID,
            "threshold": SMS_THRESHOLD,
        },
    )
    assert prove.status_code == 200, prove.text
    real = prove.json()

    # Tamper the real proof and submit it to /api/zkp/verify.
    r = client.post(
        "/api/zkp/verify",
        json={
            "proof": _tamper(real["proof"]),
            "publicSignals": real["publicSignals"],
            "claimMeta": real["claimMeta"],
        },
    )
    assert r.status_code == 400, r.text
    body = r.json()
    assert body["verified"] is False
    assert body["error"]
    assert set(body.keys()) == {"verified", "error"}

    # Tamper-demo helper also rejects the tampered proof and logs it.
    demo = client.post(
        "/api/zkp/tamper-demo",
        json={
            "proof": real["proof"],
            "publicSignals": real["publicSignals"],
            "claimMeta": real["claimMeta"],
        },
    )
    assert demo.status_code == 400, demo.text
    demo_body = demo.json()
    assert demo_body["verified"] is False
    assert demo_body["tamperDemo"] is True
    assert demo_body["auditEventId"] > 0

    logs = client.get(f"/api/patient/{PATIENT_ABHA}/audit-log")
    assert logs.status_code == 200, logs.text
    log_body = logs.json()
    assert log_body["chainValid"] is True
    tampered = [
        e
        for e in log_body["entries"]
        if e["eventType"] == "ZKP_VERIFICATION" and e["outcome"] == "TAMPERED_REJECTED"
    ]
    assert len(tampered) >= 2
    for entry in tampered:
        assert entry["timestamp"]
        assert entry["recordId"] == SMS_RECORD_ID
        assert entry["doctorId"] == DOCTOR_ID
        assert RAW_LAB_VALUE not in json.dumps(entry["details"])


def test_revoking_consent_immediately_removes_hospital_record(client):
    _login(client, PATIENT_ABHA, "patient")
    _login(client, DOCTOR_ID, "doctor")

    sms_consent = _set_consent(client, mode="FULL_RECORD", record_id=SMS_RECORD_ID)
    _set_consent(client, mode="FULL_RECORD", hospital_id="HIP-FORTIS-JAIPUR")

    before = client.get(f"/api/doctor/{DOCTOR_ID}/patient/{PATIENT_ABHA}/view")
    assert before.status_code == 200
    before_data = before.json()
    assert before_data["total"] == 2
    assert SMS_RECORD_ID in {e["recordId"] for e in before_data["entry"]}

    revoke = client.post(f"/api/consent/revoke/{sms_consent['consentId']}")
    assert revoke.status_code == 200, revoke.text
    assert revoke.json()["status"] == "REVOKED"
    assert revoke.json()["revokedAt"]

    after = client.get(f"/api/doctor/{DOCTOR_ID}/patient/{PATIENT_ABHA}/view")
    assert after.status_code == 200
    after_data = after.json()
    assert after_data["total"] == 1
    assert [e["recordId"] for e in after_data["entry"]] == ["fortis-imm-influenza"]
    raw_after = json.dumps(after_data)
    assert SMS_RECORD_ID not in raw_after
    assert "SMS Hospital" not in raw_after
    assert RAW_LAB_VALUE not in raw_after

    logs = client.get(f"/api/patient/{PATIENT_ABHA}/audit-log").json()
    assert any(
        e["eventType"] == "CONSENT_REVOKED" and e["consentId"] == sms_consent["consentId"]
        for e in logs["entries"]
    )


def test_expired_consent_returns_zero_records_for_hospital(client, monkeypatch):
    _login(client, PATIENT_ABHA, "patient")
    _login(client, DOCTOR_ID, "doctor")

    _set_consent(
        client,
        mode="FULL_RECORD",
        hospital_id="HIP-FORTIS-JAIPUR",
        expires_in_minutes=5,
    )
    before = client.get(f"/api/doctor/{DOCTOR_ID}/patient/{PATIENT_ABHA}/view")
    assert before.status_code == 200
    assert before.json()["total"] == 1
    assert before.json()["entry"][0]["recordId"] == "fortis-imm-influenza"

    future = datetime.now(timezone.utc) + timedelta(minutes=10)
    monkeypatch.setattr(member2_store_module, "_now", lambda: future)

    after = client.get(f"/api/doctor/{DOCTOR_ID}/patient/{PATIENT_ABHA}/view")
    assert after.status_code == 200
    assert after.json()["total"] == 0
    assert after.json()["entry"] == []
    assert "Fortis" not in json.dumps(after.json())

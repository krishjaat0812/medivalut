"""Live end-to-end demo for the Member 2 /api backend.

Run with the server on http://127.0.0.1:8000:
    python scripts/demo_member2_flow.py

Checks the 4-HIP FHIR bundle, HIDDEN/ZKP_ONLY consent gateway, real Groth16
proof generation + verification, tamper rejection and instant revocation.
"""
from __future__ import annotations

import json
import os

import httpx

BASE = os.environ.get("MEDIVAULT_BASE_URL", "http://127.0.0.1:8000")
PATIENT_ABHA = "91-4821-7390-1104"
DOCTOR_ID = "DR-JAIPUR-01"
SMS_RECORD = "sms-obs-ldl"
AIIMS_RECORD = "aiims-psych-consult"
RAW_VALUE = "142"


def main() -> None:
    with httpx.Client(base_url=BASE, timeout=180) as client:
        health = client.get("/health")
        health.raise_for_status()
        print("health:", json.dumps(health.json()))

        login_p = client.post(
            "/api/auth/login",
            json={"abhaId": PATIENT_ABHA, "role": "patient"},
        )
        login_p.raise_for_status()
        print("patient login:", login_p.json()["name"], login_p.json()["role"])

        login_d = client.post(
            "/api/auth/login",
            json={"abhaId": DOCTOR_ID, "role": "doctor"},
        )
        login_d.raise_for_status()
        print("doctor login:", login_d.json()["name"], login_d.json()["role"])

        reg = client.post("/api/auth/register-consent", json={"abhaId": PATIENT_ABHA})
        reg.raise_for_status()
        print("registration consent:", reg.json()["registrationConsentAt"])

        hospitals = client.get("/api/hospitals")
        hospitals.raise_for_status()
        print("hospitals:", hospitals.json()["count"], "connected HIP nodes")

        records = client.get(f"/api/patient/{PATIENT_ABHA}/records")
        records.raise_for_status()
        bundle = records.json()
        print("patient FHIR bundle:", bundle["resourceType"], "total", bundle["total"])

        # ZKP_ONLY SMS + FULL_RECORD Fortis; AIIMS stays HIDDEN by default.
        sms_consent = client.post(
            "/api/consent/update",
            json={
                "abhaId": PATIENT_ABHA,
                "doctorId": DOCTOR_ID,
                "recordId": SMS_RECORD,
                "mode": "ZKP_ONLY",
                "expiresInMinutes": 30,
            },
        )
        sms_consent.raise_for_status()
        consent_id = sms_consent.json()["consentId"]

        fortis_consent = client.post(
            "/api/consent/update",
            json={
                "abhaId": PATIENT_ABHA,
                "doctorId": DOCTOR_ID,
                "hospitalId": "HIP-FORTIS-JAIPUR",
                "mode": "FULL_RECORD",
                "expiresInMinutes": 30,
            },
        )
        fortis_consent.raise_for_status()

        view = client.get(f"/api/doctor/{DOCTOR_ID}/patient/{PATIENT_ABHA}/view")
        view.raise_for_status()
        view_json = view.json()
        view_text = json.dumps(view_json)
        assert AIIMS_RECORD not in view_text and "AIIMS" not in view_text
        assert RAW_VALUE not in view_text
        assert view_json["total"] == 2
        sms_entry = next(e for e in view_json["entry"] if e["recordId"] == SMS_RECORD)
        assert sms_entry["accessMode"] == "ZKP_ONLY"
        assert "valueQuantity" not in json.dumps(sms_entry["resource"])
        print("doctor view: AIIMS hidden, SMS raw value stripped, Fortis visible")

        prove = client.post(
            "/api/zkp/prove",
            json={
                "abhaId": PATIENT_ABHA,
                "doctorId": DOCTOR_ID,
                "recordId": SMS_RECORD,
                "threshold": 150,
            },
        )
        prove.raise_for_status()
        proved = prove.json()
        print("Groth16 prove: publicSignals", proved["publicSignals"], "ms", proved["proveTimeMs"])

        verify_payload = {
            "proof": proved["proof"],
            "publicSignals": proved["publicSignals"],
            "claimMeta": proved["claimMeta"],
        }
        verify = client.post("/api/zkp/verify", json=verify_payload)
        verify.raise_for_status()
        print("Groth16 verify:", json.dumps(verify.json()))
        assert verify.json()["verified"] is True

        tamper = client.post("/api/zkp/tamper-demo", json=verify_payload)
        print("tamper demo status:", tamper.status_code, tamper.json()["error"])
        assert tamper.status_code == 400
        assert tamper.json()["verified"] is False

        revoke = client.post(f"/api/consent/revoke/{consent_id}")
        revoke.raise_for_status()
        after = client.get(f"/api/doctor/{DOCTOR_ID}/patient/{PATIENT_ABHA}/view")
        after.raise_for_status()
        after_text = json.dumps(after.json())
        assert SMS_RECORD not in after_text and "SMS Hospital" not in after_text
        assert after.json()["total"] == 1
        print("revoked consent:", consent_id, "-> SMS record removed immediately")

        audit = client.get(f"/api/patient/{PATIENT_ABHA}/audit-log")
        audit.raise_for_status()
        audit_json = audit.json()
        print(
            "audit log:",
            audit_json["count"],
            "events; chainValid =",
            audit_json["chainValid"],
        )
        outcomes = [e["outcome"] for e in audit_json["entries"]]
        assert "VERIFIED" in outcomes
        assert "TAMPERED_REJECTED" in outcomes
        assert "REVOKED" in outcomes
        print("audit outcomes present:", sorted(set(outcomes)))


if __name__ == "__main__":
    main()

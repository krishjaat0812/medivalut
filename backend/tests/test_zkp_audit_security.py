import copy
import json
from datetime import timedelta
from pathlib import Path

from conftest import approve_consent

from app.core.utils import utcnow
from app.db.database import SessionLocal
from app.db.models import AuditLog, EmergencyAccessLog, ProofVerification
from app.services import zkp_service


def _setup_consented_record(client, make_user, upload_pdf, *, category="vitals"):
    patient = make_user("patient")
    doctor = make_user("doctor")
    r = upload_pdf(patient["headers"], title="Synthetic Vitals", category=category)
    assert r.status_code == 201, r.text
    record_id = r.json()["id"]
    c = client.post(
        "/consents/request",
        headers=doctor["headers"],
        json={"patient_id": patient["id"], "record_id": record_id, "purpose": "treatment"},
    )
    assert c.status_code == 201, c.text
    consent_id = c.json()["consent"]["id"]
    approve_consent(client, patient["headers"], consent_id)
    return patient, doctor, record_id, consent_id


def _generate(value: int, threshold: int, tmp_path: Path):
    result = zkp_service.generate_proof(value, threshold, out_dir=str(tmp_path))
    proof = json.loads(Path(result["proofFile"]).read_text())
    signals = json.loads(Path(result["publicFile"]).read_text())
    return proof, signals


def test_zkp_status(client, make_user):
    user = make_user("patient")
    r = client.get("/zkp/status", headers=user["headers"])
    assert r.status_code == 200
    body = r.json()
    assert body["proof_type"] == "threshold_below"
    assert body["artifacts_ready"] is True
    assert body["node_available"] is True


def test_valid_zkp_proof_selective_disclosure(client, make_user, upload_pdf, tmp_path):
    patient, doctor, record_id, _ = _setup_consented_record(client, make_user, upload_pdf)
    proof, signals = _generate(42, 100, tmp_path)
    assert signals == ["1", "100"]

    r = client.post(
        "/zkp/verify",
        headers=doctor["headers"],
        json={
            "patient_id": patient["id"],
            "purpose": "treatment",
            "proof_type": "threshold_below",
            "threshold": 100,
            "proof": proof,
            "public_signals": signals,
            "record_id": record_id,
            "category": "vitals",
        },
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["verified"] is True
    assert body["public_result"] is True
    assert body["threshold"] == 100
    assert "42" not in json.dumps({k: v for k, v in body.items() if k != "verification_id"})
    assert body["reason"] is None

    db = SessionLocal()
    try:
        row = db.get(ProofVerification, body["verification_id"])
        assert row is not None
        assert row.is_valid is True
        assert row.public_result is True
        assert "42" not in row.proof_hash  # hash only, no witness
    finally:
        db.close()

    # Audit log records the disclosure without private values.
    logs = client.get("/audit/logs?action=zkp.verify", headers=doctor["headers"])
    assert logs.status_code == 200
    assert len(logs.json()) == 1
    entry = logs.json()[0]
    assert entry["actor_user_id"] == doctor["id"]
    assert entry["purpose"] == "treatment"
    assert "proof_verify" not in entry["details"]
    assert "42" not in (entry["details"] or "")


def test_invalid_zkp_proof_is_rejected(client, make_user, upload_pdf, tmp_path):
    patient, doctor, record_id, _ = _setup_consented_record(client, make_user, upload_pdf)
    proof, signals = _generate(42, 100, tmp_path)
    tampered = copy.deepcopy(proof)
    tampered["pi_a"][0] = "1"  # invalid group element / tampered proof

    r = client.post(
        "/zkp/verify",
        headers=doctor["headers"],
        json={
            "patient_id": patient["id"],
            "purpose": "treatment",
            "proof_type": "threshold_below",
            "threshold": 100,
            "proof": tampered,
            "public_signals": signals,
            "record_id": record_id,
        },
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["verified"] is False
    assert body["public_result"] is None
    assert body["reason"] == "proof_invalid"

    db = SessionLocal()
    try:
        row = db.get(ProofVerification, body["verification_id"])
        assert row is not None and row.is_valid is False
    finally:
        db.close()


def test_zkp_valid_proof_but_threshold_not_met(client, make_user, upload_pdf, tmp_path):
    patient, doctor, record_id, _ = _setup_consented_record(client, make_user, upload_pdf)
    # value 150 is NOT below threshold 100, so output is 0. Proof is valid math but statement is false.
    proof, signals = _generate(150, 100, tmp_path)
    assert signals == ["0", "100"]

    r = client.post(
        "/zkp/verify",
        headers=doctor["headers"],
        json={
            "patient_id": patient["id"],
            "purpose": "treatment",
            "proof_type": "threshold_below",
            "threshold": 100,
            "proof": proof,
            "public_signals": signals,
            "record_id": record_id,
        },
    )
    assert r.status_code == 200
    body = r.json()
    assert body["verified"] is False
    assert body["public_result"] is False
    assert body["reason"] == "threshold_not_met"


def test_zkp_public_signal_threshold_mismatch(client, make_user, upload_pdf, tmp_path):
    patient, doctor, record_id, _ = _setup_consented_record(client, make_user, upload_pdf)
    proof, signals = _generate(42, 100, tmp_path)

    # Ask for threshold 99 while the proof's public threshold signal is 100.
    r = client.post(
        "/zkp/verify",
        headers=doctor["headers"],
        json={
            "patient_id": patient["id"],
            "purpose": "treatment",
            "proof_type": "threshold_below",
            "threshold": 99,
            "proof": proof,
            "public_signals": signals,
            "record_id": record_id,
        },
    )
    assert r.status_code == 200
    body = r.json()
    assert body["verified"] is False
    assert body["reason"] == "threshold_mismatch"


def test_zkp_requires_consent_and_valid_purpose(client, make_user, upload_pdf, tmp_path):
    patient = make_user("patient")
    doctor = make_user("doctor")
    record_id = upload_pdf(patient["headers"], category="vitals").json()["id"]
    proof, signals = _generate(42, 100, tmp_path)

    payload = {
        "patient_id": patient["id"],
        "purpose": "treatment",
        "proof_type": "threshold_below",
        "threshold": 100,
        "proof": proof,
        "public_signals": signals,
        "record_id": record_id,
    }
    # No consent -> 403
    r = client.post("/zkp/verify", headers=doctor["headers"], json=payload)
    assert r.status_code == 403

    # Invalid purpose -> 403
    bad = dict(payload, purpose="marketing")
    r = client.post("/zkp/verify", headers=doctor["headers"], json=bad)
    assert r.status_code == 403
    assert "INVALID_PURPOSE" in r.json()["detail"]

    # Patient cannot call /zkp/verify
    r = client.post("/zkp/verify", headers=patient["headers"], json=payload)
    assert r.status_code == 403


def test_audit_chain_integrity_and_tamper_detection(client, make_user, make_admin, upload_pdf):
    admin = make_admin()
    patient = make_user("patient")
    upload_pdf(patient["headers"])
    client.put("/patients/me", headers=patient["headers"], json={"blood_group": "B+"})

    # Admin needs a real token; create one by logging in.
    admin_login = client.post("/auth/login", json={"email": admin["email"], "password": admin["password"]})
    assert admin_login.status_code == 200
    admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

    verify = client.get("/audit/verify", headers=admin_headers)
    assert verify.status_code == 200
    body = verify.json()
    assert body["valid"] is True
    assert body["total_events"] >= 3
    assert body["first_invalid_id"] is None

    # Admin sees all logs; patient sees only own actions.
    all_logs = client.get("/audit/logs", headers=admin_headers).json()
    patient_logs = client.get("/audit/logs", headers=patient["headers"]).json()
    assert len(all_logs) >= len(patient_logs)
    assert all(row["actor_user_id"] == patient["id"] for row in patient_logs)

    # Tamper with an earlier event's content directly in the DB.
    db = SessionLocal()
    try:
        first = db.query(AuditLog).order_by(AuditLog.id.asc()).first()
        first_id = first.id
        first.details = '{"tampered":true}'
        db.commit()
    finally:
        db.close()

    verify2 = client.get("/audit/verify", headers=admin_headers)
    assert verify2.status_code == 200
    body2 = verify2.json()
    assert body2["valid"] is False
    assert body2["first_invalid_id"] == first_id


def test_emergency_access_logged_and_limited(client, make_user, upload_pdf):
    patient = make_user("patient")
    doctor = make_user("doctor")
    record_id = upload_pdf(patient["headers"], category="lab_report").json()["id"]

    # Before emergency, purpose=emergency is denied and there is no silent bypass.
    assert client.get(f"/records/{record_id}?purpose=emergency", headers=doctor["headers"]).status_code == 403

    # Reason is required.
    r = client.post(
        "/emergency/request",
        headers=doctor["headers"],
        json={"patient_id": patient["id"], "reason": "x"},
    )
    assert r.status_code == 422

    # Invalid scope rejected.
    r = client.post(
        "/emergency/request",
        headers=doctor["headers"],
        json={"patient_id": patient["id"], "reason": "Unconscious patient in ER", "scope": ["mental_health"]},
    )
    assert r.status_code == 422

    # Valid break-glass request.
    r = client.post(
        "/emergency/request",
        headers=doctor["headers"],
        json={"patient_id": patient["id"], "reason": "Unconscious patient in ER", "duration_minutes": 30},
    )
    assert r.status_code == 201, r.text
    em = r.json()
    assert em["status"] == "active"
    assert "lab_report" in em["scope"]

    # Access with purpose=emergency is allowed and marked in the audit log.
    meta = client.get(f"/records/{record_id}?purpose=emergency", headers=doctor["headers"])
    assert meta.status_code == 200
    dl = client.get(f"/records/{record_id}/download?purpose=emergency", headers=doctor["headers"])
    assert dl.status_code == 200

    logs = client.get("/audit/logs?action=record.download", headers=doctor["headers"]).json()
    assert len(logs) == 1
    assert logs[0]["purpose"] == "emergency"
    assert json.loads(logs[0]["details"])["emergency"] is True

    # Normal purpose still needs consent (no silent bypass).
    assert client.get(f"/records/{record_id}?purpose=treatment", headers=doctor["headers"]).status_code == 403

    # Emergency request itself is audited and visible to the patient.
    patient_history = client.get("/emergency/history", headers=patient["headers"])
    assert patient_history.status_code == 200
    assert len(patient_history.json()) == 1

    # Expire the emergency access -> access is denied again.
    db = SessionLocal()
    try:
        row = db.get(EmergencyAccessLog, em["id"])
        row.expires_at = utcnow() - timedelta(minutes=1)
        db.commit()
    finally:
        db.close()
    assert client.get(f"/records/{record_id}?purpose=emergency", headers=doctor["headers"]).status_code == 403


def test_policy_rejections(client, make_user, upload_pdf):
    patient = make_user("patient")
    doctor = make_user("doctor")
    record_id = upload_pdf(patient["headers"], category="lab_report").json()["id"]

    # No consent
    d = client.post(
        "/policy/evaluate",
        headers=doctor["headers"],
        json={"patient_id": patient["id"], "purpose": "treatment", "action": "view_metadata", "record_id": record_id},
    ).json()
    assert d["allow"] is False
    assert d["reason_code"] == "NO_CONSENT"

    # Invalid purpose
    d = client.post(
        "/policy/evaluate",
        headers=doctor["headers"],
        json={"patient_id": patient["id"], "purpose": "advertising", "action": "view_metadata", "record_id": record_id},
    ).json()
    assert d["allow"] is False
    assert d["reason_code"] == "INVALID_PURPOSE"

    # Emergency purpose without break-glass
    d = client.post(
        "/policy/evaluate",
        headers=doctor["headers"],
        json={"patient_id": patient["id"], "purpose": "emergency", "action": "view_metadata", "record_id": record_id},
    ).json()
    assert d["allow"] is False
    assert d["reason_code"] == "EMERGENCY_ACCESS_REQUIRED"

    # Consent for one category cannot grant access to another category.
    c = client.post(
        "/consents/request",
        headers=doctor["headers"],
        json={"patient_id": patient["id"], "category": "general", "purpose": "treatment", "can_download": False},
    )
    assert c.status_code == 201
    consent_id = c.json()["consent"]["id"]
    approve_consent(client, patient["headers"], consent_id)

    d = client.post(
        "/policy/evaluate",
        headers=doctor["headers"],
        json={"patient_id": patient["id"], "purpose": "treatment", "action": "view_metadata", "record_id": record_id},
    ).json()
    assert d["allow"] is False
    assert d["reason_code"] == "CATEGORY_NOT_PERMITTED"

    # Download is denied when can_download is false.
    c2 = client.post(
        "/consents/request",
        headers=doctor["headers"],
        json={"patient_id": patient["id"], "category": "lab_report", "purpose": "treatment", "can_download": False},
    )
    consent2 = c2.json()["consent"]["id"]
    approve_consent(client, patient["headers"], consent2)
    d = client.post(
        "/policy/evaluate",
        headers=doctor["headers"],
        json={"patient_id": patient["id"], "purpose": "treatment", "action": "download_record", "record_id": record_id},
    ).json()
    assert d["allow"] is False
    assert d["reason_code"] == "ACTION_NOT_PERMITTED"


def test_health_and_mock_abdm(client, make_user):
    h = client.get("/health")
    assert h.status_code == 200
    assert h.json()["status"] == "ok"
    assert h.json()["abdm_mode"] == "mock"

    doctor = make_user("doctor")
    r = client.get("/abdm/mock/records/ABHA-SYNTHETIC-123", headers=doctor["headers"])
    assert r.status_code == 200
    body = r.json()
    assert body["mock"] is True
    assert "MOCK" in body["label"].upper()
    assert len(body["records"]) >= 1
    assert "synthetic" in json.dumps(body).lower()

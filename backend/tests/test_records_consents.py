from datetime import timedelta

from conftest import SYNTHETIC_PDF, approve_consent

from app.core.utils import utcnow
from app.db.database import SessionLocal
from app.db.models import ConsentRequest


def test_patient_profile_get_update_and_synthetic_metric(client, make_user):
    patient = make_user("patient")
    r = client.get("/patients/me", headers=patient["headers"])
    assert r.status_code == 200
    assert r.json()["email"] == patient["email"]

    r = client.put(
        "/patients/me",
        headers=patient["headers"],
        json={"blood_group": "A+", "synthetic_metric_value": 42, "synthetic_metric_name": "synthetic_ldl"},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["blood_group"] == "A+"
    assert body["synthetic_metric_value"] == 42


def test_record_upload_encryption_listing_download_delete_and_ownership(client, make_user, upload_pdf):
    patient = make_user("patient")
    other = make_user("patient")
    r = upload_pdf(patient["headers"], filename="lab.pdf", title="Synthetic Lab")
    assert r.status_code == 201, r.text
    meta = r.json()
    record_id = meta["id"]
    assert meta["original_filename"] == "lab.pdf"
    assert "stored_filename" not in meta
    assert meta["sha256"]

    # Stored file must be encrypted (no plaintext PDF header).
    from pathlib import Path

    from app.core.config import get_settings

    files = list(Path(get_settings().STORAGE_DIR).glob("*.enc"))
    assert len(files) == 1
    raw = files[0].read_bytes()
    assert not raw.startswith(b"%PDF")
    assert SYNTHETIC_PDF not in raw

    # Owner lists and downloads
    listing = client.get("/records", headers=patient["headers"])
    assert listing.status_code == 200
    assert [x["id"] for x in listing.json()] == [record_id]

    dl = client.get(f"/records/{record_id}/download", headers=patient["headers"])
    assert dl.status_code == 200
    assert dl.content == SYNTHETIC_PDF
    assert dl.headers["content-type"].startswith("application/pdf")

    # Metadata view does not expose contents
    meta_r = client.get(f"/records/{record_id}", headers=patient["headers"])
    assert meta_r.status_code == 200
    assert "content" not in meta_r.json()

    # Another patient is isolated
    assert client.get(f"/records/{record_id}", headers=other["headers"]).status_code == 403
    assert client.get(f"/records/{record_id}/download", headers=other["headers"]).status_code == 403
    assert client.delete(f"/records/{record_id}", headers=other["headers"]).status_code == 403

    # Doctor without consent is denied
    doctor = make_user("doctor")
    assert client.get(f"/records/{record_id}", headers=doctor["headers"]).status_code == 403
    assert client.get(f"/records/{record_id}/download", headers=doctor["headers"]).status_code == 403
    assert client.get(f"/records?patient_id={patient['id']}", headers=doctor["headers"]).status_code == 403

    # Owner deletes (soft delete)
    d = client.delete(f"/records/{record_id}", headers=patient["headers"])
    assert d.status_code == 200
    assert client.get(f"/records/{record_id}", headers=patient["headers"]).status_code == 404
    assert client.get(f"/records/{record_id}/download", headers=patient["headers"]).status_code == 404
    assert client.get("/records", headers=patient["headers"]).json() == []


def test_upload_validation(client, make_user):
    patient = make_user("patient")

    # Unsupported extension
    r = client.post(
        "/records/upload",
        headers=patient["headers"],
        data={"title": "Bad", "category": "general"},
        files={"file": ("virus.exe", b"MZ fake", "application/pdf")},
    )
    assert r.status_code == 415

    # Fake PDF content
    r = client.post(
        "/records/upload",
        headers=patient["headers"],
        data={"title": "Fake", "category": "general"},
        files={"file": ("fake.pdf", b"not a real pdf", "application/pdf")},
    )
    assert r.status_code == 415

    # Mismatched content type
    r = client.post(
        "/records/upload",
        headers=patient["headers"],
        data={"title": "Mismatch", "category": "general"},
        files={"file": ("x.pdf", SYNTHETIC_PDF, "image/png")},
    )
    assert r.status_code == 415

    # Empty title
    r = client.post(
        "/records/upload",
        headers=patient["headers"],
        data={"title": " ", "category": "general"},
        files={"file": ("x.pdf", SYNTHETIC_PDF, "application/pdf")},
    )
    assert r.status_code == 422

    # Invalid category
    r = client.post(
        "/records/upload",
        headers=patient["headers"],
        data={"title": "T", "category": "not_a_category"},
        files={"file": ("x.pdf", SYNTHETIC_PDF, "application/pdf")},
    )
    assert r.status_code == 422


def _request_consent(client, doctor, patient, record_id, purpose="treatment", can_download=True):
    return client.post(
        "/consents/request",
        headers=doctor["headers"],
        json={
            "patient_id": patient["id"],
            "record_id": record_id,
            "purpose": purpose,
            "can_download": can_download,
        },
    )


def test_consent_request_approve_and_access(client, make_user, upload_pdf):
    patient = make_user("patient")
    doctor = make_user("doctor")
    record_id = upload_pdf(patient["headers"]).json()["id"]

    r = _request_consent(client, doctor, patient, record_id)
    assert r.status_code == 201, r.text
    consent_id = r.json()["consent"]["id"]

    pending = client.get("/consents/pending", headers=patient["headers"])
    assert pending.status_code == 200
    assert any(c["id"] == consent_id for c in pending.json())

    approved = approve_consent(client, patient["headers"], consent_id)
    assert approved["consent"]["status"] == "approved"
    assert approved["consent"]["expires_at"] is not None

    # Doctor is now allowed metadata, list, download, and policy allows.
    assert client.get(f"/records/{record_id}", headers=doctor["headers"]).status_code == 200
    listed = client.get(f"/records?patient_id={patient['id']}", headers=doctor["headers"])
    assert listed.status_code == 200
    assert len(listed.json()) == 1
    dl = client.get(f"/records/{record_id}/download", headers=doctor["headers"])
    assert dl.status_code == 200
    assert dl.content == SYNTHETIC_PDF

    decision = client.post(
        "/policy/evaluate",
        headers=doctor["headers"],
        json={"patient_id": patient["id"], "purpose": "treatment", "action": "download_record", "record_id": record_id},
    )
    assert decision.status_code == 200
    assert decision.json()["allow"] is True
    assert decision.json()["reason_code"] == "CONSENT_GRANTED"

    # Doctor cannot use a different, unconsented purpose.
    bad_purpose = client.get(f"/records/{record_id}?purpose=research", headers=doctor["headers"])
    assert bad_purpose.status_code == 403

    # Patient 2 cannot approve someone else's consent.
    other_patient = make_user("patient")
    r2 = _request_consent(client, doctor, patient, record_id)
    cid2 = r2.json()["consent"]["id"]
    assert client.post(f"/consents/{cid2}/approve", headers=other_patient["headers"], json={}).status_code == 403

    # History is visible to the patient.
    history = client.get("/consents/history", headers=patient["headers"])
    assert history.status_code == 200
    assert len(history.json()) >= 1


def test_consent_denied_never_grants_access(client, make_user, upload_pdf):
    patient = make_user("patient")
    doctor = make_user("doctor")
    record_id = upload_pdf(patient["headers"]).json()["id"]
    consent_id = _request_consent(client, doctor, patient, record_id).json()["consent"]["id"]

    denied = client.post(f"/consents/{consent_id}/deny", headers=patient["headers"])
    assert denied.status_code == 200
    assert denied.json()["consent"]["status"] == "denied"

    assert client.get(f"/records/{record_id}", headers=doctor["headers"]).status_code == 403
    assert client.get(f"/records/{record_id}/download", headers=doctor["headers"]).status_code == 403

    decision = client.post(
        "/policy/evaluate",
        headers=doctor["headers"],
        json={"patient_id": patient["id"], "purpose": "treatment", "action": "view_metadata", "record_id": record_id},
    ).json()
    assert decision["allow"] is False
    assert decision["reason_code"] in ("CONSENT_NOT_APPROVED", "NO_CONSENT")

    # Cannot approve after denial.
    assert client.post(f"/consents/{consent_id}/approve", headers=patient["headers"], json={}).status_code == 409


def test_consent_revoked_blocks_access(client, make_user, upload_pdf):
    patient = make_user("patient")
    doctor = make_user("doctor")
    record_id = upload_pdf(patient["headers"]).json()["id"]
    consent_id = _request_consent(client, doctor, patient, record_id).json()["consent"]["id"]
    approve_consent(client, patient["headers"], consent_id)
    assert client.get(f"/records/{record_id}", headers=doctor["headers"]).status_code == 200

    revoked = client.post(f"/consents/{consent_id}/revoke", headers=patient["headers"])
    assert revoked.status_code == 200
    assert revoked.json()["consent"]["status"] == "revoked"

    r = client.get(f"/records/{record_id}", headers=doctor["headers"])
    assert r.status_code == 403
    decision = client.post(
        "/policy/evaluate",
        headers=doctor["headers"],
        json={"patient_id": patient["id"], "purpose": "treatment", "action": "view_metadata", "record_id": record_id},
    ).json()
    assert decision["allow"] is False


def test_expired_consent_blocks_access(client, make_user, upload_pdf):
    patient = make_user("patient")
    doctor = make_user("doctor")
    record_id = upload_pdf(patient["headers"]).json()["id"]
    request_expiry = (utcnow() + timedelta(hours=1)).isoformat()
    r = client.post(
        "/consents/request",
        headers=doctor["headers"],
        json={
            "patient_id": patient["id"],
            "record_id": record_id,
            "purpose": "treatment",
            "expires_at": request_expiry,
        },
    )
    assert r.status_code == 201, r.text
    consent_id = r.json()["consent"]["id"]
    approve_consent(client, patient["headers"], consent_id)
    assert client.get(f"/records/{record_id}", headers=doctor["headers"]).status_code == 200

    # Force expiry in the database (simulates time passing).
    db = SessionLocal()
    try:
        consent = db.get(ConsentRequest, consent_id)
        consent.expires_at = utcnow() - timedelta(minutes=5)
        db.commit()
    finally:
        db.close()

    r = client.get(f"/records/{record_id}", headers=doctor["headers"])
    assert r.status_code == 403
    assert "CONSENT_EXPIRED" in r.json()["detail"]

    decision = client.post(
        "/policy/evaluate",
        headers=doctor["headers"],
        json={"patient_id": patient["id"], "purpose": "treatment", "action": "view_metadata", "record_id": record_id},
    ).json()
    assert decision["allow"] is False
    assert decision["reason_code"] == "CONSENT_EXPIRED"

    # Request with a past expiry is rejected at creation.
    past = (utcnow() - timedelta(hours=1)).isoformat()
    bad = client.post(
        "/consents/request",
        headers=doctor["headers"],
        json={"patient_id": patient["id"], "category": "general", "purpose": "treatment", "expires_at": past},
    )
    assert bad.status_code == 422


def test_consent_request_validation(client, make_user, upload_pdf):
    patient = make_user("patient")
    other_patient = make_user("patient")
    doctor = make_user("doctor")
    record_id = upload_pdf(patient["headers"]).json()["id"]

    # invalid purpose
    r = client.post(
        "/consents/request",
        headers=doctor["headers"],
        json={"patient_id": patient["id"], "category": "general", "purpose": "marketing"},
    )
    assert r.status_code == 422

    # invalid category
    r = client.post(
        "/consents/request",
        headers=doctor["headers"],
        json={"patient_id": patient["id"], "category": "not_a_category", "purpose": "treatment"},
    )
    assert r.status_code == 422

    # record belonging to another patient
    r = client.post(
        "/consents/request",
        headers=doctor["headers"],
        json={"patient_id": other_patient["id"], "record_id": record_id, "purpose": "treatment"},
    )
    assert r.status_code == 404

    # missing record_id and category
    r = client.post(
        "/consents/request",
        headers=doctor["headers"],
        json={"patient_id": patient["id"], "purpose": "treatment"},
    )
    assert r.status_code == 422

    # no-download consent blocks downloads but allows metadata
    r = _request_consent(client, doctor, patient, record_id, can_download=False)
    assert r.status_code == 201
    consent_id = r.json()["consent"]["id"]
    approve_consent(client, patient["headers"], consent_id)
    assert client.get(f"/records/{record_id}", headers=doctor["headers"]).status_code == 200
    assert client.get(f"/records/{record_id}/download", headers=doctor["headers"]).status_code == 403

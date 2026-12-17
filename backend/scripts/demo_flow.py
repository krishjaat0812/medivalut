"""End-to-end demo against a running server (http://127.0.0.1:8000).

Flow:
1. Login seeded patient and doctor.
2. Doctor requests consent for the patient's synthetic lab record.
3. Patient approves the request.
4. Doctor reads record metadata and downloads the record.
5. Doctor verifies a real Circom/snarkjs threshold proof (private value 42 < 100)
   without seeing the private value.
6. Audit chain is verified.

Run after seeding and starting the server:
    python scripts/demo_flow.py
"""
import json
import sys
from pathlib import Path

import httpx

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

BASE = "http://127.0.0.1:8000"


def login(client: httpx.Client, email: str, password: str) -> dict:
    r = client.post(f"{BASE}/auth/login", json={"email": email, "password": password})
    r.raise_for_status()
    token = r.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def main() -> None:
    with httpx.Client(timeout=120) as client:
        health = client.get(f"{BASE}/health")
        health.raise_for_status()
        print("health:", json.dumps(health.json()))

        patient_h = login(client, "patient@medivault.example.com", "Patient@12345")
        doctor_h = login(client, "doctor@medivault.example.com", "Doctor@12345")
        admin_h = login(client, "admin@medivault.example.com", "Admin@12345")

        records = client.get(f"{BASE}/records", headers=patient_h).json()
        assert records, "No seeded record found. Run scripts/seed.py first."
        record = records[0]
        patient_id = record["patient_id"]
        print(f"patient has {len(records)} record(s); first id={record['id']} category={record['category']}")

        # Consent request -> approve
        req = client.post(
            f"{BASE}/consents/request",
            headers=doctor_h,
            json={
                "patient_id": patient_id,
                "record_id": record["id"],
                "purpose": "treatment",
                "note": "Demo consultation",
            },
        )
        req.raise_for_status()
        consent_id = req.json()["consent"]["id"]
        pending = client.get(f"{BASE}/consents/pending", headers=patient_h).json()
        assert any(c["id"] == consent_id for c in pending)
        approve = client.post(f"{BASE}/consents/{consent_id}/approve", headers=patient_h, json={})
        approve.raise_for_status()
        print(f"consent #{consent_id} approved; expires_at={approve.json()['consent']['expires_at']}")

        # Doctor reads metadata + downloads
        meta = client.get(f"{BASE}/records/{record['id']}", headers=doctor_h)
        meta.raise_for_status()
        download = client.get(f"{BASE}/records/{record['id']}/download", headers=doctor_h)
        download.raise_for_status()
        print(f"doctor metadata ok; download bytes={len(download.content)}")

        # Real ZKP: private value 42, public threshold 100
        from app.services import zkp_service

        proof_path = BACKEND_DIR / "circuits" / "build" / "proofs" / "demo"
        generated = zkp_service.generate_proof(42, 100, out_dir=str(proof_path))
        proof = json.loads(Path(generated["proofFile"]).read_text())
        signals = json.loads(Path(generated["publicFile"]).read_text())

        zkp = client.post(
            f"{BASE}/zkp/verify",
            headers=doctor_h,
            json={
                "patient_id": patient_id,
                "purpose": "treatment",
                "proof_type": "threshold_below",
                "threshold": 100,
                "proof": proof,
                "public_signals": signals,
                "record_id": record["id"],
                "category": record["category"],
            },
        )
        zkp.raise_for_status()
        print("zkp verify:", json.dumps(zkp.json()))

        # Audit chain
        verify = client.get(f"{BASE}/audit/verify", headers=admin_h)
        verify.raise_for_status()
        print("audit verify:", json.dumps(verify.json()))


if __name__ == "__main__":
    main()

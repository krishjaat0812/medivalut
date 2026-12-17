import json
import os
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

import pytest


ZK_ROOT = Path(__file__).resolve().parents[1]
TAMPER_HELPER = ZK_ROOT / "scripts" / "create_tampered_proof.js"


@pytest.fixture(scope="module")
def api_url():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    base_url = f"http://127.0.0.1:{port}"
    process = subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "api:app",
            "--app-dir",
            str(ZK_ROOT / "python"),
            "--host",
            "127.0.0.1",
            "--port",
            str(port),
            "--log-level",
            "warning",
        ],
        cwd=ZK_ROOT,
        env=os.environ.copy(),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        deadline = time.monotonic() + 20
        while time.monotonic() < deadline:
            if process.poll() is not None:
                pytest.fail("FastAPI server exited before becoming ready.")
            try:
                status, body = _request_json(f"{base_url}/api/health")
                if status == 200 and body.get("status") == "ok":
                    break
            except (OSError, urllib.error.URLError, json.JSONDecodeError):
                time.sleep(0.1)
        else:
            pytest.fail("FastAPI server did not become ready.")
        yield base_url
    finally:
        process.terminate()
        try:
            process.wait(timeout=10)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait(timeout=5)


def _request_json(url, payload=None):
    data = None if payload is None else json.dumps(payload).encode("utf-8")
    headers = {} if data is None else {"Content-Type": "application/json"}
    request = urllib.request.Request(url, data=data, headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return response.status, json.loads(response.read())
    except urllib.error.HTTPError as error:
        return error.code, json.loads(error.read())


@pytest.fixture(scope="module")
def valid_generated_proof(api_url):
    status, generated = _request_json(
        f"{api_url}/api/zkp/prove",
        {"recordId": "sms-hba1c-demo", "threshold": 65},
    )
    assert status == 200
    assert generated["publicSignals"] == ["65"]
    assert generated["proofTimeMs"] >= 0
    return generated


def test_genuine_proof_verifies_on_live_server(api_url, valid_generated_proof):
    verification_payload = {
        "proof": valid_generated_proof["proof"],
        "publicSignals": valid_generated_proof["publicSignals"],
    }
    status, result = _request_json(f"{api_url}/api/zkp/verify", verification_payload)

    assert status == 200
    assert result["verified"] is True
    assert result["verifyTimeMs"] >= 0
    print(
        f"Live Groth16 proof: PASS; proofTimeMs={valid_generated_proof['proofTimeMs']}; "
        f"verifyTimeMs={result['verifyTimeMs']}"
    )


def _tampered_fixtures(generated):
    result = subprocess.run(
        ["node", str(TAMPER_HELPER)],
        cwd=ZK_ROOT,
        input=json.dumps(generated),
        capture_output=True,
        check=True,
        text=True,
        timeout=30,
    )
    return json.loads(result.stdout)


def test_tampered_proof_coordinate_is_rejected(api_url, valid_generated_proof):
    tampered = _tampered_fixtures(valid_generated_proof)["tamperedProof"]
    status, result = _request_json(f"{api_url}/api/zkp/verify", tampered)
    assert status == 400
    assert result["verified"] is False


def test_tampered_public_signal_is_rejected(api_url, valid_generated_proof):
    tampered = _tampered_fixtures(valid_generated_proof)["tamperedPublicSignals"]
    status, result = _request_json(f"{api_url}/api/zkp/verify", tampered)
    assert status == 400
    assert result["verified"] is False


def test_ineligible_fixture_cannot_generate_a_proof(api_url):
    status, result = _request_json(
        f"{api_url}/api/zkp/prove",
        {"recordId": "sms-hba1c-ineligible", "threshold": 65},
    )
    assert status == 422
    assert result["error"]["code"] == "INELIGIBLE_PATIENT"
    assert "proof" not in result


def test_verification_and_doctor_records_do_not_leak_private_values(api_url, valid_generated_proof):
    status, records_response = _request_json(
        f"{api_url}/api/patient/91-4821-7390-1104/records"
    )
    assert status == 200
    assert len(records_response["bundles"]) == 4
    records_text = json.dumps(records_response)
    assert "5.8" not in records_text
    assert "valueQuantity" not in records_text
    assert "Synthetic psychiatric consultation" not in records_text
    assert "Synthetic confidential screening score" not in records_text
    assert all(bundle["resourceType"] == "Bundle" for bundle in records_response["bundles"])
    lab_bundle = next(bundle for bundle in records_response["bundles"] if bundle["id"] == "sms-hba1c-demo")
    masked_lab = next(
        entry["resource"]
        for entry in lab_bundle["entry"]
        if entry.get("resource", {}).get("resourceType") == "Observation"
    )
    assert "valueQuantity" not in masked_lab
    assert masked_lab["dataAbsentReason"]["coding"][0]["code"] == "masked"
    hidden = next(bundle for bundle in records_response["bundles"] if bundle["id"] == "aiims-mental-health-demo")
    assert any(
        extension.get("url", "").endswith("/record-visibility")
        and extension.get("valueCode") == "HIDDEN"
        for extension in hidden["extension"]
    )
    assert all(
        entry.get("resource", {}).get("resourceType") not in {"ClinicalImpression", "Observation"}
        for entry in hidden["entry"]
    )

    payload = {
        "proof": valid_generated_proof["proof"],
        "publicSignals": valid_generated_proof["publicSignals"],
    }
    payload_text = json.dumps(payload)
    assert set(payload) == {"proof", "publicSignals"}
    assert "privateValue" not in payload_text
    assert "valueQuantity" not in payload_text
    assert "5.8" not in payload_text
    assert "AIIMS Jodhpur" not in payload_text
    status, result = _request_json(f"{api_url}/api/zkp/verify", payload)
    assert status == 200
    assert result["verified"] is True
    assert "5.8" not in json.dumps(result)
    assert "Synthetic confidential mental-health note" not in json.dumps(result)
    assert set(payload) == {"proof", "publicSignals"}


def test_verify_rejects_extra_raw_value_fields(api_url, valid_generated_proof):
    payload = {
        "proof": valid_generated_proof["proof"],
        "publicSignals": valid_generated_proof["publicSignals"],
        "privateValue": 58,
    }
    status, result = _request_json(f"{api_url}/api/zkp/verify", payload)
    assert status == 400
    assert result["verified"] is False
    assert result["error"]["code"] == "INVALID_REQUEST"


def test_local_frontend_origin_is_allowed_by_cors(api_url):
    request = urllib.request.Request(
        f"{api_url}/api/zkp/verify",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
        },
        method="OPTIONS",
    )
    with urllib.request.urlopen(request, timeout=10) as response:
        assert response.status == 200
        assert response.headers["Access-Control-Allow-Origin"] == "http://localhost:5173"

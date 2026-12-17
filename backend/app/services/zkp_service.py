import json
import shutil
import subprocess
from pathlib import Path
from typing import Any

from app.core.config import get_settings

CIRCUIT_NAME = "threshold_check"
PROOF_TYPE = "threshold_below"


class ZKPError(Exception):
    pass


def build_dir() -> Path:
    return Path(get_settings().ZKP_BUILD_DIR)


def script_dir() -> Path:
    return Path(get_settings().ZKP_SCRIPT_DIR)


def artifacts() -> dict[str, Path]:
    base = build_dir()
    return {
        "wasm": base / f"{CIRCUIT_NAME}.wasm",
        "zkey": base / f"{CIRCUIT_NAME}_final.zkey",
        "verification_key": base / "verification_key.json",
    }


def artifacts_ready() -> bool:
    return all(p.exists() for p in artifacts().values())


def node_available() -> bool:
    return shutil.which("node") is not None


def status() -> dict[str, Any]:
    a = artifacts()
    enabled = get_settings().ZKP_ENABLED
    present = {k: p.exists() for k, p in a.items()}
    ready = all(present.values())
    return {
        "enabled": enabled,
        "circuit": f"{CIRCUIT_NAME}.circom",
        "proof_type": PROOF_TYPE,
        "artifacts_ready": ready,
        "wasm_present": present["wasm"],
        "zkey_present": present["zkey"],
        "verification_key_present": present["verification_key"],
        "node_available": node_available(),
        "note": (
            "Comparator proof over a synthetic value only. It does not prove issuer authenticity. "
            "See README limitations."
        ),
    }


def _run_node_script(script_name: str, payload: dict[str, Any], timeout: int = 90) -> dict[str, Any]:
    script = script_dir() / script_name
    if not script.exists():
        raise ZKPError(f"ZKP script missing: {script_name}")
    if not node_available():
        raise ZKPError("Node.js is not available")
    try:
        proc = subprocess.run(
            ["node", str(script)],
            input=json.dumps(payload),
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise ZKPError("ZKP verification timed out") from exc
    if proc.returncode != 0:
        raise ZKPError("ZKP process failed")
    try:
        return json.loads(proc.stdout.strip() or "{}")
    except json.JSONDecodeError as exc:
        raise ZKPError("Invalid output from ZKP process") from exc


def verify_proof(proof: dict[str, Any], public_signals: list[Any]) -> bool:
    """Run real snarkjs Groth16 verification. Returns False for invalid proofs."""
    if not get_settings().ZKP_ENABLED:
        raise ZKPError("ZKP is disabled by configuration")
    if not artifacts_ready():
        raise ZKPError("Circuit artifacts are missing. Run scripts/setup_zkp.sh")
    result = _run_node_script("verify_proof.js", {"proof": proof, "publicSignals": public_signals})
    if "error" in result:
        raise ZKPError(str(result.get("error")))
    return result.get("valid") is True


def generate_proof(value: int, threshold: int, out_dir: str | None = None) -> dict[str, Any]:
    """Generate a proof locally. The private value is passed via stdin only."""
    if not artifacts_ready():
        raise ZKPError("Circuit artifacts are missing. Run scripts/setup_zkp.sh")
    payload: dict[str, Any] = {"value": int(value), "threshold": int(threshold)}
    if out_dir:
        payload["out_dir"] = out_dir
    return _run_node_script("generate_proof.js", payload, timeout=120)

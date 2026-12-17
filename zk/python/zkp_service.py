"""Python bridge to the shared Node.js/snarkjs ZKP implementation."""

from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path
from typing import Any, Mapping


_ROOT = Path(__file__).resolve().parents[1]
_NODE_SERVICE = _ROOT / "src" / "zkpService.js"
_UINT32_MAX = (2**32) - 1


class ZKPError(ValueError):
    """A safe ZKP validation or execution error."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


def _uint32(value: Any, field: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise ZKPError("INVALID_INPUT", f"{field} must be an integer.")
    if value < 0 or value > _UINT32_MAX:
        raise ZKPError("INVALID_INPUT", f"{field} must be in [0, 4294967295].")
    return value


def _run_service(operation: str, payload: Mapping[str, Any]) -> dict[str, Any]:
    try:
        serialized = json.dumps(payload)
    except (TypeError, ValueError) as error:
        raise ZKPError("INVALID_INPUT", "Request must contain JSON-serializable fields.") from error

    try:
        result = subprocess.run(
            ["node", str(_NODE_SERVICE), operation],
            cwd=_ROOT,
            input=serialized,
            capture_output=True,
            check=False,
            text=True,
            timeout=120,
        )
    except FileNotFoundError as error:
        raise ZKPError("NODE_NOT_FOUND", "Node.js is required to run the ZKP service.") from error
    except subprocess.TimeoutExpired as error:
        raise ZKPError("TIMEOUT", "The ZKP operation timed out.") from error
    except OSError as error:
        raise ZKPError("PROCESS_ERROR", "Could not start the ZKP service.") from error

    if result.returncode != 0:
        for line in reversed(result.stderr.splitlines()):
            try:
                data = json.loads(line)
                error = data["error"]
                raise ZKPError(str(error["code"]), str(error["message"]))
            except (json.JSONDecodeError, KeyError, TypeError):
                continue
        raise ZKPError("PROCESS_ERROR", "The ZKP service failed.")

    try:
        response = json.loads(result.stdout)
    except json.JSONDecodeError as error:
        raise ZKPError("INVALID_RESPONSE", "The ZKP service returned invalid JSON.") from error
    if not isinstance(response, dict):
        raise ZKPError("INVALID_RESPONSE", "The ZKP service returned an invalid response.")
    return response


def generate_proof(inputs: Mapping[str, Any]) -> dict[str, Any]:
    """Generate a proof and return public proof data and measured latency."""
    if not isinstance(inputs, Mapping):
        raise ZKPError("INVALID_INPUT", "inputs must be an object.")
    if "privateValue" not in inputs and "private_value" not in inputs:
        raise ZKPError("INVALID_INPUT", "Missing required field: privateValue.")
    if "threshold" not in inputs:
        raise ZKPError("INVALID_INPUT", "Missing required field: threshold.")
    private_value = inputs.get("privateValue", inputs.get("private_value"))

    payload = {
        "privateValue": _uint32(private_value, "privateValue"),
        "threshold": _uint32(inputs["threshold"], "threshold"),
    }
    return _run_service("generate", payload)


def verify_proof(proof: Any, public_signals: Any) -> dict[str, Any]:
    """Verify proof data using the server-side verification key."""
    if not isinstance(public_signals, list) or len(public_signals) != 1:
        raise ZKPError("INVALID_PUBLIC_SIGNALS", "publicSignals must contain one threshold.")
    threshold = public_signals[0]
    if not isinstance(threshold, str) or re.fullmatch(r"(0|[1-9][0-9]*)", threshold) is None:
        raise ZKPError("INVALID_PUBLIC_SIGNALS", "The public threshold must be a decimal integer string.")
    if int(threshold) > _UINT32_MAX:
        raise ZKPError("INVALID_PUBLIC_SIGNALS", "The public threshold must be in [0, 4294967295].")
    return _run_service("verify", {"proof": proof, "publicSignals": public_signals})

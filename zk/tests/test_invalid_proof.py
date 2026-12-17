from copy import deepcopy

import pytest

from zkp_service import generate_proof, verify_proof


def test_tampered_proof_is_rejected():
    generated = generate_proof({"privateValue": 58, "threshold": 65})
    proof = deepcopy(generated["proof"])
    field_modulus = int(
        "21888242871839275222246405745257275088548364400416034343698204186575808495617"
    )
    proof["pi_a"][0] = str((int(proof["pi_a"][0]) + 1) % field_modulus)

    result = verify_proof(proof, generated["publicSignals"])
    assert result["verified"] is False


def test_wrong_threshold_and_tampered_public_input_are_rejected():
    generated = generate_proof({"privateValue": 58, "threshold": 65})

    wrong_threshold = verify_proof(generated["proof"], ["64"])
    tampered_input = verify_proof(generated["proof"], ["66"])
    assert wrong_threshold["verified"] is False
    assert tampered_input["verified"] is False


def test_malformed_proof_and_public_signals_raise_structured_errors():
    with pytest.raises(ValueError) as bad_proof:
        verify_proof({}, ["65"])
    assert bad_proof.value.code == "INVALID_PROOF"

    with pytest.raises(ValueError) as bad_signals:
        verify_proof({}, ["65", "66"])
    assert bad_signals.value.code == "INVALID_PUBLIC_SIGNALS"

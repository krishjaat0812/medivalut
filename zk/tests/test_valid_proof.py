import pytest

from zkp_service import generate_proof, verify_proof


def test_valid_proof_verifies_without_disclosing_private_value():
    generated = generate_proof(
        {
            "privateValue": 58,
            "threshold": 65,
        }
    )

    assert generated["publicSignals"] == ["65"]
    assert generated["proofTimeMs"] >= 0
    result = verify_proof(generated["proof"], generated["publicSignals"])
    assert result["verified"] is True
    assert result["verifyTimeMs"] >= 0


@pytest.mark.parametrize("private_value", [65, 66])
def test_value_equal_to_or_above_threshold_cannot_generate_proof(private_value):
    with pytest.raises(ValueError) as error:
        generate_proof({"privateValue": private_value, "threshold": 65})
    assert error.value.code == "INELIGIBLE_PATIENT"

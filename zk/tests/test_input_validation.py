import pytest

from zkp_service import ZKPError, generate_proof


@pytest.mark.parametrize(
    "inputs",
    [
        {},
        {"private_value": 5},
        {"threshold": 10},
    ],
)
def test_missing_input_fields_raise_clear_error(inputs):
    with pytest.raises(ZKPError, match="Missing required field"):
        generate_proof(inputs)


@pytest.mark.parametrize(
    "inputs",
    [
        {"private_value": -1, "threshold": 10},
        {"private_value": 2**32, "threshold": 10},
        {"private_value": 1.5, "threshold": 10},
        {"private_value": True, "threshold": 10},
        {"private_value": 1, "threshold": 2**32},
    ],
)
def test_out_of_range_or_non_integer_input_is_rejected(inputs):
    with pytest.raises(ZKPError):
        generate_proof(inputs)

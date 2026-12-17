import json
from copy import deepcopy
from pathlib import Path

import pytest

from api import ZKPError, extractPrivateInputFromFhir


FIXTURES = Path(__file__).resolve().parents[1] / "fixtures"
PATIENT_BUNDLES = json.loads((FIXTURES / "abdm_patient_records.json").read_text(encoding="utf-8"))["bundles"]
INELIGIBLE_BUNDLE = json.loads((FIXTURES / "ineligible_patient.json").read_text(encoding="utf-8"))
LOINC_SYSTEM = "http://loinc.org"


def _resources(bundle, resource_type):
    return [
        entry["resource"]
        for entry in bundle["entry"]
        if entry.get("resource", {}).get("resourceType") == resource_type
    ]


def test_each_hospital_fixture_is_a_fhir_collection_bundle_with_patient_and_organization():
    assert len(PATIENT_BUNDLES) == 4
    for bundle in PATIENT_BUNDLES:
        assert bundle["resourceType"] == "Bundle"
        assert bundle["type"] == "collection"
        full_urls = [entry["fullUrl"] for entry in bundle["entry"]]
        assert len(full_urls) == len(set(full_urls))
        assert all(full_url.startswith("urn:uuid:") for full_url in full_urls)
        assert len(_resources(bundle, "Patient")) == 1
        assert len(_resources(bundle, "Organization")) == 1
        patient = _resources(bundle, "Patient")[0]
        assert patient["identifier"][0]["value"] == "91-4821-7390-1104"

    sms_observation = _resources(PATIENT_BUNDLES[0], "Observation")[0]
    assert any(
        coding["system"] == LOINC_SYSTEM and coding["code"] == "4548-4"
        for coding in sms_observation["code"]["coding"]
    )
    assert sms_observation["valueQuantity"]["value"] == 5.8
    assert _resources(PATIENT_BUNDLES[1], "Immunization")
    assert _resources(PATIENT_BUNDLES[2], "AllergyIntolerance")

    aiims = PATIENT_BUNDLES[3]
    aiims_resources = [entry["resource"] for entry in aiims["entry"] if "resource" in entry]
    assert any(resource["resourceType"] == "ClinicalImpression" for resource in aiims_resources)
    assert any(resource["resourceType"] == "Observation" for resource in aiims_resources)
    hidden_entries = [
        entry
        for entry in aiims["entry"]
        if any(extension.get("valueCode") == "HIDDEN" for extension in entry.get("extension", []))
    ]
    assert len(hidden_entries) == 2


def test_extract_private_input_from_fhir_quantity_and_scale_extension():
    assert extractPrivateInputFromFhir(PATIENT_BUNDLES[0]) == 58
    assert extractPrivateInputFromFhir(INELIGIBLE_BUNDLE) == 65


@pytest.mark.parametrize(
    "bundle",
    [
        {},
        {"resourceType": "Patient"},
        {"resourceType": "Bundle", "entry": []},
    ],
)
def test_fhir_extractor_rejects_missing_or_malformed_lab_observation(bundle):
    with pytest.raises(ZKPError) as error:
        extractPrivateInputFromFhir(bundle)
    assert error.value.code == "INVALID_FIXTURE"


@pytest.mark.parametrize(
    "mutate",
    [
        lambda observation: observation["valueQuantity"].update(value=5.85),
        lambda observation: observation["extension"].clear(),
        lambda observation: observation["valueQuantity"].update(code="mg/dL"),
    ],
)
def test_fhir_extractor_rejects_unscalable_or_wrong_unit_observation(mutate):
    bundle = deepcopy(PATIENT_BUNDLES[0])
    observation = _resources(bundle, "Observation")[0]
    mutate(observation)

    with pytest.raises(ZKPError) as error:
        extractPrivateInputFromFhir(bundle)
    assert error.value.code == "INVALID_FIXTURE"

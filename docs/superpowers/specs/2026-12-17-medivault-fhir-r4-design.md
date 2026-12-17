# MediVault FHIR R4-style fixture and API design

## Intent

Upgrade the existing synthetic four-hospital fixtures and API representation
to interoperable HL7 FHIR R4-style resources while preserving the existing
Circom circuit, Groth16 setup artifacts, `zkpService.js` public API, and
verification privacy boundary.

## Current state

- The circuit proves `privateValue < threshold` over unsigned 32-bit integers.
- `zkpService.js` consumes `{ privateValue, threshold }` and the API's
  verification route consumes `{ proof, publicSignals }`.
- The current fixtures use a custom outer record/resource shape instead of
  FHIR Bundles. The FastAPI route directly reads a custom `resource` field to
  extract the private HbA1c value.
- The records endpoint currently returns record objects, while verification
  is strict about accepting only proof and public-signal fields.
- The fixture/API/tests have preliminary edits from this task; treat these as
  unvalidated work-in-progress until implementation and tests finish.

## Approaches considered

1. **One FHIR R4 `Bundle` per hospital, inside the existing patient response
   wrapper (selected).** Each Bundle keeps its Patient, source Organization,
   and clinical entries together. It provides a clear source and a narrow
   place to redact the hidden AIIMS clinical entry while retaining standard
   Bundle structure.
2. **One combined Bundle for all hospitals.** This makes one top-level FHIR
   response, but mixes organizations and clinical entries and makes the
   existing per-hospital record/privacy boundary less clear.

## Design

- Represent each hospital's patient-side fixture as a FHIR R4 `Bundle` of
  type `collection`. Include standard `Patient` and `Organization` resources,
  with each hospital's appropriate `Observation`, `Immunization`,
  `AllergyIntolerance`/`MedicationStatement`, or mental-health
  `ClinicalImpression`/`Observation` entries. Use normal FHIR resource
  fields, references, identifiers, and `code.coding`; identify the synthetic
  HbA1c observation with the LOINC system and code `4548-4`.
- Keep private scale/encoding metadata in a FHIR `Extension`, not custom
  top-level properties on standard resources. Keep `valueQuantity.value` as
  the synthetic decimal (5.8%), and convert to circuit tenths (`58`) using
  the extension's integer scale.
- Add `extractPrivateInputFromFhir(fhirBundle)` to locate the HbA1c
  Observation by its LOINC coding, read `valueQuantity.value`, apply the
  documented scale, validate that the result is an exact unsigned 32-bit
  integer, and return the circuit witness. `/api/zkp/prove` passes that value
  to the unchanged `generateProof({ privateValue, threshold })`.
- Keep `POST /api/zkp/verify` restricted to `proof` and `publicSignals`.
  Neither the full Bundle nor FHIR `valueQuantity` or hidden clinical data
  crosses the verification boundary. The threshold is already present in the
  sole public signal. Verification continues through actual Groth16 checks.
- Return the four hospital Bundles from the patient-record route. For
  doctor-facing output, redact the lab numeric value and remove the entire
  hidden AIIMS clinical resource. Mark visibility with a standard FHIR
  `Extension`; do not introduce a non-standard `visibility` property into
  FHIR resources. Preserve a valid Bundle response shape after redaction.
- Convert the ineligible lab fixture to the same Bundle/resource conventions.
  Add focused unit and API tests for FHIR extraction, resource shape,
  hidden/lab redaction, exact verify payload schema, and existing proof
  generation/verification cases.
- Update the integration contract and pitch/trust docs to explain FHIR R4
  interoperability plus claim-level Groth16 privacy and synthetic-data
  limitations.

## Goals and non-goals

Goals: standards-shaped synthetic resources, a testable FHIR-to-circuit
extractor, unchanged ZKP proving/verifying behavior, and no FHIR/raw-value leak
to verification.

Non-goals: changing the circuit, public signal order, zkey, verification key,
or real ABDM connectivity. This remains a synthetic demo; R4-shaped JSON does
not make the resources ABDM-certified or issuer-authenticated.

## Constraints and anti-goals

- Do not recompile the circuit or rerun trusted setup; the current circuit and
  build artifacts are not in scope for change.
- Do not change `generateProof`/`verifyProof` input semantics or allow extra
  fields into the verify request.
- Do not expose hidden AIIMS clinical content or raw lab quantity to a doctor
  through the records or verify responses.
- Use standard FHIR extension elements for demo-specific visibility/scale
  metadata; avoid claiming an extension is an official ABDM profile.

## Builder decisions

Use the existing FastAPI/Python/Node stack. Retain a wrapper containing
`abhaId` and a list of individual hospital Bundles to avoid an unnecessary
breaking wrapper change; each item in that list is a valid Bundle. The builder
may select the appropriate standard FHIR resources per hospital and stable
extension URLs, and should document those choices. Tests must exercise real
Groth16 generation and verification using existing artifacts.

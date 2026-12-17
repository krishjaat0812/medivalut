# MediVault FHIR R4 + ZK API integration contract

Run commands from the `zk/` directory. First install dependencies:

```sh
npm install
python -m pip install -r requirements.txt
python -m uvicorn api:app --app-dir python --host 127.0.0.1 --port 8000
```

The API uses existing build artifacts; it does not run circuit compilation or
trusted setup at server startup. Local frontend CORS defaults are
`localhost`/`127.0.0.1` on ports 3000 and 5173. Configure other origins with
`MEDIVAULT_CORS_ORIGINS=http://localhost:5173,https://your-demo.example`.

All fixture data and the ABHA-like ID are synthetic. This local demo has no
authentication or consent authorization; do not deploy it publicly or use it
with real patient records.

Each hospital source is represented by its own HL7 FHIR R4 `Bundle` of
`type: "collection"`, returned inside the patient response's `bundles` array.
Resources use standard FHIR resource types, references, and
`CodeableConcept.coding`; the synthetic HbA1c code uses LOINC `4548-4`.
Visibility and integer scaling are demo-specific FHIR `Extension` URLs, not
claims of an official ABDM profile.

## `GET /api/health`

```sh
curl.exe http://127.0.0.1:8000/api/health
```

```json
{"status":"ok","zkpReady":true}
```

`zkpReady` reports whether the WASM, proving key, and verification key are
present.

## `GET /api/patient/{abhaId}/records`

```sh
curl.exe http://127.0.0.1:8000/api/patient/91-4821-7390-1104/records
```

Response shape:

```json
{
  "abhaId": "91-4821-7390-1104",
  "bundles": [
    {
      "resourceType": "Bundle",
      "id": "sms-hba1c-demo",
      "type": "collection",
      "entry": [
        {"resource": {"resourceType": "Patient", "identifier": [{"system": "https://healthid.ndhm.gov.in", "value": "91-4821-7390-1104"}]}},
        {"resource": {"resourceType": "Organization", "name": "SMS Hospital, Jaipur"}},
        {"resource": {"resourceType": "Observation", "code": {"coding": [{"system": "http://loinc.org", "code": "4548-4"}]}, "dataAbsentReason": {"coding": [{"code": "masked"}]}}}
      ]
    }
  ]
}
```

The abbreviated entries above illustrate FHIR shape; actual responses include
the full Patient/Organization/source resources. The four collection Bundles
represent SMS Hospital (Observation), Fortis Escorts (Immunization), Apollo
Clinic (AllergyIntolerance), and AIIMS Jodhpur (sensitive
ClinicalImpression/Observation). The numeric lab `valueQuantity` and the
patient-side ZKP scale extension are removed from the doctor-facing records
response; the lab Observation indicates `dataAbsentReason: masked`. The AIIMS
clinical entries are removed entirely; the AIIMS Bundle retains Patient and
Organization entries plus a Bundle visibility Extension with `valueCode:
"HIDDEN"`. Unknown patient IDs return HTTP 404.

## `POST /api/zkp/prove`

The patient/prover-side helper `extractPrivateInputFromFhir(fhirBundle)` finds
the HbA1c Observation by its LOINC coding, reads its FHIR
`valueQuantity.value`, and applies the synthetic integer-scale Extension
(`valueInteger: 10`). For this demo, `5.8 %` becomes the private circuit input
58. The route looks up this FHIR Bundle by `recordId` on the server. The client
sends only the record ID and public threshold; do not send or log raw health
values. Threshold uses the same integer-tenths encoding (65 represents
6.5%).

```sh
curl.exe -X POST http://127.0.0.1:8000/api/zkp/prove `
  -H "Content-Type: application/json" `
  -d "{\"recordId\":\"sms-hba1c-demo\",\"threshold\":65}"
```

Success (HTTP 200):

```json
{
  "proof": {"pi_a": ["0", "0", "1"], "pi_b": [["0", "0"], ["0", "0"], ["1", "0"]], "pi_c": ["0", "0", "1"], "protocol": "groth16", "curve": "bn128"},
  "publicSignals": ["65"],
  "proofTimeMs": 12.34,
  "recordId": "sms-hba1c-demo",
  "claimType": "value_below_threshold"
}
```

Proof coordinates and timing above are illustrative, not a proof accepted by
the verifier. Real responses contain the snarkjs proof. `privateValue` is never
returned. `publicSignals` has exactly one value: the decimal threshold string.

Ineligible inputs return HTTP 422 with a structured error; for example, the
fixture record `sms-hba1c-ineligible` has encoded value 65 and cannot prove
`65 < 65`. Unknown records return HTTP 404.

## `POST /api/zkp/verify`

The verification endpoint accepts **only** `proof` and `publicSignals`. It
does not accept a Bundle, FHIR `Observation`, raw value, or extra metadata. The
threshold is the sole public signal. It loads the server-side verification key
and calls `snarkjs.groth16.verify`. Never trust a browser-supplied verified
flag.

```sh
$generated = curl.exe --silent --show-error -X POST http://127.0.0.1:8000/api/zkp/prove `
  -H "Content-Type: application/json" `
  -d '{"recordId":"sms-hba1c-demo","threshold":65}' | ConvertFrom-Json
$verifyBody = @{ proof = $generated.proof; publicSignals = $generated.publicSignals } |
  ConvertTo-Json -Depth 10 -Compress
curl.exe --silent --show-error -X POST http://127.0.0.1:8000/api/zkp/verify `
  -H "Content-Type: application/json" `
  -d $verifyBody
```

Valid proof response (HTTP 200):

```json
{"verified":true,"verifyTimeMs":2.34}
```

Tampered proof or public signal response (HTTP 400):

```json
{
  "verified": false,
  "error": {
    "code": "PROOF_NOT_VERIFIED",
    "message": "Groth16 verification rejected the proof or public signals."
  },
  "verifyTimeMs": 1.23
}
```

Malformed payloads also return HTTP 400 and `verified: false`; setup/process
unavailability returns HTTP 503. The verification payload and response contain no FHIR Bundle, lab value, ABHA
ID, hospital record, or AIIMS content.

## Python integration

```python
from zkp_service import generate_proof, verify_proof

generated = generate_proof({"privateValue": 58, "threshold": 65})
result = verify_proof(generated["proof"], generated["publicSignals"])
```

`ZKPError` exposes a stable `code` and sanitized message. The FastAPI routes
perform the fixture lookup and translate those errors into HTTP status codes.
The server must continue to apply consent/authorization checks when integrated
into a real backend.

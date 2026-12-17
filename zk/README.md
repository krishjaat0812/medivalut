# MediVault ZK threshold proof

This package proves, using Circom and Groth16, that a private unsigned 32-bit
integer `privateValue` is strictly below a public unsigned 32-bit `threshold`.
The circuit in `circuits/threshold_check.circom` range-constrains both values
and enforces the comparison. The only public signal is `threshold`, in slot 0
of `publicSignals`. The proof does not disclose `privateValue`.

The demo fixture uses one HL7 FHIR R4-style `Bundle` per hospital, with
standard Patient, Organization, Observation, Immunization,
AllergyIntolerance, and ClinicalImpression resources. The HbA1c
`Observation.valueQuantity` is `5.8 %`; the prover-side
`extractPrivateInputFromFhir(fhirBundle)` reads this quantity and applies a
FHIR Extension integer scale of 10. The circuit witness is therefore 58 and
public threshold 65 represents `6.5 %`. The prove request and verify request
never contain the raw lab value. The patient-record route masks the numeric
lab result and removes all clinical entries from the `HIDDEN` AIIMS Bundle.

## Install and run

Requirements: Node.js 18+, npm, Python 3.10+, and pip.

From `zk/`:

```sh
npm install
python -m pip install -r requirements.txt
python -m uvicorn api:app --app-dir python --host 127.0.0.1 --port 8000
```

In another terminal:

```sh
python -m pytest tests -v -s
```

The server allows local frontend origins on ports 3000 and 5173. Override with
`MEDIVAULT_CORS_ORIGINS`, a comma-separated list. CORS is not authentication.

### Setup artifacts

The prover requires `build/threshold_check_js/threshold_check.wasm` and
`build/threshold_check_final.zkey`; the verifier requires
`build/verification_key.json`. Local `build/` artifacts and Powers of Tau files
are git-ignored. If they are absent, regenerate them from this directory:

```sh
npm run compile
npm run setup
```

Do not rerun setup merely to start the API or execute the tests. The setup
script creates local development artifacts; production must use a reviewed
independent multi-party ceremony or a transparent proof system. The compiled
circuit, zkey, and verification key must correspond to one another.

## API contract

See [INTEGRATION_CONTRACT.md](INTEGRATION_CONTRACT.md) for request/response
schemas, status codes, and curl examples. The FastAPI app is
`python/api.py`; it calls the Python bridge, which invokes the shared
Node/snarkjs API in `src/zkpService.js`. Proof generation and verification are
real `snarkjs.groth16.fullProve` and `snarkjs.groth16.verify` calls.

The Node module can also be called directly:

```js
const { generateProof, verifyProof } = require("./src/zkpService");

const generated = await generateProof({ privateValue: 58, threshold: 65 });
const verified = await verifyProof(generated.proof, generated.publicSignals);
```

`generateProof` returns `{ proof, publicSignals, proofTimeMs }`;
`verifyProof` returns `{ verified, verifyTimeMs }`. Invalid inputs, malformed
proofs, missing artifacts, and unsatisfied constraints raise `ZKPError` with a
safe `code` and message. A well-formed proof that fails verification returns
`verified: false`.

## Synthetic fixture and limitations

`fixtures/abdm_patient_records.json` contains four synthetic FHIR R4-style
hospital Bundles for ABHA-like demo ID `91-4821-7390-1104`. It is not a real ABHA identifier or
an ABDM connection. `fixtures/ineligible_patient.json` contains a witness equal
to the public threshold, which the circuit rejects.

This proof demonstrates a mathematical relation over fixture data. It does not
prove that a hospital/lab issued or signed the measurement, that the value is
clinically valid, or that a user consented. The local demo has no authentication
or production authorization controls. Keep it on a trusted local network and
do not use real patient information.

For the judge story, see [TRUST_AND_PITCH.md](TRUST_AND_PITCH.md).

# MediVault ZKP API, fixtures, and demo design

## Intent

Deliver Member 3's hackathon module: use the existing Circom/Groth16 circuit to
prove a synthetic hospital lab value is below a public threshold, verify proofs
on the server, demonstrate the claim with four synthetic hospital sources, and
give teammates an exact API contract and honest pitch limitations.

## Current state and constraints

- `zk/circuits/threshold_check.circom` already defines private `privateValue`,
  public `threshold`, 32-bit range constraints, and `privateValue < threshold`.
  The only public signal, and therefore public signal order, is `[threshold]`.
- The existing WASM, final zkey, and verification key are present under
  `zk/build/`. They match the compiled circuit. Do not rerun setup or overwrite
  those artifacts; there is no circuit bug in scope.
- Identical `threshold_check.r1cs` and `.sym` files also exist in
  `zk/circuits/`; existing compile/prove paths target `zk/build/`.
- The repository has no application backend or frontend. The ZKP package has
  Node/snarkjs and a Python wrapper that launches Node.
- Test/setup artifacts are local and git-ignored. Trust claims must remain
  limited to synthetic inputs and the existing development-only setup.

## Approaches considered

1. **FastAPI app using the Python wrapper (selected by the user).** Fits the
   expected backend language and provides Python-callable integration. The
   wrapper will delegate proof operations to the existing Node/snarkjs stack.
2. **Node built-in HTTP server.** Reuses snarkjs directly with fewer runtime
   dependencies, but does not fit the requested Python backend integration.

## Design

- Add a JavaScript `zkpService` module with `generateProof(inputs)` and
  `verifyProof(proof, publicSignals)`. It loads only the existing artifacts in
  `zk/build/`, measures proving/verification time, validates expected shapes,
  distinguishes unsatisfied witnesses from malformed requests/proofs, and
  returns structured failures without echoing private inputs.
- Update the Python bridge to invoke that module and expose the same safe
  operations to FastAPI. Keep Node as the single source of cryptographic
  behavior; do not implement verification in Python.
- Add a FastAPI app with `GET /api/health`,
  `GET /api/patient/{abhaId}/records`, `POST /api/zkp/prove`, and
  `POST /api/zkp/verify`. The prove endpoint takes a fixture record ID and
  public threshold, looks up the private lab value server-side, and never logs
  request bodies. The verify schema accepts only `proof` and `publicSignals`;
  malformed or cryptographically false proofs return HTTP 400 with
  `verified: false`, while a valid proof returns HTTP 200 with
  `verified: true`. Enable local-development CORS for the frontend.
- Add a four-source synthetic FHIR-style fixture (SMS Hospital, Fortis Escorts,
  Apollo Clinic, and AIIMS Jodhpur) plus an ineligible lab fixture. The API's
  patient-record response represents all four sources but redacts the contents
  of the `visibility: HIDDEN` AIIMS mental-health record, so a doctor-facing
  response cannot reveal it. Threshold/lab demo values use an explicit
  integer-tenths encoding to match the circuit.
- Add a tamper helper and live-server pytest coverage for valid proofs,
  tampered proof coordinates, changed public signals, ineligible input, and
  zero sensitive-value leakage through verification requests/responses.
- Remove only the confirmed duplicate circuit output files; keep canonical
  generated artifacts in `zk/build/`. Ignore local `.ptau` files and document
  how to regenerate demo artifacts, without running setup.
- Add the exact frontend/backend contract and a seven-slide outline, two-minute
  judge demo, and explicit issuer-provenance/setup limitations.

## Goals and non-goals

Goals: genuine server-side Groth16 verification; no disclosure of witness or
hidden record through proof/verification interfaces; deterministic fixture
lookup; runnable local endpoint and end-to-end tests; teammate-ready docs.

Non-goals: changing the circuit or setup; production authentication, consent,
ABDM/ABHA connectivity, issuer signatures, clinical interpretation, or
production security. The fixture's ABHA identifier and all records are
synthetic.

## Security and honest limitations

The proof establishes only that some 32-bit private integer is below the public
32-bit threshold. The development fixture maps a synthetic lab field to that
integer; the circuit does not bind it to a hospital signature or a committed
record. Production needs issuer-authenticated data (for example, registered
laboratory signatures verified inside the circuit) and an independently
reviewed multi-party Groth16 setup or a suitable transparent proof system such
as PLONK/Halo2. CORS is not authorization. The local demo must be labelled
synthetic and not clinically validated.

## Builder decisions

Use the existing project style and installed dependencies where possible. Add
only the web dependencies required for FastAPI and its ASGI server. Keep
verification errors sanitized; preserve actual false results for well-formed
cryptographically invalid proofs. Do not use the setup script as a test step.

## Concrete demo/API defaults

- Use the synthetic ABHA ID `91-4821-7390-1104`, an eligible SMS record ID
  `sms-hba1c-demo`, and an ineligible record ID `sms-hba1c-ineligible`.
- Store the synthetic HbA1c quantity as `5.8 %`; its circuit encoding is
  integer tenths (`58`). The public `threshold` is also an integer in tenths
  (`65` represents `6.5 %`). Do not accept floating-point values at the ZKP
  boundary.
- Return all four source entries from the patient-record route. For the hidden
  AIIMS record, include only hospital/record metadata, `visibility: "HIDDEN"`,
  and a redacted marker; omit its clinical resource content.
- A successful prove response is HTTP 200 with `proof`, `publicSignals`,
  `proofTimeMs`, and `claimType`; it never includes a private value. Map an
  ineligible witness to HTTP 422 with a sanitized structured error. Unknown
  record IDs return HTTP 404.
- A successful verify response is HTTP 200 with `verified: true` and
  `verifyTimeMs`. A malformed proof or a well-formed proof that fails
  cryptographic verification returns HTTP 400 with `verified: false` and a
  sanitized `error` object.
- Default CORS to common local Vite/React origins on ports 3000 and 5173
  (`localhost` and `127.0.0.1`), with comma-separated environment override.
  CORS is not an authorization mechanism.

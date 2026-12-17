# MediVault ZK: judge pitch and trust limits

## Seven-slide outline

1. **The privacy problem** — Health records are fragmented across hospitals;
   sharing a full file exposes more than a clinician needs.
2. **Patient-controlled locker** — Four hospital records use HL7 FHIR R4
   collection Bundles with standard Patient, Organization, Observation,
   Immunization, and ClinicalImpression resources; sensitive content stays
   hidden.
3. **Claim-level ZK innovation** — A patient can prove `privateValue < threshold`
   without disclosing the lab value or the rest of the record.
4. **How the proof works** — A FHIR Observation carries a coded HbA1c
   `valueQuantity` in the patient-side Bundle. The prover extracts and encodes
   that value locally; Circom range-checks 32-bit integers and constrains
   `LessThan(32)`; Groth16 proves the relation. Verification receives only the
   proof and public signal, never the Bundle or quantity.
5. **Live proof, then tamper** — Prove synthetic `58 < 65`, verify successfully,
   mutate a proof coordinate or public threshold, and show rejection.
6. **Interoperability and control** — Show one R4-style Bundle each for SMS
   Hospital lab, Fortis Escorts preventive record, Apollo Clinic allergy
   summary, and AIIMS Jodhpur with its hidden clinical entries redacted.
7. **Trust boundary and roadmap** — Be explicit about synthetic provenance,
   development setup, issuer authentication, patient consent, and what must
   change before real deployment.

## Two-minute judge demo script

**0:00–0:20 — Problem and idea.** “A doctor may need one fact, not a patient’s
entire health history. MediVault models a patient-controlled locker spanning
four hospital sources and adds a claim-level proof layer.”

**0:20–0:45 — Fixture.** “Each hospital contributes an HL7 FHIR R4-style
collection Bundle with standard Patient and Organization resources and its
clinical resource types. This is a synthetic patient and data, not a real ABDM
connection. AIIMS mental-health entries are marked with our visibility
Extension and omitted from the doctor-facing Bundle. The SMS HbA1c quantity is
masked in that view.”

**0:45–1:15 — Genuine proof.** “On the patient/prover side, the FHIR LOINC-coded
Observation's `valueQuantity` is parsed and converted using its integer-scale
Extension. The synthetic HbA1c is 5.8%, encoded as circuit integer 58; public
threshold 65 means 6.5%. The server creates a Groth16 proof; verification
receives only the proof and public signal. No Bundle or lab quantity crosses
that boundary.”

**1:15–1:35 — Verification and tampering.** “The server calls
`snarkjs.groth16.verify`; the genuine proof passes. Now we change one proof
coordinate [or the public threshold]. Verification rejects it. A browser
cannot assert its own `verified: true`.”

**1:35–2:00 — Honest trust boundary.** “Today this proves a mathematical
comparison over a synthetic fixture. It does not prove a real laboratory
issued the result, clinical validity, consent, or real ABDM provenance. Before
production, we need issuer signatures verified in-circuit and an independently
reviewed multi-party setup or a transparent proof system.”

## Trust and security limitations

1. **Data provenance and issuer trust:** The circuit proves only that a private
   32-bit integer is less than the public 32-bit threshold. The synthetic
   fixture lookup is trusted application code, not an issuer-authenticated
   statement. Production must bind the measurement to an ABDM-registered
   issuer using suitable signed data (for example, EdDSA signatures and
   Poseidon commitments/hashes) whose verification is constrained inside the
   circuit. A hash alone is not a digital signature.
2. **Groth16 trusted setup:** This demo uses locally generated, single-operator
   development setup artifacts. They are not an independent MPC ceremony and
   are not production parameters. Production requires an independently
   verifiable multi-party ceremony or a suitable transparent proof system such
   as PLONK/Halo2, with a reviewed circuit and verifier.
3. **Synthetic and clinical scope:** The ABHA-like identifier and all records
   are fake FHIR R4-style fixtures. Standard resource shapes and a LOINC code
   demonstrate interoperability conventions; they do not establish ABDM
   conformance, live ABDM integration, real hospital signatures, clinical
   validation, or that a fixture reflects a patient's true measurement.
4. **Application security:** The local FastAPI demo has no authentication,
   consent enforcement, rate limiting, or production secret management. CORS
   does not authorize requests. Do not expose it publicly or submit real health
   data.
5. **Witness host privacy:** A ZK proof hides the witness from the verifier; it
   does not hide it from the machine generating the proof, its memory, crash
   reports, or improperly configured logs. Protect the proof-generation
   service and avoid request-body logging.

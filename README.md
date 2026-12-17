# medivalut

<<<<<<< HEAD
MediVault ZK is a synthetic patient-controlled health locker demo combining
FHIR R4-style hospital records with claim-level Groth16 zero-knowledge proofs.

See [`zk/README.md`](zk/README.md) for setup, API, tests, and trust limitations.
=======
MediVault — hackathon project for EN2-58: Patient-Controlled Interoperable ABDM Health Locker with Zero-Knowledge Proofs.

The backend is in [`backend/`](backend/README.md). It is a FastAPI service with:

- 4-hospital FHIR R4-like interoperability
- patient consent per record and per doctor (`HIDDEN`, `ZKP_ONLY`, `FULL_RECORD`)
- real Groth16 zero-knowledge proofs (Circom + snarkjs)
- tamper-aware audit log

See [backend/README.md](backend/README.md) for setup, API endpoints, seeded demo data and test commands.
>>>>>>> 2fe7a9c3579b833ace229f95fae0b8d36f39fb58

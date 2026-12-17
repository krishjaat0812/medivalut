# medivalut

MediVault — hackathon project for EN2-58: Patient-Controlled Interoperable ABDM Health Locker with Zero-Knowledge Proofs.

The backend is in [`backend/`](backend/README.md). It is a FastAPI service with:

- 4-hospital FHIR R4-like interoperability
- patient consent per record and per doctor (`HIDDEN`, `ZKP_ONLY`, `FULL_RECORD`)
- real Groth16 zero-knowledge proofs (Circom + snarkjs)
- tamper-aware audit log

See [backend/README.md](backend/README.md) for setup, API endpoints, seeded demo data and test commands.

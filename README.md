# MediVault

MediVault is a hackathon project for EN2-58: Patient-Controlled Interoperable ABDM Health Locker with Zero-Knowledge Proofs. It combines FHIR R4-style hospital records with claim-level Groth16 zero-knowledge proofs.

## Project layout

- [`frontend/`](frontend/README.md) — Next.js 14 patient and doctor web app with a privacy-first health locker UI. See [frontend/README.md](frontend/README.md) for setup.
- [`backend/`](backend/README.md) — FastAPI service with:
  - 4-hospital FHIR R4-like interoperability
  - patient consent per record and per doctor (`HIDDEN`, `ZKP_ONLY`, `FULL_RECORD`)
  - real Groth16 zero-knowledge proofs (Circom + snarkjs)
  - tamper-aware audit log

  See [backend/README.md](backend/README.md) for setup, API endpoints, seeded demo data and test commands.
- [`zk/`](zk/README.md) — ZK circuit, proof scripts and fixtures. MediVault ZK is a synthetic patient-controlled health locker demo with claim-level Groth16 zero-knowledge proofs. See [`zk/README.md`](zk/README.md) for setup, API, tests, and trust limitations.

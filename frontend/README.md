# MediVault ZK — Frontend

Privacy-first, patient-controlled health locker. Patients store encrypted records, approve access claim by claim, and prove health facts with zero-knowledge proofs. Doctors request a specific claim and verify proofs without seeing private values.

Built with Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Framer Motion and Lucide icons.

## Required backend note

This frontend was created in a workspace that contained no backend code and no `API_CONTRACT.md`. Every request goes to the FastAPI backend through one client (`src/lib/api.ts`). Where the contract was not available, the client assumes field names and normalizes several common response shapes. See `docs/API_INTEGRATION.md` for the exact request and response shapes assumed. Align these with the backend developer's `API_CONTRACT.md` before the demo.

## Setup

1. Install Node.js 18 or newer.
2. Create the env file:

   ```bash
   cp .env.example .env.local
   ```

   Default content:

   ```env
   NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000
   ```

   No secret keys live in the frontend. Only the public backend URL is configurable.

3. Install dependencies:

   ```bash
   npm install
   ```

4. Start the FastAPI backend on `http://127.0.0.1:8000`.

5. Start the frontend:

   ```bash
   npm run dev
   ```

   Open `http://127.0.0.1:3000`.

### Production build

```bash
npm run build
npm start
```

### Type check

```bash
npm run typecheck
```

## What is included

| Area | Route | Notes |
| --- | --- | --- |
| Landing page | `/` | Animated hero vault, problem, 4-step flow, live ZK demo, privacy features, final CTA |
| Sign in | `/login` | Real `POST /auth/login`, role-based redirect |
| Register | `/register` | Patient or doctor role, real `POST /auth/register` |
| Patient overview | `/patient` | Vault status, record/consent/request counts, recent audit activity |
| Health records | `/patient/records` | List, upload with progress state, details, delete |
| Access requests | `/patient/requests` | Shows requesting doctor, exact claim, purpose, expiry; approve or deny |
| My consents | `/patient/consents` | Filter active/pending/ended, revoke active access |
| ZK proofs | `/patient/proofs` | Live proof verification through `POST /zkp/verify` |
| Activity & audit | `/patient/audit` | Audit log plus `GET /audit/verify` integrity check |
| Settings | `/patient/settings` | Load and update patient profile |
| Doctor overview | `/doctor` | Request counts and recent requests |
| Patient requests | `/doctor/requests` | Request a specific claim with purpose and expiry, plus policy check |
| Verified proofs | `/doctor/proofs` | Live proof verification |
| Access history | `/doctor/history` | Filterable list of requests and statuses |
| Profile | `/doctor/profile` | Account details from `GET /auth/me` |

## Behaviour rules

- **No fake data.** Every list, count and status comes from the backend. If a call fails, the page shows an error with a retry button. If a list is empty, the page shows an empty state.
- **No fake proofs.** The ZK screen only shows "Proof Verified" when the backend response has `verified: true`. A failed proof shows a clear failure state. A backend error shows "Verification unavailable".
- **Auth.** JWT is stored in `localStorage` and sent as `Authorization: Bearer <token>`. A `401` clears the session and redirects to `/login`. Role guards protect `/patient/*` and `/doctor/*`.
- **Consent clarity.** Before approving, the patient sees the doctor, exact claim, purpose, expiry and record only.
- **Motion.** Animations use Framer Motion and respect `prefers-reduced-motion`. The hero visual uses CSS 3D transforms only, so no Three.js bundle cost.

## Folder structure

```
src/
  app/
    page.tsx                 Landing page
    login/                   Sign in
    register/                Register
    patient/                 Patient dashboard pages
    doctor/                  Doctor dashboard pages
  components/
    landing/                 Navbar, Hero, Sections, ZkDemo, Footer
    vault/VaultVisual.tsx    Animated CSS-3D hero vault
    ui/                      Button, Input, Modal, Toast, Primitives, Logo, ThemeToggle
    dashboard/               DashboardShell, Widgets
    auth/AuthShell.tsx
  lib/
    api.ts                   Central API client, token store, normalizers
    auth.tsx                 Auth context
    useApi.ts                Loading/error/data hook
    types.ts                 TypeScript interfaces
    utils.ts                 Formatting helpers
docs/API_INTEGRATION.md      Endpoint list and assumed schemas
```

## Endpoints consumed

- Auth: `POST /auth/register`, `POST /auth/login`, `GET /auth/me`
- Patient: `GET /patients/me`, `PUT /patients/me`
- Records: `POST /records/upload`, `GET /records`, `GET /records/{record_id}`, `DELETE /records/{record_id}`
- Consents: `POST /consents/request`, `GET /consents/pending`, `GET /consents/history`, `POST /consents/{id}/approve`, `POST /consents/{id}/deny`, `POST /consents/{id}/revoke`
- ZKP: `POST /zkp/verify`
- Audit: `GET /audit/logs`, `GET /audit/verify`
- Policy: `POST /policy/evaluate`

## Known integration blockers

1. No `API_CONTRACT.md` was present in the workspace. Field names in `src/lib/api.ts` and `docs/API_INTEGRATION.md` are assumptions and must be matched to the real contract.
2. No backend was running during development. API integration is built but not verified against a live FastAPI server.
3. The doctor request form needs a patient account ID because the given endpoint list has no "list patients" endpoint.
4. Login sends JSON `{ email, password }`. If the backend uses OAuth2 form data (`username`, `password`), update `authApi.login`.
5. `GET /consents/pending` is used for both patient incoming requests and doctor outgoing requests. If the backend splits these by role or query parameter, adjust `consentsApi.pending`.
6. `POST /zkp/verify` assumes the body `{ claim, threshold, private_value, operator }` and a response with a boolean `verified`.

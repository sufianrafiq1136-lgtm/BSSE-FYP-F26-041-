# Requirements

This document tracks verified technical constraints, confirmed authentication/RBAC requirements, and pending business requirements for **SmartFarms**.

## Status Legend

- **Completed**: Implemented and independently verified.
- **Planned**: Agreed engineering task, not yet implemented.
- **Pending Confirmation**: Specification not yet provided or approved by the project owner. Do not invent or assume details.
- **Hardware Integration Pending**: Deferred to physical controller / edge hardware integration phase.

---

## 1. Verified Technical & Project Requirements

| ID | Requirement | Status |
| --- | --- | --- |
| TR-01 | Active application lives inside `SmartFarms/` on branch `main`; preserve Git history and do not modify/delete legacy folders (`Web ssms/`). | Completed |
| TR-02 | Backend uses NestJS, TypeScript (CommonJS), TypeORM, PostgreSQL (`SmartFarms_db`), and Jest on Windows. | Completed |
| TR-03 | Backend runs on port `3001` (via `PORT`), enables CORS (`credentials: true`) for `http://localhost:3000`, uses `/api/v1` for API endpoints, and preserves `GET /health` at root with real PostgreSQL connectivity verification. | Completed |
| TR-04 | TypeORM keeps `synchronize: false` and `dropSchema: false`; all schema changes use reviewed TypeORM migrations. | Completed |
| TR-05 | Frontend uses Next.js, TypeScript, and Tailwind CSS inside `SmartFarms/frontend`; never store auth tokens in browser `localStorage`. | Completed |
| TR-06 | Environment secrets (`.env`, `.env.local`, database passwords, JWT secrets, device keys) must never be committed or exposed in documentation/logs/responses. | Completed |
| TR-07 | All source code, comments, documentation, and user-facing interface text must be in English. | Completed |
| TR-08 | Centralized Markdown documentation system maintained in `SmartFarms/` and synchronized with code changes. | Completed |
| TR-09 | UI implementation must follow approved Figma V5 specifications without inventing screens or layouts. | Cached V5 catalog and tokens documented in FIGMA.md |

---

## 2. Functional & Security Requirements

### 2.1 Approved Authentication, RBAC & Access Constraints

| ID | Requirement | Status |
| --- | --- | --- |
| FR-AUTH-01 | System supports four roles: `Super Admin`, `Farm Owner`, `Farm Manager`, and `Farm Worker`, enforced on the backend. | Completed (Backend) |
| FR-AUTH-02 | `Super Admin` manages platform accounts/farms and account status without unrestricted access to private farm operational or financial data. | Completed (Guards & isolation verified; farm registration and owner administration implemented) |
| FR-AUTH-03 | `Farm Owner` and `Farm Manager` access SmartFarms via smartphone (`HttpOnly` cookies + CSRF) and verified on-site controller (Bearer + cryptographic device credentials). | Completed (Backend) |
| FR-AUTH-04 | `Farm Worker` authenticates with username + password through a verified on-site controller only and is rejected on smartphone sessions. | Completed (Backend) |
| FR-AUTH-05 | `Farm Worker` can perform explicitly authorized actions (`lighting:control`) and cannot modify environmental thresholds or critical settings. | Completed (Backend RBAC guards verified; physical actuation is Hardware Integration Pending) |
| FR-AUTH-06 | `Farm Owner` manages owned farms, assigns managers/workers, registers/rotates/revokes controller devices, accesses financial reports, and manages authorized environmental settings. | Completed (Device, shed, team and batch financial management implemented. Environmental settings pending) |
| FR-AUTH-07 | `Farm Manager` manages assigned farm operations/workers/batches/alerts and authorized environmental settings; cannot transfer ownership, assign owner roles, register controller devices, or access owner-only financials. | Completed (Worker and batch management implemented. Alerts and environmental settings pending) |
| FR-AUTH-08 | Unauthorized cross-farm resource access returns `404 Not Found`. | Completed |
| FR-AUTH-09 | Password hashing uses Node.js built-in async `scrypt` with unique random salts; temporary credentials enforce password change before accessing protected endpoints. | Completed |
| FR-AUTH-10 | 15-minute JWT access tokens (`HS256`, issuer/audience/expiry validated), rotating refresh tokens (7-day smartphone, 12-hour controller) with reuse detection and family revocation, and auth rate limiting. | Completed |
| FR-AUTH-11 | Idempotent development bootstrap CLI (`npm run bootstrap:admin`) creates the initial Super Admin from environment variables without hardcoded passwords. | Completed |
| FR-ENV-01 | Real closed-loop environmental control is disabled on production farms and restricted strictly to the experimental bench testbed. | Completed (Backend guards verified; physical testbed integration is Hardware Integration Pending) |

### 2.2 Separate Hardware Integration Tasks (`Hardware Integration Pending`)
- Physical controller relay actuation (switching real shed lights on/off) and closed-loop bench testbed telemetry/actuation loop.
- Offline controller authentication and local edge credential caching.

### 2.3 Business modules
- Farm and owner management, shed and team assignments, and device administration are implemented. The matrix below tracks the remaining compulsory modules.

## Compulsory product and research scope

The [traceability matrix](./REQUIREMENTS_TRACEABILITY.md) maps the five core modules and four product features to implementation and evidence. The [research evaluation protocol](./RESEARCH_EVALUATION.md) records the thresholds and pilot scope. Offline Urdu flock entry and daily Urdu owner summaries are explicit language requirements.

## Production records

Batch management and flock requirements C4.1 and C4.2 have software implementations. Research acceptance requires the partner-farm measurements in the [traceability matrix](./REQUIREMENTS_TRACEABILITY.md).

## Environmental monitoring

C1.1?C1.6 now have software support through sensor management, ingestion, persistent simulation, reference pairs and reliability evaluation. Physical hardware integration and all field acceptance targets remain planned. Owner/Manager environmental reporting and anomaly policies are implemented. [The protocol](./SENSOR_RELIABILITY.md) records engineering defaults and their limitations.

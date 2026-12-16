# Development Plan

This document outlines the phased roadmap for **SmartFarms**, separating completed milestones from planned application features and hardware integration tasks.

---

## Phase 0 — Backend & Database Foundation (`Completed` — Commit `3aa55cb`)
- [x] Initialize NestJS 12 TypeScript (CommonJS) backend with PostgreSQL (`SmartFarms_db`), CORS, `GET /health`, lint, and Jest tests.

## Phase 1 — Frontend Initialization (`Completed` — Commits `3aa55cb`, `0aa4aa9`)
- [x] Initialize Next.js 16, React 19, Tailwind CSS 4, TanStack Query, Axios, Zod, and development `/health` status page; verified in browser across connected, failure, and recovery states.

## Phase 2 — Centralized Documentation System (`Completed` — Commit `3aa55cb`)
- [x] Create root `AGENTS.md`, `README.md`, `CHANGELOG.md`, and centralized `docs/*.md`.

## Phase 3 — Core Engineering Infrastructure (`Completed` — Commit `0aa4aa9`)
- [x] Configure TypeORM CLI `DataSource`, migration scripts, global `ValidationPipe`, and standardized `AllExceptionsFilter`.

## Phase 4 — Backend Authentication, Device Auth & RBAC (`Completed` — Commit `737fba4` + OWASP `scrypt` Upgrade)
- [x] Create entities and reviewed migrations for `users`, `farms`, `farm_memberships`, `controller_devices`, and `auth_sessions`; apply to `SmartFarms_db`.
- [x] Implement async `scrypt` (upgraded to OWASP `N=131072` [$2^{17}$], `r=8`, `p=1`), 15m JWT (`HS256`, `iss`/`aud`/`exp`), atomic row-locked rotating 7d/12h refresh tokens with reuse detection, HttpOnly cookie + hardened CSRF protection, cryptographic controller auth, `/api/v1` global prefix (preserving root `GET /health`), production config validation, auth rate limiting, and idempotent `bootstrap:admin` CLI.
- [x] Implement backend RBAC guards (`JwtAuthGuard`, `CsrfGuard`, `DeviceAuthGuard`, `FarmScopeGuard` with `404` cross-farm isolation, `RbacGuard` with `@RequireTestbed()`).
- [x] Verify with unit tests (31 tests), real-PostgreSQL e2e security suite against `SmartFarms_test_db` (24 tests), and live HTTP checks.
- [x] Local `superadmin` account verified present in `SmartFarms_db` (`must_change_password: true`; interactive user login ready at `http://localhost:3000/login`).

## Phase 5 — Frontend Authentication, Responsive Shell & Role Dashboards (`Completed` — V5 Visual Refinement Pending Figma Access)
- [x] Implement `HttpOnly` cookie Axios client, double-submit CSRF, single-flight cross-tab refresh (`navigator.locks` + `BroadcastChannel`), `AuthProvider`, `RequireAuth`, `/login`, `/change-password`, `/forbidden` (`403`), `/not-found` (`404`), and `/system-status` (zero `localStorage`/`sessionStorage` token storage).
- [x] Implement responsive `AppShell` (desktop sidebar, mobile slide-over drawer, header, profile menu, demo notifications, authorized Farm & Shed selector) preserving existing SmartFarms visual identity.
- [x] Implement initial role-based dashboards (`/dashboard/admin`, `/dashboard/owner`, `/dashboard/manager`, `/dashboard/worker`) with clearly labeled demonstration data and zero fabricated sensor readings.
- [x] Verify frontend lint, Next.js build, and live browser authentication, RBAC, logout, and mobile drawer flows.
- [ ] Connect Figma V5 (`node-id=8-2`) via Figma plugin or authenticated browser session for 1-to-1 visual refinement.
- [ ] Configure automated frontend test runner.

## Phase 6 — Farm management

- [x] Farm registrations, owner onboarding and assignments, shed registry, team roles, controller management and scoped dashboards.
- [ ] Deliver the remaining compulsory modules and product features tracked in [REQUIREMENTS_TRACEABILITY.md](./REQUIREMENTS_TRACEABILITY.md). Plan field evaluation according to [RESEARCH_EVALUATION.md](./RESEARCH_EVALUATION.md).

## Separate Hardware Integration Track (`Hardware Integration Pending`)
- [ ] Physical on-site controller firmware/relay integration for lighting actuation and experimental bench testbed closed-loop environmental control.
- [ ] Offline controller authentication and local edge credential synchronization.

## Batch and flock record milestone

Batch placement, lifecycle, daily flock entry, scoped offline synchronization and sample-based production trends are implemented. Field research follows the [pilot collection protocol](./FLOCK_PRODUCTION.md#partner-farm-evidence-collection).

## P3 batch costing

The owner costing workflow is implemented. Reconcile the recorded amounts and results with pilot documents as specified in the [evaluation protocol](./RESEARCH_EVALUATION.md). P4 can use each diesel event's farm-scoped reference to avoid duplicate costing.

## Reliable environmental monitoring

Software ingestion, persistent simulation and monitoring are implemented. Continue with approved physical sensor commissioning, clock audit, reference calibration and labelled fault trials before claiming C1 research acceptance. Heat-stress prediction, external alert delivery and power monitoring remain separate milestones.

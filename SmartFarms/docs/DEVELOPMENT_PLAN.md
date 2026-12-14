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

## Phase 4 — Backend Authentication, Device Auth & RBAC (`Completed`)
- [x] Create entities and reviewed migrations for `users`, `farms`, `farm_memberships`, `controller_devices`, and `auth_sessions`; apply to `SmartFarms_db`.
- [x] Implement async `scrypt` (`N=32768`) password hashing, 15m JWT (`HS256`, `iss`/`aud`/`exp`), atomic row-locked rotating 7d/12h refresh tokens with reuse detection, HttpOnly cookie + hardened CSRF protection, cryptographic controller auth, `/api/v1` global prefix (preserving root `GET /health`), production config validation, auth rate limiting, and idempotent `bootstrap:admin` CLI.
- [x] Implement backend RBAC guards (`JwtAuthGuard`, `CsrfGuard`, `DeviceAuthGuard`, `FarmScopeGuard` with `404` cross-farm isolation, `RbacGuard` with `@RequireTestbed()`).
- [x] Verify with unit tests (31 tests), real-PostgreSQL e2e security suite against `SmartFarms_test_db` (24 tests), and live HTTP checks.
- [ ] Run `npm run bootstrap:admin` on local `SmartFarms_db` with user-supplied credentials and verify live login -> mandatory password change -> re-login -> logout flow.

## Phase 5 — Frontend Authentication & Figma V5 UI (`Integration Plan Ready — Pending Figma V5 Review`)
- [x] Inspect `SmartFarms/frontend` and document frontend auth integration plan (`HttpOnly` cookies, CSRF, single-flight refresh, `AuthProvider`, protected routes, role nav) in [ARCHITECTURE.md](./ARCHITECTURE.md).
- [ ] Review approved Figma V5 designs and record tokens/screens in [FIGMA.md](./FIGMA.md).
- [ ] Implement frontend login, mandatory password change, session restoration, single-flight refresh, CSRF header propagation, logout, and role-aware navigation (no `localStorage` tokens).
- [ ] Configure automated frontend test runner.

## Phase 6 — Domain Business Modules (`Pending Confirmation`)
- [ ] Implement platform admin account/farm management endpoints, farm membership management endpoints, batches, alerts, environmental settings, lighting control APIs, and owner-only financial reports per confirmed specifications.

## Separate Hardware Integration Track (`Hardware Integration Pending`)
- [ ] Physical on-site controller firmware/relay integration for lighting actuation and experimental bench testbed closed-loop environmental control.
- [ ] Offline controller authentication and local edge credential synchronization.

# Project Progress

Single source of truth for verified implementation status across **SmartFarms**.

Last verified: **2026-12-15**

---

## 1. Completed & Verified

| Area | Item | Verification Evidence |
| --- | --- | --- |
| Repository | Active branch `main` preserved; legacy `Web ssms/` untouched; commits `2c42508`, `3aa55cb`, and `0aa4aa9` published to `origin/main` | `git log`, `git push origin main` (`3aa55cb..0aa4aa9`) |
| Auth Schema & Migrations | Entities (`users`, `farms`, `farm_memberships`, `controller_devices`, `auth_sessions`) and 4 reviewed migrations applied to local `SmartFarms_db` | `npm run migration:run` & `npm run migration:show` (`[X] 1`–`[X] 4`) |
| Auth & Controller API | 7 `/api/v1/auth/*` endpoints, 4 owner-only `/api/v1/farms/:farmId/devices` endpoints, `scrypt` (`N=32768`) hashing, 15m JWT (`HS256`, `iss`/`aud`/`exp`), atomic row-locked rotating 7d/12h refresh tokens + reuse detection, HttpOnly cookies + hardened CSRF guard, production config validation, rate limiting, and `bootstrap:admin` CLI | Unit tests (7 suites, 31 tests), real-PostgreSQL e2e suite against `SmartFarms_test_db` (3 suites, 24 tests), live port `3001` HTTP probes, and `bootstrap:admin` idempotency run |
| RBAC & Farm Isolation | Backend guards (`JwtAuthGuard`, `CsrfGuard`, `DeviceAuthGuard`, `FarmScopeGuard`, `RbacGuard`) enforcing 4 roles, Worker controller-only & lighting-only limits, Super Admin isolation, cross-farm `404`, and bench-testbed closed-loop restriction | Verified in `permissions.spec.ts`, `csrf.guard.spec.ts`, `auth.config.spec.ts`, and `auth-rbac.e2e-spec.ts` |
| Backend Build & Lint | NestJS TypeScript CommonJS compilation (`npm run build`) & type-aware `oxlint` (`npm run lint`) | Exit code `0` (`nest build`; `oxlint`: 0 warnings, 0 errors across 49 files) |
| Live Server & Health | Updated backend running on port `3001`; root `GET /health` preserved with `Access-Control-Allow-Credentials: true` and `X-Powered-By` disabled | Live `GET /health` `200 {"status":"ok","database":"up"}`, live `/api/v1/auth/*` `400`/`401` + rate-limit headers |
| Frontend Foundation & Auth Plan | Next.js 16 scaffold + `/health` status page verified; frontend auth integration plan (`HttpOnly` cookies, CSRF, single-flight refresh, `AuthProvider`, protected routes, role nav) documented in `ARCHITECTURE.md` | Previously verified in `0aa4aa9`; UI screens deferred pending Figma V5 designs |
| Documentation | All centralized docs updated (`REQUIREMENTS.md`, `RBAC.md`, `DATABASE.md`, `API.md`, `ARCHITECTURE.md`, `PROGRESS.md`, `TESTING.md`, `DEVELOPMENT_PLAN.md`, `CHANGELOG.md`) | Synchronized with implementation; zero secrets included |

---

## 2. Pending User Action / Blockers

- **Local Development Super Admin Account Setup (Task 3)**: `npm run bootstrap:admin` is verified and ready, awaiting user-provided `BOOTSTRAP_ADMIN_*` credentials (email, username, full name, initial password — never hardcoded or generated as defaults) to seed `SmartFarms_db` and run the live login -> mandatory password change -> re-login -> logout verification.
- **Figma V5 Specifications**: Frontend authentication screens and visual layouts remain blocked until approved Figma V5 designs are provided.

---

## 3. Pending Features & Separate Hardware Tasks

### Pending Application Features
- [ ] Review approved Figma V5 designs and implement frontend authentication screens (`HttpOnly` cookie + CSRF flow; no `localStorage` tokens).
- [ ] Implement platform admin account/farm management endpoints, farm membership assignment endpoints, and approved domain business modules (batches, alerts, environmental settings, lighting API, owner financials).
- [ ] Configure automated frontend test runner when test tooling is selected.

### Separate Hardware Integration Tasks (Not Implemented)
- [ ] Physical on-site controller relay actuation (switching real lights on/off) and closed-loop experimental bench testbed hardware control loop.
- [ ] Offline controller authentication and edge credential synchronization.

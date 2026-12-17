# Changelog

All notable changes to the **SmartFarms** application are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

- Added owner-only batch expense and sales entry, correction history, PKR totals, financial finalization and sale-aware bird population checks.

- Added broiler placements, shed capacity, daily flock records and correction history, offline Urdu entry, weight references and production analytics.

### Added

- Farm registration, owner onboarding and assignment, shed management, staff assignments, controller management forms and live dashboard counts.
- Farm-scoped management tests and the additive shed migration.
- Research evaluation protocol and traceability matrix covering all five core modules and four compulsory features.

### Changed
- **Figma V5 Visual Alignment (`SmartFarms/frontend`)**:
  - Retrieved and cached all 40 Figma V5 screen IDs and exact design tokens (`#F3F6F3` canvas, `#FFFFFF` floating rounded sidebar/cards, `#173D30` headings, `#24684D` primary buttons, `#DDEBDD` summary banner, `#E5F2E8` active nav pill, pastel icon tiles, `Inter` typography) via Figma MCP into `docs/FIGMA.md`.
  - Updated `globals.css`, `BrandMark`, `DemoNoticeBanner`, `navigation.ts`, `AppShell`, `/login`, `/change-password`, `/forbidden`, `/not-found`, `/system-status`, and all four role dashboards (`/dashboard/{admin,owner,manager,worker}`) to match Figma V5 while maintaining approved RBAC boundaries (omitting legacy public registration and out-of-scope modules).

### Planned
- Complete interactive `superadmin` first-login password change directly in the browser against `SmartFarms_db`.
- Implement the remaining compulsory field modules and physical controller integration.

## [0.4.0-frontend-auth-dashboards] - 2026-12-15

### Changed
- **Backend OWASP `scrypt` Upgrade (`SmartFarms/backend`)**: Upgraded default `PasswordHasherService` parameters from `N=32768` to OWASP minimum `N=131072` ($2^{17}$), `r=8`, `p=1`, `maxmem=256 MiB` (backward-compatible with existing stored hashes).

### Added
- **Frontend Authentication (`SmartFarms/frontend`)**:
  - Updated `src/lib/api.ts` with `withCredentials: true`, double-submit CSRF header attachment (`src/lib/csrf.ts`), and single-flight + cross-tab refresh coordination via Web Locks API (`navigator.locks`) and `BroadcastChannel` (zero tokens in `localStorage` or `sessionStorage`).
  - Added Zod-validated auth & devices client (`src/services/auth.ts`, `src/types/auth.ts`), `AuthProvider` (`src/providers/auth-provider.tsx`), and `RequireAuth` (`src/components/auth/require-auth.tsx`).
  - Added `/login`, `/change-password`, `/forbidden` (`403`), `/not-found` (`404`), and `/system-status` routes.
- **Responsive Application Shell & Role-Based Dashboards (`SmartFarms/frontend`)**:
  - Added `AppShell` (`src/components/layout/app-shell.tsx`), role navigation config (`src/lib/navigation.ts`), `BrandMark`, and `DemoNoticeBanner` preserving the existing SmartFarms visual identity (`src/app/globals.css`).
  - Added role-based dashboards: `/dashboard/admin` (`Super Admin`), `/dashboard/owner` (`Farm Owner` with live controller device listing), `/dashboard/manager` (`Farm Manager`), and `/dashboard/worker` (`Farm Worker` — verified on-site controller only, lighting preview only, clearly labeled demonstration data).
- **Documentation**: Updated `docs/FIGMA.md`, `docs/ARCHITECTURE.md`, `docs/PROGRESS.md`, `docs/TESTING.md`, `docs/DEVELOPMENT_PLAN.md`, and `CHANGELOG.md`.

### Verified
- Backend `nest build`, `oxlint` (0 warnings, 0 errors), Jest unit (7 suites, 31 tests), Jest e2e (3 suites, 24 tests).
- Frontend `eslint`, `next build` (10 prerendered routes), zero `localStorage`/`sessionStorage` usage scan, and live browser verification of login, Worker rejection (`403`), mandatory password change (including fixing a `RequireAuth` redirect race), Owner & Super Admin dashboards, unauthorized role `403`, logout/session invalidation, and `375x812` mobile drawer.

## [0.3.0-auth-rbac] - 2026-12-15

### Added
- **Database Entities & Migrations (`SmartFarms/backend`)**:
  - Added TypeORM entities (`users`, `farms`, `farm_memberships`, `controller_devices`, `auth_sessions`) and shared enums under `src/database/entities/`.
  - Added and applied 4 reviewed PostgreSQL migrations (`CreateUsersTable1765740001000`, `CreateFarmsAndMembershipsTables1765740002000`, `CreateControllerDevicesTable1765740003000`, `CreateAuthSessionsTable1765740004000`) to local `SmartFarms_db`.
  - Added idempotent Super Admin bootstrap CLI (`src/database/bootstrap-admin.ts`, `npm run bootstrap:admin`) reading credentials exclusively from environment variables with `must_change_password = true`.
- **Backend Authentication, Device Auth & RBAC (`SmartFarms/backend`)**:
  - Installed `@nestjs/jwt`, `@nestjs/throttler`, `cookie-parser`, and `@types/cookie-parser`.
  - Configured global `/api/v1` prefix (preserving root `GET /health` and `GET /`), `cookieParser()`, disabled `X-Powered-By`, and CORS `credentials: true` in `src/common/app.config.ts`.
  - Implemented Node.js built-in async `scrypt` (`N=32768`, `r=8`, `p=1`, unique 16-byte random salts) password hashing (`PasswordHasherService`) and SHA-256 constant-time token/device-key hashing.
  - Implemented `/api/v1/auth/*` endpoints (`login`, `controller/login`, `refresh`, `logout`, `logout-all`, `me`, `password`) with 15-minute `HS256` JWTs (`iss`/`aud`/`exp` validated), atomic row-locked (`SELECT ... FOR UPDATE`) rotating 7-day smartphone / 12-hour controller refresh tokens with reuse detection and family revocation, `HttpOnly` cookies + hardened double-submit CSRF protection (rejecting mixed cookie+Bearer transport and invalid `Origin`/`Referer`), mandatory password change enforcement, production cookie/CORS/secret validation, and auth rate limiting.
  - Implemented owner-only `/api/v1/farms/:farmId/devices` endpoints (`GET`, `POST`, `POST /:deviceId/rotate-key`, `PATCH /:deviceId/revoke`) with cryptographic `X-Device-Id` / `X-Device-Key` verification and testbed-only controller enforcement.
  - Implemented fail-closed backend guards (`JwtAuthGuard`, `CsrfGuard`, `DeviceAuthGuard`, `FarmScopeGuard` returning `404` on cross-farm access, and `RbacGuard` enforcing all 4 roles, Worker controller-only & lighting-only boundaries, Super Admin private-farm isolation, and bench-testbed-only closed-loop control).
- **Security & Integration Tests (`SmartFarms/backend`)**:
  - Added unit test suites `auth.config.spec.ts`, `password-hasher.service.spec.ts`, `permissions.spec.ts`, and `csrf.guard.spec.ts`.
  - Added real-PostgreSQL e2e security suite `test/auth-rbac.e2e-spec.ts` executing against separate test database `SmartFarms_test_db` (including concurrent refresh serialization and reuse-revocation regression tests).
- **Documentation & Hygiene**:
  - Hardened `SmartFarms/backend/.gitignore` to exclude cookie jars (`cookies.txt`, `*.cookies`, `*.cookie`), logs, temp files, and private keys (`*.pem`, `*.key`).
  - Documented the Next.js frontend authentication integration plan in `docs/ARCHITECTURE.md` (no UI screens implemented before Figma V5 review).

### Verified
- Backend `npm run build`, `npm run lint` (0 warnings, 0 errors across 49 files), `npm test` (7 suites, 31 tests), `npm run test:e2e` (3 suites, 24 tests), `npm run migration:run` + `npm run migration:show` (`[X] 1`–`[X] 4`), `bootstrap:admin` idempotency, and live port `3001` HTTP probes.

## [0.2.0-infrastructure] - 2026-12-14

### Added
- **TypeORM Migrations (`SmartFarms/backend`)**:
  - Added shared PostgreSQL configuration factory (`src/database/database.config.ts`) reused by `AppModule` and TypeORM CLI (`synchronize: false`, `dropSchema: false`, `migrationsTableName: 'typeorm_migrations'`).
  - Added TypeORM CLI `DataSource` (`src/database/data-source.ts`) loading `.env` via `dotenv` and scaffolded `src/database/migrations/`.
  - Added migration npm scripts: `typeorm`, `migration:create`, `migration:generate`, `migration:run`, `migration:show`, and `migration:revert`.
- **Backend API Standards (`SmartFarms/backend`)**:
  - Installed `class-validator` (`^0.15.1`), `class-transformer` (`^0.5.1`), and `dotenv` (`^18.0.10`).
  - Registered global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`) via `APP_PIPE` (`src/common/pipes/validation.pipe.ts`).
  - Registered global `AllExceptionsFilter` via `APP_FILTER` (`src/common/filters/all-exceptions.filter.ts`) to standardize HTTP error responses, sanitize TypeORM/PostgreSQL and unhandled errors, and preserve the exact `GET /health` `503` contract.
- **Tests (`SmartFarms/backend`)**:
  - Added unit tests `src/database/database.config.spec.ts` and `src/common/filters/all-exceptions.filter.spec.ts`, plus e2e suite `test/api-standards.e2e-spec.ts`.

### Verified
- Published commit `0aa4aa9` (`feat: configure database migrations and backend API standards`) to `origin/main` and verified live browser connected, failure, and recovery flows at `http://localhost:3000`.

## [0.1.0-foundation] - 2026-12-14

### Added
- Initialized `SmartFarms/backend` (NestJS 12, TypeORM 1, PostgreSQL `SmartFarms_db`, `GET /health`), `SmartFarms/frontend` (Next.js 16, React 19, Tailwind CSS 4, TanStack Query, Axios, Zod), and centralized `SmartFarms/` Markdown documentation (`3aa55cb`).

## Environmental monitoring milestone

Added authenticated individual/bulk sensor telemetry, persistent SQLite edge simulation, unique reading/sequence protection, reporting schedules, sensor inspections, calibration pairs and eight environmental monitoring pages. Owner and Manager dashboards now show database-backed sensor summaries. Research targets remain unmeasured.

## Power and generator monitoring milestone (P4)

Added additive migration `PowerGeneratorMonitoring1765740009000`, `PowerModule` (`/api/v1/farms/:farmId/power/*`), hysteresis/debounce electricity outage & generator session detection, manual hour-meter runtime comparison, Owner-only diesel logging and multi-batch costing allocation via unique `diesel_ref`, Python `simulator.py power-scenario` + `evaluate.py` power modes, six Figma V5 `/power/*` pages, and Owner/Manager dashboard summaries. Physical current-clamp hardware and partner-farm field measurements remain unmeasured.

## Heat-stress risk & environmental forecasting milestone (C2)

Added additive migration `HeatStressAndForecasting1765740010000`, `HeatStressModule` (`/api/v1/farms/:farmId/heat-stress/*`), poultry-specific broiler THI + hysteresis risk engine, advisory ventilation recommendations, outside weather integration with graceful failure, Python stdlib 1–3h Ridge forecasting pipeline & HTTP service (`SmartFarms/ai/`, `temp-ridge-v1` with persistence baseline fallback), evaluation CLI, six Figma V5 `/heat-stress/*` pages, and Owner/Manager dashboard summaries. Partner-farm field targets remain unmeasured.


## [0.11.0] - 2026-12-17 — Intelligent Alerts, Escalation & Daily Urdu WhatsApp Summary (C3 + P2)

### Added
- Migration `1765740011000-AlertsNotificationsAndUrduSummary.ts` (`alerts`, `alert_events`, `alert_actions`, `alert_policies`, `notification_preferences`, `notification_deliveries`, `notification_audit_logs`, `daily_urdu_summary_configs`, `daily_urdu_summaries`).
- Backend `AlertsModule` with multi-module event ingestion, grouping/cooldown, Manager-to-Owner escalation, durable retry queue with crash recovery, HMAC-SHA256 delivery webhooks, mock/live provider adapter, `c5-camera-alert-v1` contract, and Owner-only Daily Urdu WhatsApp Summary (`Asia/Karachi`).
- 9 Figma V5 frontend routes under `/alerts/*` and real database-backed header notification bell in `AppShell`.
- Research evaluation utility `SmartFarms/edge/evaluate_alerts.py` and documentation (`ALERTS_AND_ESCALATION.md`, `NOTIFICATION_INTEGRATION.md`, `URDU_WHATSAPP_SUMMARY.md`).

# System Architecture

This document describes the verified architecture of **SmartFarms** and tracks planned architectural items.

---

## 1. High-Level Overview (Verified)

```text
+-----------------------------------+    HttpOnly Cookies + CSRF (/api/v1)    +-----------------------------------+
|  Browser / Smartphone Frontend    |  ------------------------------------>  |   Backend (SmartFarms/backend)    |
|  Next.js 16 + React 19 + TW 4     |  <------------------------------------  |   NestJS 12 + TypeORM 1 (CJS)     |
|  Port 3000                        |     GET /health (root) + CORS creds     |   Port 3001                       |
+-----------------------------------+                                         +-----------------+-----------------+
                                                                                                ^
+-----------------------------------+    Bearer JWT + X-Device-Id/Key (/api/v1)                 |
|  Verified On-Site Controller      |  ---------------------------------------------------------+
|  (Hardware Integration Pending)   |                                                           | pg (TCP :5432)
+-----------------------------------+                                                           v
                                                                              +-----------------------------------+
                                                                              |   PostgreSQL 19 (SmartFarms_db)   |
                                                                              |   Test DB: SmartFarms_test_db     |
                                                                              +-----------------------------------+
```

---

## 2. Backend Architecture (`SmartFarms/backend`) — Verified

- **HTTP Bootstrap (`src/main.ts`, `src/common/app.config.ts`)**:
  - Registers `cookieParser()`, CORS (`origin: CORS_ORIGIN`, `credentials: true`), and global prefix `/api/v1` (excluding root `GET /` and `GET /health`).
- **Root Module (`src/app.module.ts`)**:
  - `ConfigModule.forRoot({ isGlobal: true })`
  - `TypeOrmModule.forRootAsync` reusing `createTypeOrmModuleOptions` from `src/database/database.config.ts` (`synchronize: false`, `dropSchema: false`, `autoLoadEntities: true`).
  - Global `APP_PIPE` (`ValidationPipe`: `whitelist`, `forbidNonWhitelisted`, `transform`) and global `APP_FILTER` (`AllExceptionsFilter`).
  - Imports `AuthModule`.
- **Database Layer (`src/database/`)**:
  - `database.config.ts` — Shared PostgreSQL config factory for NestJS runtime and TypeORM CLI.
  - `data-source.ts` — TypeORM CLI `DataSource` entrypoint.
  - `entities/` — `UserEntity`, `FarmEntity`, `FarmMembershipEntity`, `ControllerDeviceEntity`, `AuthSessionEntity`, and shared enums.
  - `migrations/` — Four reviewed and applied migrations (`CreateUsersTable`, `CreateFarmsAndMembershipsTables`, `CreateControllerDevicesTable`, `CreateAuthSessionsTable`).
  - `bootstrap-admin.ts` — Secure, idempotent CLI for creating the initial `Super Admin` from environment variables.
- **Authentication & Authorization Module (`src/auth/`)**:
  - `crypto/password-hasher.service.ts` — Built-in async Node.js `scrypt` (`N=131072` [$2^{17}$, OWASP minimum], `r=8`, `p=1`, `maxmem=256 MiB`, unique random 16-byte salts, `timingSafeEqual`, dummy-hash verification, bounded hash parameter validation, backward-compatible with earlier `N` hashes).
  - `crypto/token-hash.util.ts` — High-entropy secret generation and SHA-256 constant-time hash comparison.
  - `services/auth.service.ts` — Smartphone cookie login, controller Bearer login, atomic row-locked (`SELECT ... FOR UPDATE`) refresh token rotation + reuse detection/family revocation, logout, logout-all, profile (`/me`), password change, and active-farm membership filtering.
  - `services/device-auth.service.ts` — Cryptographic controller credential verification, provisioning, key rotation, and revocation.
  - `guards/` — Global `JwtAuthGuard` (revalidates live DB user/session/device/active-farm membership state and `must_change_password`), `CsrfGuard` (double-submit cookie + Origin/Referer check, rejects mixed cookie+Bearer transport), `DeviceAuthGuard`, `FarmScopeGuard` (`404` cross-farm isolation), `RbacGuard` (`@PlatformAdminOnly`, `@Roles`, `@RequirePermissions`, `@AllowedChannels`, `@RequireTestbed`).
  - `ThrottlerModule` — Rate limiting on `/api/v1/auth/*` (`10/60s` on credential/mutation routes, `60/60s` on `GET /api/v1/auth/me`).
  - HTTP hardening (`src/common/app.config.ts`, `src/auth/auth.config.ts`) — Disables `X-Powered-By`, rejects placeholder/short JWT secrets, enforces `COOKIE_SECURE=true` in production, rejects `SameSite=none` without `Secure`, and rejects wildcard `CORS_ORIGIN=*`.

---

## 3. Frontend Architecture (`SmartFarms/frontend`) — Verified Implementation

- Next.js `16.5.1` (App Router, Turbopack, `cacheComponents: true`), React `19.3.1`, TypeScript, Tailwind CSS `4.3.3`, TanStack Query `5`, Axios `1.22`, Zod `4.6.7`, React Hook Form `7.93`, Lucide React, Recharts.
- **Visual Tokens (`src/app/globals.css`)**: Aligned directly to cached Figma V5 (`node-id=8:2`, `8:3867`, `9:2`, `8:2181`, documented in [FIGMA.md](./FIGMA.md)): `#F3F6F3` canvas, `#FFFFFF` floating rounded sidebar & cards, `#173D30` headings, `#24684D` primary buttons, `#DDEBDD` summary banner, `#E5F2E8` active nav pill, pastel icon tiles, and `Inter` typography.
- **Auth Transport & CSRF (`src/lib/api.ts`, `src/lib/csrf.ts`, `src/services/auth.ts`)**:
  - Axios configured with `withCredentials: true` for `HttpOnly` cookie sessions (`sf_access_token`, `sf_refresh_token`). Zero tokens stored in `localStorage` or `sessionStorage`; zero controller credentials in frontend JS.
  - Reads `sf_csrf_token` cookie (with in-memory fallback) and attaches `X-CSRF-Token` on `POST`/`PUT`/`PATCH`/`DELETE`.
  - Single-flight + cross-tab refresh coordination via Web Locks API (`navigator.locks('smartfarms-token-refresh')`) + `BroadcastChannel('smartfarms-auth-sync')` (event-only, no tokens transmitted) prevents concurrent refresh collisions across tabs and synchronizes logout across tabs.
- **Auth State & Route Protection (`src/providers/auth-provider.tsx`, `src/components/auth/require-auth.tsx`)**:
  - Restores sessions via `GET /api/v1/auth/me`, enforces mandatory password change redirect to `/change-password`, redirects unauthenticated users to `/login` (with `?reason=expired` or `?reason=password-changed`), and redirects unauthorized role access to `/forbidden` (`403`).
- **Application Shell & Role Dashboards (`src/components/layout/app-shell.tsx`, `src/lib/navigation.ts`, `src/app/dashboard/*`)**:
  - Responsive desktop sidebar + mobile slide-over drawer, sticky header, profile menu (`Change password`, `Sign out`, `Sign out all devices`), demo notifications popover, and authorized Farm & Shed selector (hidden for `Super Admin`).
  - Role-specific dashboards: `/dashboard/admin` (`Super Admin`), `/dashboard/owner` (`Farm Owner` with live `GET /api/v1/farms/:farmId/devices`), `/dashboard/manager` (`Farm Manager`), and `/dashboard/worker` (`Farm Worker` — verified on-site controller only, lighting preview only, no critical settings or financials). Demonstration data is explicitly labeled; no fabricated live sensor telemetry is shown.
  - Supporting routes: `/login`, `/change-password`, `/forbidden` (`403`), `/not-found` (`404`), and `/system-status` (`GET /health` diagnostics).

---

## 4. Planned & Pending Architectural Decisions

| Area | Status | Notes |
| --- | --- | --- |
| TypeORM CLI `DataSource` & migrations | Completed | 4 auth/farm-isolation migrations applied to `SmartFarms_db`. |
| Global request validation & error handling | Completed | `ValidationPipe` and `AllExceptionsFilter` active globally. |
| Backend Authentication, Device Auth & RBAC | Completed | Implemented and verified with unit + real-DB e2e tests. |
| Frontend Authentication, App Shell & Role Dashboards | Completed (Aligned to Figma V5) | Implemented in `SmartFarms/frontend` using cached Figma V5 tokens and 40-screen catalog in [FIGMA.md](./FIGMA.md). |
| Physical Controller & Offline Auth | Hardware Integration Pending | Relay actuation, testbed loop, and offline edge auth are separate hardware integration tasks. |
| OpenAPI / Swagger documentation | Planned | `@nestjs/swagger` candidate as domain endpoints expand. |
| Frontend automated test runner | Planned | Unit/component and browser e2e test tooling not yet selected. |
| Production deployment & hosting | Pending Confirmation | Deployment topology, HTTPS reverse proxy (`COOKIE_SECURE=true`), and CI/CD. |

## Management workspace

`ManagementModule` imports the existing auth guards and password hasher. The platform controller handles farm registrations and owners. The farm controller checks membership before shed and staff operations. The frontend uses role-specific App Router pages, shared forms, searchable tables and user-scoped query keys. Dashboard counts derive from the same database-backed records as the directories.

## Flock production

ProductionModule uses shared authentication and TypeORM transactions. ProductionService serializes shed placement and daily edits and commits the corresponding audit event with each mutation. The production workspace uses the existing application shell and React Query. IndexedDB persists scoped daily submissions and the authenticated layout retries eligible work on reconnect. See [production behavior and KPI definitions](./FLOCK_PRODUCTION.md).

## Owner batch costing

FinanceModule uses the shared auth guards and parameterized PostgreSQL queries through TypeORM. Financial writes lock the batch row before reading the current entry and history. Each transaction stores the change and audit event together. Financial reads use PostgreSQL numeric aggregates. The production module reads only dispatch IDs, dates and bird counts for population checks. Sales and daily corrections share the timeline validator and the same batch lock. Financial snapshots are separate from flock history.

The dashboard and six costing routes share user/farm-scoped queries, responsive directories and a financial summary. The [diesel reference contract](./BATCH_COSTING.md#generator-integration) is the entry point for future generator costs.

## Environmental monitoring

TelemetryModule adds device-authenticated ingestion and farm-scoped monitoring. Controller credentials bind each upload to registered nodes. Node row locks serialize uploads, schedule changes and availability checks. Atomic writes persist unique readings, anomaly observations, duplicate counts and acknowledgements. Reporting schedules retain interval history. The edge simulator uses Python SQLite WAL and a separate synchronization thread.

The environmental workspace reuses the existing authenticated shell and user/farm-scoped queries. Owner and Manager dashboards display stored sensor conditions. See [telemetry contract](./IOT_TELEMETRY.md) and [reliability protocol](./SENSOR_RELIABILITY.md).

## Power and generator architecture (P4)

`PowerModule` (`SmartFarms/backend/src/power/`) hooks into `TelemetryService.ingest()` so incoming `main_current` and `generator_current` readings atomically recompute confirmed `electricity_outages` and `generator_sessions` using pure hysteresis/debounce state machines (`power-state.ts`). Missing telemetry never creates confirmed electricity outages. Owner-only diesel allocation writes exact integer-paisa splits into `batch_finance_entries` via `diesel_ref`. Six Figma V5 routes live under `/power/{overview,outages,generator,runtime,diesel,analytics}` plus `PowerSummary` on Owner and Manager dashboards. See [POWER_MONITORING.md](./POWER_MONITORING.md).

## Heat-stress risk & forecasting architecture (C2)

`HeatStressModule` (`SmartFarms/backend/src/heat-stress/`) combines broiler-specific THI (Tao & Xin 2003), age/breed target ranges, configurable hysteresis (`risk-engine.ts`), outside weather (`weather.service.ts`), and versioned 1–3h temperature forecasts via `AiClientService` calling `SmartFarms/ai/service.py` (with graceful persistence-baseline fallback). Advisory ventilation recommendations remain strictly non-actuating. Six Figma V5 routes live under `/heat-stress/{overview,shed,forecasts,ventilation,history,settings}` plus `HeatStressSummary` on Owner/Manager dashboards. See [HEAT_STRESS_ENGINE.md](./HEAT_STRESS_ENGINE.md) and [AI_MODEL_INTEGRATION.md](./AI_MODEL_INTEGRATION.md).


---

## Alerts, Escalation & Daily Urdu Summary Module (C3 + P2)

- **Backend (`SmartFarms/backend/src/alerts/`)**: `AlertsModule` integrates events from `risk_events`, `shed_risk_assessments`, `sensor_faults`, `electricity_outages`, `generator_sessions`, `flock_records`, and the `c5-camera-alert-v1` contract. Background interval timers handle unattended alert ingestion, persisted Manager-to-Owner escalations, durable notification queue dispatch with restart recovery and exponential backoff, and scheduled daily Urdu summaries in `Asia/Karachi`.
- **Frontend (`SmartFarms/frontend/src/app/alerts/*` + `AppShell`)**: 9 Figma V5 routes (`/alerts/{center,priority,details,history,escalation,preferences,deliveries,urdu-summary,whatsapp-settings}`) plus a real database-backed notification bell in the header for Farm Owners and Managers.
- **Research Evaluation (`SmartFarms/edge/evaluate_alerts.py`)**: Computes P50/P95 generation-to-delivery and recovery-to-delivery latency (`< 60s` target), duplicate reduction, escalation success, failure rate, owner summary engagement, and farm actions while separating `mock_provider` from `partner_farm` evidence.


---

## Overview Aggregation, Shared Scope & Global Search (`2026-12-20`)

- **Backend (`OverviewController` / `OverviewService` in `ManagementModule`)**: Provides parameterized PostgreSQL aggregation for `GET /api/v1/overview/summary`, `GET /api/v1/overview/team`, and `GET /api/v1/search`. Resolves authorized operational farms from live `farm_memberships` and `farms`, validates farm/shed relationships (`404` on cross-farm or mismatched shed), prevents multi-farm team double-counting via `COUNT(DISTINCT user_id)`, and applies verified connectivity rules (`controller_devices.last_seen_at >= now() - interval '15 minutes'` and `sensor_nodes.last_communication_at >= now() - interval '1 second' * interval_seconds * silentIntervals`).
- **Frontend (`ScopeProvider`, `GlobalSearch`, `OverviewDashboardPage`, `AppShell`)**: Shared `ScopeProvider` synchronizes `farm` and `shed` query parameters with user-scoped `sessionStorage`, resets `shedId` whenever `farmId` changes, and clears stale/unauthorized selections on account switch. `AppShell` renders grouped role-based navigation with `Overview` at the top and integrates debounced, keyboard-navigable `GlobalSearch`.

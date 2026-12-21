# API Documentation

This document records verified HTTP endpoints, global API standards, authentication contracts, and pending business endpoints for **SmartFarms**.

---

## 1. Base Configuration (Verified)

| Setting | Value | Source |
| --- | --- | --- |
| Local Backend URL | `http://localhost:3001` (`PORT` env var, default `3001`) | `SmartFarms/backend/src/main.ts` |
| API Global Prefix | `/api/v1` (root `GET /` and `GET /health` explicitly excluded) | `SmartFarms/backend/src/common/app.config.ts` |
| Allowed CORS Origin | `http://localhost:3000` (`CORS_ORIGIN`, `credentials: true`) | `SmartFarms/backend/src/common/app.config.ts` |
| Cookie Transport | `HttpOnly` cookies `sf_access_token` (15m), `sf_refresh_token` (7d) + readable `sf_csrf_token` | `SmartFarms/backend/src/auth/auth.constants.ts` |
| Controller Transport | `Authorization: Bearer <accessToken>` + cryptographic `X-Device-Id` and `X-Device-Key` headers | `SmartFarms/backend/src/auth/guards/` |
| Auth Rate Limiting | `@nestjs/throttler` on `/api/v1/auth/*` (default `10` requests / `60s`, `429 Too Many Requests`) | `SmartFarms/backend/src/auth/auth.module.ts` |

---

## 2. Implemented Root Endpoints

### `GET /health` (`@Public()`)
- **Status**: Completed & Verified (unit/e2e tests + live probe against PostgreSQL `SmartFarms_db` + browser verification).
- **Success (`200 OK`)**: `{"status":"ok","database":"up"}`
- **Failure (`503 Service Unavailable`)**: `{"status":"error","database":"down"}` (exact contract preserved by `AllExceptionsFilter`).

### `GET /` (`@Public()`)
- **Status**: Implemented & verified in unit/e2e tests; returns `"Hello World!"`.

---

## 3. Implemented Authentication & Controller Device Endpoints (`/api/v1`)

All endpoints below are **implemented and tested** (unit + real-PostgreSQL e2e against `SmartFarms_test_db` + live smoke checks on port `3001`).

### 3.1 Authentication (`/api/v1/auth`, rate-limited)

| Method | Path | Auth / Guards | Behavior |
| --- | --- | --- | --- |
| `POST` | `/api/v1/auth/login` | `@Public()` + `ThrottlerGuard` | Smartphone/browser login (`{ identifier, password }`). Allows `Super Admin`, `Farm Owner`, `Farm Manager`; rejects `Farm Worker` (`403`). Sets `HttpOnly` access (15m) and refresh (7d) cookies + `sf_csrf_token` cookie. Never returns raw tokens in JSON body. |
| `POST` | `/api/v1/auth/controller/login` | `@Public()` + `ThrottlerGuard` + `DeviceAuthGuard` | On-site controller login (`{ username, password }` + `X-Device-Id` & `X-Device-Key`). Verifies active farm membership for that controller's farm. Returns Bearer `accessToken` (15m) and `refreshToken` (12h). |
| `POST` | `/api/v1/auth/refresh` | `@Public()` + `ThrottlerGuard` + `CsrfGuard` | Rotates refresh token (cookie + `X-CSRF-Token` for smartphone; `{ refreshToken }` + `X-Device-Id`/`X-Device-Key` for controller). Reusing a rotated token revokes the entire session family (`401`). |
| `POST` | `/api/v1/auth/logout` | `JwtAuthGuard` + `CsrfGuard` + `@AllowPasswordChangeRequired()` | Revokes current session family and clears browser cookies when cookie-authenticated. |
| `POST` | `/api/v1/auth/logout-all` | `JwtAuthGuard` + `CsrfGuard` + `@AllowPasswordChangeRequired()` | Increments `users.token_version`, revokes all active user sessions, and clears browser cookies. |
| `GET` | `/api/v1/auth/me` | `JwtAuthGuard` + `@AllowPasswordChangeRequired()` | Returns sanitized user profile, channel, active memberships, effective permissions, and `mustChangePassword`. |
| `PATCH` | `/api/v1/auth/password` | `JwtAuthGuard` + `CsrfGuard` + `@AllowPasswordChangeRequired()` | Verifies `currentPassword`, updates `scrypt` hash for `newPassword` (>= 12 chars), clears `mustChangePassword`, increments `token_version`, and revokes all active sessions. |

### 3.2 Controller Device Management (`/api/v1/farms/:farmId/devices`, Owner-Only)

Guarded by `JwtAuthGuard`, `CsrfGuard`, `FarmScopeGuard` (`404` on cross-farm access), and `RbacGuard` (`farm:devices:manage` — `Farm Owner` only).

| Method | Path | Behavior |
| --- | --- | --- |
| `GET` | `/api/v1/farms/:farmId/devices` | Lists controller devices for the farm (sanitized; never exposes `secretHash` or `deviceKey`). |
| `POST` | `/api/v1/farms/:farmId/devices` | Provisions a controller device (`{ name, deviceIdentifier?, deviceType? }`). Restricts `BENCH_TESTBED_CONTROLLER` to `is_experimental_testbed = true` farms (`403` otherwise). Returns one-time plaintext `deviceKey` (`201`). |
| `POST` | `/api/v1/farms/:farmId/devices/:deviceId/rotate-key` | Rotates device secret hash, revokes active sessions bound to that device, and returns one-time new `deviceKey`. |
| `PATCH` | `/api/v1/farms/:farmId/devices/:deviceId/revoke` | Marks device inactive (`revoked_at = NOW()`) and revokes all active sessions bound to that device. |

---

## 4. Global Validation & Error-Handling Standards (Verified)

- **ValidationPipe (`APP_PIPE`)**: `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`.
- **AllExceptionsFilter (`APP_FILTER`)**:
  - Consistent JSON envelope: `{ statusCode, error, message, details?, path, timestamp }`.
  - Preserves exact `GET /health` `503` response `{ "status": "error", "database": "down" }`.
  - Maps TypeORM `EntityNotFoundError` (`404`), PostgreSQL `23505` (`409`), `23503` (`400`), `22P02` (`400`), and all other DB/unhandled errors (`500`) without exposing SQL, constraint names, credentials, or stack traces.

---

## 5. Pending Business Endpoints (`Pending Confirmation`)

- Operational endpoints (alerts, environmental settings and lighting control), pagination conventions, and OpenAPI/Swagger setup remain **Planned / Pending Confirmation**.

## Farm management API

All paths below use the existing `/api/v1` prefix and cookie mutation protections. New accounts receive temporary passwords and must change them at first sign-in. Account creation and its initial membership share one transaction. Lists return arrays. Creation returns 201 and edits return 200.

| Method and path | Access | Request or result |
|---|---|---|
| GET /platform/farms | Super Admin | Registration records, including inactive farms |
| POST /platform/farms | Super Admin | name, code |
| PATCH /platform/farms/:id | Super Admin | name, code, isActive |
| GET /platform/owners | Super Admin | Owner name, username, account status and farm assignment status |
| POST /platform/farms/:id/owners | Super Admin | fullName, username, password; create account and ownership |
| POST /platform/farms/:id/assign-owner | Super Admin | userId of an existing owner; assign or reactivate |
| PATCH /platform/farms/:id/owners/:userId | Super Admin | isActive for this farm assignment |
| PATCH /platform/owners/:id/status | Super Admin | status (ACTIVE, SUSPENDED, DEACTIVATED) affects the account across farms |
| GET /farms/:farmId/sheds | Owner or Manager | Shed registry for selected active farm |
| POST /farms/:farmId/sheds | Owner | name |
| PATCH /farms/:farmId/sheds/:id | Owner | name, isActive |
| GET /farms/:farmId/members | Owner or Manager | Name, username, role and assignment status for selected farm |
| POST /farms/:farmId/members | Owner or Manager | fullName, username, password, role |
| PATCH /farms/:farmId/members/:id | Owner or Manager | role, isActive |

Both the existing and requested roles must be manageable by the actor. Managers may manage workers. Owners may manage managers and workers. Farm-scoped lookups include the farm ID. Device registration, key replacement and revocation continue to use the owner endpoints in section 3.2. Login and profile memberships include the farm name for the selector.

## Broiler production API

Routes are relative to `/api/v1/farms/:farmId`. Existing session, farm scope, role and CSRF guards apply.

| Method and route | Input or response |
|---|---|
| GET batches | Farm placements including lifecycle, computed age and recorded live birds |
| POST batches | shedId, code, breed, placement, expected, chicks, initialWeight, status and optional paired waterMin/waterMax limits |
| GET batches/:id | Batch, ordered daily records, audit history with actor names, growth standards and calculated trend points |
| PATCH batches/:id/status | status (Active, Completed or Cancelled), subject to the lifecycle rules |
| PATCH sheds/:id/capacity | Positive integer capacity, Farm Owner only |
| POST batches/:id/records | requestKey and accountId UUIDs, day, mortality, culls, feed, water, sample, optional weight and notes |
| PATCH batches/:id/records/:recordId | Same fields plus the version currently being corrected |

Duplicate days and stale versions return 409. Replays of the same request key, actor and payload return the original saved record. Cross-farm resources return 404. Invalid counts, samples and date ranges return 400. See [production definitions](./FLOCK_PRODUCTION.md).

## Owner batch finances

Base path `/api/v1/farms/:farmId/costing`. Every route requires an active Farm Owner membership in that farm. Mutations use the existing session and CSRF protections.

| Method | Relative path | Request or result |
|---|---|---|
| GET | / | Batch IDs, codes, production and financial status, exact category totals, expenses, revenue, recorded net, margin, sold birds, measured kg and unit costs |
| GET | /:batch | Current entries and financial history with actors, timestamps and before/after snapshots |
| POST | /:batch/expenses | day, amount, category (Chicks, Feed, Medicine or Diesel), notes (required description), optional quantity, unitCost and dieselRef |
| PATCH | /:batch/expenses/:id | Full replacement expense values plus current version |
| POST | /:batch/sales | day, birds (positive integer), weightKg, amount (total revenue), optional unitCost (price per kg) and notes |
| PATCH | /:batch/sales/:id | Full replacement sale values plus current version |
| PATCH | /:batch/status | finalized boolean. Only completed batches can be finalized. Reopen to allow corrections. |

Use ISO calendar dates and decimal strings for PKR amounts (2 places maximum) and measurements (3 places maximum). Include a UUID requestKey on each mutation. An identical replay returns the original response. Success is 201 for creation and 200 for updates and reads. Invalid input or overselling gives 400. The role guard returns 403 to non-owner members and the scope guard returns 404 for inaccessible farms. Stale versions, reused keys with changed values, duplicate diesel references and conflicting finalization states give 409. See the [costing guide](./BATCH_COSTING.md).

## Environmental monitoring and ingestion

[The telemetry contract](./IOT_TELEMETRY.md) documents all request schemas, filters, acknowledgement and retry semantics. Device-authenticated GET /api/v1/telemetry/time, POST /api/v1/telemetry/readings and POST /api/v1/telemetry/bulk reuse registered controller credentials without a human session.

Human routes use /api/v1/farms/:farmId/environment. GET nodes, conditions, readings, trends, reliability, faults, outages and calibrations provide scoped monitoring. POST nodes registers a sensor. PATCH nodes/:id changes monitoring settings. POST nodes/:id/calibrations appends a reference pair. PATCH faults/:id records inspection and resolution. Owners register nodes. Owners and Managers perform the remaining operations in their assigned farms.

## Power and generator monitoring

See [POWER_MONITORING.md](./POWER_MONITORING.md) for full schemas, thresholds, and allocation rules. Base path `/api/v1/farms/:farmId/power` (guarded by `CsrfGuard`, `FarmScopeGuard`, `RbacGuard`). Main electricity (`main_current`) and generator (`generator_current`) readings reuse `/api/v1/telemetry/{time,readings,bulk}`.

- **Owner & Manager**: `GET /overview`, `GET /config`, `PATCH /config`, `GET /outages`, `GET /generator`, `GET /sessions`, `GET /hour-meters`, `POST /hour-meters`, `GET /analytics` (PKR financial fields are omitted/`null` for Managers).
- **Owner only** (`@Roles(FARM_OWNER)` + `farm:financials:read`): `GET /diesel`, `POST /diesel`, `POST /diesel/:id/allocate` (writes `Diesel` expenses to `batch_finance_entries` with unique `diesel_ref` duplicate prevention).

## Heat-stress risk & environmental forecasting (C2)

See [HEAT_STRESS_ENGINE.md](./HEAT_STRESS_ENGINE.md) and [AI_MODEL_INTEGRATION.md](./AI_MODEL_INTEGRATION.md). Base path `/api/v1/farms/:farmId/heat-stress` (Owner & Manager; `CsrfGuard`, `FarmScopeGuard`, `RbacGuard`):
- `GET /overview`, `POST /sheds/:shedId/evaluate`, `GET /sheds/:shedId`, `GET /forecasts`, `GET /ventilation`, `GET /history`, `GET /config`, `PATCH /config`, `GET /weather`, `POST /weather/simulated`, `GET /model-status`.
- Python AI inference service (`SmartFarms/ai/service.py`, default `http://127.0.0.1:8001`): `GET /health`, `GET /model/metadata`, `POST /predict` (graceful persistence baseline fallback if unreachable).


---

## Intelligent Alerts, Escalation & Daily Urdu WhatsApp Summary (C3 + P2)

Farm-scoped endpoints require authenticated `FARM_OWNER` or `FARM_MANAGER` (cross-farm and Super Admin return `404`). Owner-only endpoints return `403` for Managers.

- `GET /api/v1/farms/:farmId/alerts` — List farm alerts (`status`, `priority`, `category`, `shedId`, `priorityOnly`, `limit`) with summary counts
- `GET /api/v1/farms/:farmId/alerts/provider-status` — Active notification provider availability (In-App, SMS, WhatsApp live vs mock; no credentials exposed)
- `POST /api/v1/farms/:farmId/alerts/scan` — Trigger immediate event scan, escalation check, and pending delivery dispatch
- `POST /api/v1/farms/:farmId/alerts/camera-event` — Integration contract (`c5-camera-alert-v1`) for future camera-generated alerts
- `GET /api/v1/farms/:farmId/alerts/:alertId` — Full alert details, preserved grouped `alert_events`, `alert_actions`, and `notification_deliveries`
- `POST /api/v1/farms/:farmId/alerts/:alertId/acknowledge` — Acknowledge alert (cancels pending escalation)
- `POST /api/v1/farms/:farmId/alerts/:alertId/resolve` — Resolve alert (cancels pending escalation)
- `GET /api/v1/farms/:farmId/alerts/policy` — View farm grouping/cooldown/escalation policy
- `PATCH /api/v1/farms/:farmId/alerts/policy` — Update escalation policy (**Owner-only**, audited)
- `GET /api/v1/farms/:farmId/alerts/preferences` — View current user's notification preferences (masked phone)
- `PATCH /api/v1/farms/:farmId/alerts/preferences` — Update channels, verified phone, consent/opt-out (audited)
- `GET /api/v1/farms/:farmId/alerts/deliveries` — Notification delivery history with mock/live provenance and masked phone
- `GET /api/v1/farms/:farmId/alerts/audit-logs` — Notification and escalation settings audit log (**Owner-only**)
- `GET /api/v1/farms/:farmId/alerts/urdu-summary/config` — Daily Urdu summary config (**Owner-only**)
- `PATCH /api/v1/farms/:farmId/alerts/urdu-summary/config` — Update schedule (`Asia/Karachi`), verified phone, consent, template (**Owner-only**, audited)
- `GET /api/v1/farms/:farmId/alerts/urdu-summary/preview` — Generate natural Urdu RTL daily summary preview (**Owner-only**)
- `POST /api/v1/farms/:farmId/alerts/urdu-summary/send-test` — Authorized manual test Urdu WhatsApp delivery (**Owner-only**)
- `POST /api/v1/farms/:farmId/alerts/urdu-summary/send-daily` — Trigger scheduled daily Urdu summary with duplicate prevention (`409`) (**Owner-only**)
- `GET /api/v1/farms/:farmId/alerts/urdu-summary/history` — Daily Urdu summary delivery history (**Owner-only**)
- `POST /api/v1/notifications/webhook` — Public delivery/read receipt callback verified via HMAC-SHA256 (`x-smartfarms-signature`)


---

## Overview Aggregation & Global Search API (`2026-12-20`)

All routes use the `/api/v1` prefix, `JwtAuthGuard`, and `@AllowedChannels(AuthChannel.SMARTPHONE)`.

| Method | Path | Access | Query Params | Behavior |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/overview/summary` | Farm Owner, Farm Manager (`403` for Super Admin / Worker) | `farmId?`, `shedId?` | Returns resolved 4-scenario scope (`All+All`, `Farm+All`, `Farm+Shed`, `All+Shed`), enriched authorized `farms` and `sheds`, 6 DB-backed KPIs (`totalFarms`, `totalSheds`, `activeSheds`, `activeBatches`, distinct `teamMembers`, verified `connectedDevices`), top 5 unresolved `priorityAlerts`, and high-level `operationalSummary`. Returns `404` for unauthorized or mismatched farm/shed IDs. |
| `GET` | `/api/v1/overview/team` | Farm Owner, Farm Manager | `farmId?`, `shedId?` | Returns authorized farm team memberships across the resolved farm scope (farm-level assignments with `farmName`, `role`, `isActive`, `accountStatus`). |
| `GET` | `/api/v1/search` | Super Admin, Farm Owner, Farm Manager | `q`, `farmId?`, `shedId?` | Returns role-scoped search results (`farm`, `shed`, `batch`, `team`, `device`, `alert` for operational roles; `farm` and `owner` only for Super Admin; controller devices included only for owned farms). |


---

## Super Admin Farm Capacity & Owner Assignment Updates (`2026-12-20`)

- `GET /api/v1/platform/farms` now returns `maxOwners`, `assignedOwnersCount`, `availableOwnerSlots`, and `shedCount` per farm.
- `POST /api/v1/platform/farms` accepts `{ name, code, maxOwners? (default 1, min 1), isActive? (default true) }`, preserves leading zeros in `code`, and returns `409 Conflict` with `Farm code "<code>" already exists. Please enter a unique farm code.` on duplicates.
- `PATCH /api/v1/platform/farms/:id` updates `{ name, code, maxOwners?, isActive }` inside a `FOR UPDATE` transaction and rejects (`400`) reducing `maxOwners` below `assignedOwnersCount`.
- `POST /api/v1/platform/farms/:id/owners`, `POST /api/v1/platform/farms/:id/assign-owner`, and `PATCH /api/v1/platform/farms/:id/owners/:userId` (supporting optional `targetFarmId` reassignment) enforce `max_owners` capacity with `FOR UPDATE` row locking to prevent concurrent over-assignment, block inactive farms (`400`) and duplicate assignments (`409`), and release slots on deactivation or reassignment.


---

## Shed Details, Controller Equipment & Shed-First Batch Summary API (`2026-12-21`)

- `POST /api/v1/farms/:farmId/devices`: Accepts `shedId` (auto-generating `<Shed Name> Controller`), rejects duplicate active shed controllers (`409 Conflict`), and preserves optional `deviceIdentifier`.
- `GET /api/v1/farms/:farmId/devices/:deviceId/details`: Returns controller metadata (`farmName`, `shedName`, `isConnected`), registered `equipmentDevices`, and attached `sensorNodes`.
- `POST /api/v1/farms/:farmId/devices/:deviceId/equipment`: Registers connected equipment (`ventilation_fan`, `light`, `heater`, `cooling_pad`, `air_inlet`) under the controller and shed.
- `GET /api/v1/overview/sheds/:shedId`: Returns independent shed environment (`temperatureC`, `humidityRh`, `ammoniaPpm`, `co2Ppm`, `riskLevel`), assigned controller (or `null`), connected devices, `currentBatches`, and `recentBatches` (financial fields Owner-only).
- `GET /api/v1/overview/batches-summary?farmId=`: Returns `All Farms` or farm-scoped overall batch & PKR financial summary (`totalSheds`, `activeBatches`, `completedBatches`, `totalHistoricalBatches`, `totalCurrentChicks`, `totalChickPurchaseCostPkr`, `totalAdditionalExpensesPkr`, `totalInvestmentPkr`) plus per-shed summary cards (financial fields strictly Owner-only; `null` for Farm Managers).

### Controller Mode & Virtual Sensor Simulation (`2026-12-21`)
- `POST /api/v1/farms/:farmId/devices`: Extended with `controllerMode?: 'physical' | 'simulated'` (default `'physical'`). When `'simulated'`, automatically provisions 4 idempotent virtual sensors (`Temperature`, `Humidity`, `Ammonia (NH₃)`, `CO₂`, `source = 'simulator'`, 10s schedule) for the selected shed.
- `GET /api/v1/farms/:farmId/devices/:deviceId/simulation/status`: Returns `{ controllerId, controllerMode, simulationRunning, simulationStartedAt, simulationLastReadingAt, intervalSeconds, latestReadings }` (Owner-only `FARM_DEVICES_MANAGE`).
- `POST /api/v1/farms/:farmId/devices/:deviceId/simulation/start`: Starts the 10-second virtual sensor ingestion loop (`TelemetryService.ingest()` with `source = 'simulator'`). Rejects physical controllers (`400`) and prevents concurrent loops for the same controller (Owner-only `FARM_DEVICES_MANAGE` + `CsrfGuard`).
- `POST /api/v1/farms/:farmId/devices/:deviceId/simulation/stop`: Stops the active simulation loop and updates `simulation_running = false` (Owner-only `FARM_DEVICES_MANAGE` + `CsrfGuard`).

### Worker Task Management (`2026-12-21`)
- `GET /api/v1/farms/:farmId/workers/:workerId/tasks`: Owner & Manager (`FARM_MEMBERS_MANAGE_WORKERS`) workspace returning worker metadata, summary (`totalCurrent`, `completed`, `pending`, `overdue`, `completionPercentage`), filtered `currentTasks`, `inactiveTasks`, `historicalOccurrences`, `activityHistory`, and `sheds`. Supports `status`, `priority`, `frequency`, and `date` query filters.
- `POST /api/v1/farms/:farmId/workers/:workerId/tasks`: Assigns a Daily, Weekly, or One-Time task (`Asia/Karachi`) to the worker and generates its current occurrence (`CsrfGuard`).
- `PATCH /api/v1/farms/:farmId/tasks/:taskId`: Updates task details, schedule, priority, or `isActive` (`CsrfGuard`).
- `DELETE /api/v1/farms/:farmId/tasks/:taskId`: Deactivates a task while preserving permanent historical records (`CsrfGuard`).
- `GET /api/v1/farms/:farmId/my-tasks`: Worker-only (`WORKER_TASKS_SELF`, verified on-site controller channel) returning strictly the authenticated worker's own active tasks and summary.
- `POST /api/v1/farms/:farmId/my-tasks/:occurrenceId/toggle`: Worker-only (`WORKER_TASKS_SELF` + `CsrfGuard`) toggling `{ completed: boolean }` on the worker's own current occurrence with server-generated timestamp and permanent `checked`/`unchecked` activity log.

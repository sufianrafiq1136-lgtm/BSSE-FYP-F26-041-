# Testing & Verification

This document records the verified testing setup, commands, latest results, and pending testing tasks for **SmartFarms**.

Last verified: **2026-12-15**

---

## 1. Backend Testing (`SmartFarms/backend`)

### Configured Tooling (Verified)
- **Test Runner**: Jest `^30.0.0` with `ts-jest` `^29.4.0`
- **HTTP E2E Assertions**: Supertest `^7.0.0`
- **Separate Integration Database**: `SmartFarms_test_db` (`TEST_DB_NAME`) — `test/auth-rbac.e2e-spec.ts` asserts `dataSource.options.database === testDbName` and refuses to run against `SmartFarms_db`, protecting development data.
- **Backend**: `nest build`, `oxlint --type-aware` (0 warnings, 0 errors across 49 files), `npm test` (**7 suites, 31 tests**), `npm run test:e2e` (**3 suites, 24 tests** against `SmartFarms_test_db`) — re-verified after upgrading `PasswordHasherService` to OWASP `scrypt` (`N=131072`, `r=8`, `p=1`, `maxmem=256 MiB`).

### Commands & Verified Results (`2026-12-15`)

| Check | Command | Status | Verified Result |
| --- | --- | --- | --- |
| Production Build | `npm run build` | Passed | Compiled cleanly via `nest build` |
| Type-Aware Lint | `npm run lint` | Passed | 0 warnings, 0 errors (49 files, 111 rules) |
| Unit Tests | `npm test` | Passed | **7 suites, 31 tests**: `app.controller.spec.ts`, `database.config.spec.ts`, `all-exceptions.filter.spec.ts`, `auth.config.spec.ts`, `password-hasher.service.spec.ts`, `permissions.spec.ts`, `csrf.guard.spec.ts` |
| End-to-End & Security Tests | `npm run test:e2e` | Passed | **3 suites, 24 tests**: `app.e2e-spec.ts` (3), `api-standards.e2e-spec.ts` (7), `auth-rbac.e2e-spec.ts` (14 real-PostgreSQL tests against `SmartFarms_test_db`) |
| TypeORM Migration Status | `npm run migration:show` | Passed | `[X] 1`–`[X] 4` applied cleanly on `SmartFarms_db` |
| Admin Bootstrap Idempotency | `npm run bootstrap:admin` (against `SmartFarms_test_db`) | Passed | Skips cleanly without error when Super Admin already exists |
| Live Auth & Health Probes | `GET /health`, `GET /api/v1/auth/me`, `POST /api/v1/auth/login`, `POST /api/v1/auth/controller/login` on port `3001` | Passed | `/health` `200` with CORS credentials; `/me` `401`; `/login` `400` validation + `X-RateLimit-*` headers + `401` invalid credentials; `/controller/login` `401` without device headers |

### Verified Security Test Coverage (`test/auth-rbac.e2e-spec.ts` + Unit Suites)
- [x] Successful & unsuccessful login (invalid password, unknown identifier, suspended account)
- [x] Async `scrypt` password hashing with unique random salts & constant-time verification
- [x] Farm Worker smartphone login rejection (`403`)
- [x] Verified cryptographic controller authentication (`X-Device-Id` + `X-Device-Key`) and Bearer token binding
- [x] Owner-only controller provisioning, key rotation, and revocation (invalidating active controller sessions & old keys)
- [x] Invalid and revoked controller credential rejection (`401`)
- [x] JWT expiration, malformed token, wrong issuer, and wrong audience rejection (`401`)
- [x] HttpOnly cookie verification, double-submit CSRF rejection (`403`) and acceptance, and Origin validation
- [x] Temporary password enforcement (`mustChangePassword`) and session revocation on password update
- [x] Refresh token rotation, atomic concurrent refresh serialization (`SELECT ... FOR UPDATE`), and reuse detection (revoking entire `family_id` on reuse/concurrent replay)
- [x] Mixed cookie + Bearer CSRF bypass rejection (`403`), `Referer` fallback validation, production `COOKIE_SECURE`/CORS/secret validation, and `X-Powered-By` header removal
- [x] Session revocation (`logout`, `logout-all`) and immediate live account suspension invalidation
- [x] Role escalation prevention (`canAssignFarmRole` unit tests + guard enforcement)
- [x] Cross-farm access rejection returning `404 Not Found` (and Super Admin isolation from private farm routes)
- [x] Farm Worker lighting permission (`200` on verified controller) and environmental settings/financial denial (`403`)
- [x] Experimental bench testbed closed-loop restriction (`403` on standard production farms, `200` only on testbed farm + testbed controller)
- [x] Authentication rate limiting (`429 Too Many Requests`)
- [x] Existing public root `GET /health` preserved (`200`/`503`)

---

## 2. Frontend Testing (`SmartFarms/frontend`)

| Check | Command | Status | Verified Result |
| --- | --- | --- | --- |
| ESLint | `npm run lint` | Passed | Exit code `0` across all auth, shell, and dashboard components |
| Production Build & TypeScript | `npm run build` | Passed | Compiled and prerendered all 10 routes (`/`, `/_not-found`, `/change-password`, `/dashboard/{admin,manager,owner,worker}`, `/forbidden`, `/login`, `/system-status`) |
| Static Token Storage Audit | `Select-String 'localStorage\|sessionStorage' SmartFarms/frontend/src` | Passed | `0` matches — zero browser storage usage for auth tokens |
| Live Browser Auth & RBAC E2E | Interactive browser verification at `http://localhost:3000` against `SmartFarms_test_db` backend | Passed | Verified `/` -> `/login` redirect, `worker_a` smartphone rejection (`403`), `temp_owner` mandatory `/change-password` -> re-login -> `/dashboard/owner` (live controller devices + Farm selector), unauthorized `/dashboard/admin` -> `/forbidden` (`403`), logout + session invalidation, `superadmin` `/dashboard/admin` (no Farm selector), and `375x812` mobile drawer with `0` console errors; caught and fixed `/change-password` redirect race in `RequireAuth` |
| Figma V5 Visual Alignment Browser Check | Interactive browser verification at `http://localhost:3000` against live `SmartFarms_db` backend (`1280x720`) | Passed | Re-verified `npm run lint` and `npm run build` (10 routes) after applying Figma V5 sage-and-forest-green design tokens (`#F3F6F3`, `#FFFFFF`, `#173D30`, `#24684D`, `#DDEBDD`); verified `/system-status` (`Running`/`Reachable`/`Connected`) and `/login` V5 visual layout with legacy public `Register` link omitted and `0` console errors |
| Automated Unit / Component Runner | Not configured yet | Planned | Pending tooling selection |

---

## 3. Remaining / Deferred Test Scope

- [ ] Automated frontend component/Playwright regression suite (manual interactive browser E2E for auth, RBAC, and Figma V5 layout already verified).
- [ ] Physical controller hardware-in-the-loop and offline edge authentication tests (separate hardware integration task).

## Farm management verification, 2026-12-15

| Check | Verified result |
|---|---|
| Backend and frontend | Both production builds and both linters passed. Next.js generated the admin, owner and manager management routes. |
| Unit tests | 7 suites, 31 tests passed with `npm test -- --runInBand`. |
| Real PostgreSQL E2E | 3 suites, 25 tests passed with `npm run test:e2e -- --runInBand` on SmartFarms_test_db. Coverage includes cross-farm reads, a shed ID used under the wrong farm, manager role escalation, owner suspension, assignment updates and device permissions. |
| Browser management workflows | Headless Chrome with the production frontend and Nest server against SmartFarms_test_db. Super Admin registered a farm and created its owner. A Farm Owner added a shed and a manager, registered a controller, rotated its key and revoked it. A Farm Manager added a worker. Each workflow checked the resulting table row or status. |
| Development environment | Shed migration applied. After server refresh, the health endpoint reported the database up, the protected farm API required authentication and the registration route loaded. |

The browser run used test fixtures and temporary local service ports 3100 and 3101. These checks verify software behavior. Field research results remain unmeasured.

## Production verification, 2026-12-16

Both builds and linters passed. Backend unit tests passed in 8 suites (33 tests) and E2E tests passed in 3 suites (26 tests). The production E2E scenario exercises placement limits, overlapping activation, lifecycle, scoped reads, account mismatch, duplicate submissions, idempotent replay, correction conflicts and excessive losses on SmartFarms_test_db. Unit tests cover biomass conversion, EPEF, losses, comparison weights, water flags and missing samples or days.

Chrome created a shed, set capacity and placed a batch. It submitted an English record, switched to a 390-pixel Urdu RTL form, disconnected, saved another record, reconnected and synchronized it. A duplicate date required explicit review before correction. The browser checked the corrected row and loaded the analytics and growth charts. Screenshots represent test fixtures.

[Batch details](./verification/flock-production/batch-details.png) ? [Offline Urdu entry](./verification/flock-production/offline-urdu.png) ? [Production analytics](./verification/flock-production/production-analytics.png)

To repeat the browser test, run both builds and the backend E2E suite first. From SmartFarms/frontend run `node test/production-browser.mjs` with Playwright installed or `PLAYWRIGHT_MODULE` set to its module directory. Optionally supply `CHROME_PATH` for a locally installed Chrome executable. Ports 3100 and 3101 must be free. The test starts both services, uses the E2E accounts in SmartFarms_test_db, verifies that a second account on the same browser cannot see the owner's queued entries, and writes the three screenshots above.

## Batch costing verification, 2026-12-16

Both production builds and both linters passed. The backend passed 35 unit tests in 9 suites and 27 E2E tests in 3 suites against SmartFarms_test_db. Coverage includes owner permissions, cross-farm isolation, duplicate submissions, corrections, population limits, missing denominators and finalization.

After both builds and the backend E2E suite, run `node test/production-browser.mjs --costing` from SmartFarms/frontend with the browser settings and ports described above. Chrome recorded all four expense categories, corrected feed cost, searched for the batch and corrected a sale at 390 pixels wide. The owner reviewed provisional results and finalized the accounts after batch completion.

The fixture sold 24 birds weighing 48 kg for PKR 16,800. Expenses of PKR 13,200 produced a net result of PKR 3,600, a margin of 21.43%, PKR 275 per kg and PKR 550 per bird sold. These checks use synthetic data. Partner farm reconciliation remains unmeasured.

[Overview](./verification/batch-costing/overview.png) · [Mobile sales](./verification/batch-costing/mobile-sales.png) · [Profitability](./verification/batch-costing/profitability.png)

## Environmental monitoring verification, 2026-12-16

Both production builds (`nest build` and `next build` across 40 routes) and both linters (`oxlint --type-aware` across 77 backend files with 0 warnings/0 errors, and `eslint`) passed. Backend unit tests passed in **10 suites (39 tests)**, including `src/telemetry/reliability.spec.ts`. Real PostgreSQL E2E tests on `SmartFarms_test_db` passed in **3 suites (28 tests)**, verifying authenticated device time sync, individual and bulk telemetry ingestion, source matching, duplicate replay idempotency, 409 conflict rollback on ID/sequence reuse with changed values, cross-farm 404 isolation, worker 403 restriction, persistent silent/outage tracking and recovery, reporting schedule segmentation, range/jump/stuck/drift/clock anomaly detection, fault reviews, and append-only calibration pairs. TypeORM migration status on `SmartFarms_db` confirmed `[X] 1` through `[X] 8` applied cleanly.

In `SmartFarms/edge`, `python -m unittest -v test_simulator.py` passed **5 tests**, verifying durable SQLite WAL queue collection, offline retry backoff/jitter persistence across restarts, lost-acknowledgement idempotency, unrecognized-acknowledgement rejection, and `evaluate.py` calibration/fault metrics.

Browser verification (`node test/production-browser.mjs --environment` with Playwright + Chrome against `SmartFarms_test_db` on ports `3100`/`3101`) registered a controller and simulator sensors (temperature, humidity, ammonia, CO₂, plus persistent edge simulator), ran `simulator.py` through offline failure, restart, and reconnection sync, updated sensor policy settings, triggered and inspected a fault, saved a calibration pair, checked the Owner dashboard `Shed environment` card, verified Recharts minute-level trends, verified completeness/outage tables, and confirmed zero horizontal overflow at `390×844` mobile width. A separate Playwright check logged in as `manager_a`, confirmed the `Shed environment` card on `/dashboard/manager`, navigated to `/environment/overview` and `/environment/nodes`, and verified that the owner-only `Register sensor` form is absent. All data in these checks is synthetic software fixture/simulator output; physical hardware calibration, 12-hour field outages, and 4-week farm collection targets remain unmeasured.

[Overview](./verification/environment/overview.png) · [Environmental trends](./verification/environment/trends.png) · [Sensor reliability](./verification/environment/reliability.png) · [Mobile conditions](./verification/environment/mobile-conditions.png)

## Power and generator monitoring verification, 2026-12-17

Both production builds (`nest build` and `next build` across 46 routes) and both linters (`oxlint --type-aware` across 84 backend files with 0 warnings/0 errors, and `eslint`) passed. Backend unit tests passed in **11 suites (45 tests)**, including `src/power/power-state.spec.ts` (hysteresis/debounce, missing telemetry never generating fake outages, generator session gap capping, exact integer-paisa multi-batch diesel allocation). Real PostgreSQL E2E tests on `SmartFarms_test_db` passed in **3 suites (29 tests)**, verifying `main_current`/`generator_current` ingestion, duplicate replay idempotency, outage & session detection, manual hour-meter comparison, Owner-only diesel logging and bird-count-weighted batch costing allocation, `409` duplicate allocation rejection, Manager `403` denial on diesel endpoints, and cross-farm `404` isolation. TypeORM migration status on `SmartFarms_db` confirmed `[X] 1` through `[X] 9` applied cleanly.

In `SmartFarms/edge`, `python -m unittest -v test_simulator.py` passed **7 tests**, verifying `power-scenario` synthetic outage/generator/restoration queueing, offline buffering/restart recovery, and `evaluate.py` `power-outages`, `runtime`, and `diesel` evaluation modes.

Browser verification (`node test/production-browser.mjs --power` with Playwright + Chrome against `SmartFarms_test_db` on ports `3100`/`3101`) registered `main_current` and `generator_current` simulator sensors, ran `simulator.py power-scenario` through offline failure, restart, and reconnection sync, verified outage history, recorded a manual hour-meter reading, logged actual diesel consumption and allocated it to batch costing, checked Owner and Manager dashboard `Power & generator` cards, verified zero horizontal overflow at `390×844`, and confirmed `manager_a` is redirected to `/forbidden` on `/power/diesel`. All test measurements are synthetic; physical current-clamp integration and partner-farm hour-meter/diesel validation remain unmeasured.

[Overview](./verification/power/overview.png) · [Outages](./verification/power/outages.png) · [Generator](./verification/power/generator.png) · [Diesel & costing](./verification/power/diesel.png) · [Analytics](./verification/power/analytics.png) · [Mobile overview](./verification/power/mobile-overview.png)

## Heat-stress risk & environmental forecasting verification, 2026-12-17

Both production builds (`nest build` and `next build` across 52 routes) and both linters (`oxlint --type-aware` across 93 backend files with 0 warnings/0 errors, and `eslint`) passed. Backend unit tests passed in **12 suites (49 tests)**, including `src/heat-stress/risk-engine.spec.ts` (broiler THI, Cobb500 age targets, missing/stale/faulty -> `Unknown`, hysteresis downgrade band, ammonia/CO₂/humidity advisory recommendations). Real PostgreSQL E2E tests on `SmartFarms_test_db` passed in **3 suites (30 tests)**, verifying `Unknown` risk before sensors, simulated/unavailable weather, High-risk assessment & 1–3h forecasts with graceful persistence-baseline fallback, deduplicated `risk_events`, cross-farm `404` isolation, and worker `403` denial. TypeORM migration status on `SmartFarms_db` confirmed `[X] 1` through `[X] 10` applied cleanly.

In `SmartFarms/ai`, `python train.py` trained `temp-ridge-v1` on strictly chronological 70/15/15 per-zone splits of `AI & datasets/S1_Dataset.csv` (1h test MAE `0.7792°C` vs `0.9725°C` persistence = `+19.88%`, 2h `+29.18%`, 3h `+39.89%` — historical dataset evaluation only; partner-farm validation unmeasured), and `python -m unittest -v test_ai.py` passed **2 tests** (training, artifact round-trip, live HTTP `/health` & `/predict`, and `evaluate_forecast.py` CLI).

Browser verification (`node test/production-browser.mjs --heat-stress` with Playwright + Chrome + live `SmartFarms/ai/service.py` on port `8001` against `SmartFarms_test_db` on ports `3100`/`3101`) verified High-risk assessment, live `Trained AI (temp-ridge-v1)` 1–3h Recharts forecast vs persistence baseline, advisory ventilation recommendations, deduplicated risk events, Owner & Manager dashboard summaries, and `390×844` mobile layout with zero horizontal overflow.

[Overview](./verification/heat-stress/overview.png) · [Forecasts](./verification/heat-stress/forecasts.png) · [Ventilation](./verification/heat-stress/ventilation.png) · [History](./verification/heat-stress/history.png) · [Mobile overview](./verification/heat-stress/mobile-overview.png)


---

## Intelligent Alerts, Escalation & Daily Urdu WhatsApp Summary (C3 + P2)

- **Backend Unit Tests**: `src/alerts/alert-engine.spec.ts` — grouping/cooldown windows, priority escalation timers, exponential backoff, phone masking, HMAC-SHA256 webhook verification, `Asia/Karachi` timezone conversion, and natural Urdu summary formatting with `دستیاب نہیں` unavailable labels.
- **Backend PostgreSQL E2E (`SmartFarms_test_db`)**: `test/alerts-urdu.e2e-spec.ts` — automatic event scanning (`risk_events`, `shed_risk_assessments`, camera contract), repeated alert grouping preserving `alert_events`, acknowledge/resolve cancelling escalation, timed Manager-to-Owner escalation, stuck delivery restart recovery, retry backoff, HMAC-SHA256 webhook `401`/`200` receipts, Owner-only Daily Urdu Summary preview/test/daily duplicate prevention (`409`), audit logs, cross-farm `404`, Super Admin `404`, and Manager `403`.
- **Python Evaluation Tests**: `SmartFarms/edge/test_evaluate_alerts.py` — P95 latency (`< 60s`), duplicate reduction, escalation success, delivery failure rate, and owner engagement with explicit `mock_provider` provenance.
- **Playwright Browser Verification**: `node test/production-browser.mjs --alerts` — verified Alert Center, live header notification bell badge, grouped alert details & acknowledgement, WhatsApp summary settings, RTL Daily Urdu Summary preview + authorized test send, `390×844` mobile layout, and Delivery History (`docs/verification/alerts/`).


---

## Overview Redesign, Navigation & Filtering Verification (`2026-12-20`)

| Check | Command / Target | Result |
| --- | --- | --- |
| Backend Build & Lint | `Set-Location SmartFarms\backend; npm run build; npm run lint` | Passed (`0` warnings, `0` errors across `105` files) |
| Backend Unit Tests | `Set-Location SmartFarms\backend; npm test -- --runInBand` | Passed (`13` suites, `55` tests) |
| Backend PostgreSQL E2E | `Set-Location SmartFarms\backend; npm run test:e2e -- --runInBand` | Passed (`5` suites, `35` tests on `SmartFarms_test_db`, including `test/overview-search.e2e-spec.ts` verifying all 4 filter scenarios, distinct team counts, device connectivity rules, RBAC isolation, and global search scoping) |
| Frontend Lint & Build | `Set-Location SmartFarms\frontend; npm run lint; npm run build` | Passed (`0` errors, `0` warnings; `63` static routes including `/dashboard/owner/farms` and `/dashboard/manager/farms`) |
| Live Browser Verification (Super Admin, Owner, Manager) | Desktop `1280×800` and Mobile `390×844` on `http://localhost:3000` | Passed (`0` console errors, `0` HTTP 4xx/5xx errors; verified Overview top sidebar placement, RBAC sidebar isolation, Farm/Shed filters & reset, 6 interactive summary cards, Global Search, Farms/Sheds/Team/Devices card layouts, and zero horizontal overflow at `390×844`) |


---

## Super Admin Farm Capacity, Modal & Validation Verification (`2026-12-20`)

| Check | Command / Target | Result |
| --- | --- | --- |
| Migration (`[X] 12`) | `npm run migration:run` on `SmartFarms_db` and `SmartFarms_test_db` | Passed (`AddFarmMaxOwners1765740012000` applied & backfilled safely) |
| Backend Build & Lint | `Set-Location SmartFarms\backend; npm run build; npm run lint` | Passed (`0` warnings, `0` errors across `108` files) |
| Backend PostgreSQL E2E | `Set-Location SmartFarms\backend; npm run test:e2e -- --runInBand` | Passed (`6` suites, `37` tests including `test/farm-owner-capacity.e2e-spec.ts` covering capacity limits, leading-zero codes, duplicate code errors, shed preservation, reassignment slot release, inactive farm rejection, and concurrent assignment race safety) |
| Frontend Lint & Build | `Set-Location SmartFarms\frontend; npm run lint; npm run build` | Passed (`0` errors, `0` warnings; `63` static routes) |
| Live Browser Verification (Super Admin) | Desktop `1280×800` on `/dashboard/admin/farms` and `/dashboard/admin/owners` (`SmartFarms_test_db`) | Passed (`0` console errors, `0` HTTP 4xx/5xx errors; verified `0088` leading-zero creation, red inline duplicate code validation, `+ Create New Farm` modal preserving owner form values & auto-selecting new farm, full farm removal from Create Owner dropdown, Edit Owner retaining current full farm, and Edit Farm capacity update) |


---

## Shed, Controller, Devices & Shed-First Batch Management Verification (`2026-12-21`)

| Check | Command / Target | Result |
| --- | --- | --- |
| Migration (`[X] 13`) | `npm run migration:run` on `SmartFarms_db` and `SmartFarms_test_db` | Passed (`ShedControllerAndEquipmentDevices1765740013000` applied cleanly) |
| Backend Build & Lint | `Set-Location SmartFarms\backend; npm run build; npm run lint` | Passed (`0` warnings, `0` errors across `110` files) |
| Backend PostgreSQL E2E | `Set-Location SmartFarms\backend; npm run test:e2e -- --runInBand` | Passed (`7` suites, `39` tests including `test/shed-controller-batch.e2e-spec.ts` verifying Gujjar Farm multi-shed PKR aggregation, zero double-counting, shed-controller uniqueness, connected equipment, and Manager financial RBAC) |
| Frontend Lint & Build | `Set-Location SmartFarms\frontend; npm run lint; npm run build` | Passed (`0` errors, `0` warnings; `66` static routes) |
| Live Browser Verification (Farm Owner) | Desktop `1280×800` on `/dashboard/owner/sheds`, `/sheds/details`, `/devices`, `/devices/details`, `/production/batches` (`SmartFarms_test_db`) | Passed (`0` console errors, `0` HTTP 4xx/5xx errors; verified `No Controller Assigned`, shed-dropdown controller registration, duplicate shed disablement, connected equipment persistence across reload, and shed-first Batch Management with separated Current/Recent sections) |


---

## Team Management Modal & Controller Simulation Verification (`2026-12-21`)

| Check | Command / Target | Result |
| --- | --- | --- |
| Migration (`[X] 14`) | `npm run migration:run` on `SmartFarms_db` and `SmartFarms_test_db` | Passed (`ControllerModeAndSimulationState1765740014000` applied cleanly with `uq_sensor_nodes_controller_type_sim`) |
| Backend Build & Lint | `Set-Location SmartFarms\backend; npm run build; npm run lint` | Passed (`0` warnings, `0` errors across `114` files) |
| Backend PostgreSQL E2E | `Set-Location SmartFarms\backend; npm run test:e2e -- --runInBand` | Passed (`8` suites, `40` tests including `test/controller-simulation.e2e-spec.ts` verifying 4-sensor virtual provisioning, 10s simulated telemetry ingestion, Start/Stop simulation, physical controller `400` rejection, duplicate prevention, and RBAC/cross-farm isolation) |
| Python Edge Simulator Unit Tests | `Set-Location SmartFarms\edge; python -m unittest -v test_simulator.py` | Passed (`7/7` OK) |
| Frontend Lint & Build | `Set-Location SmartFarms\frontend; npm run lint; npm run build` | Passed (`0` errors, `0` warnings; `66` static routes) |
| Live Browser Verification (Farm Owner) | Desktop `1280×800` on `/dashboard/owner/team`, `/dashboard/owner/sheds`, `/dashboard/owner/devices`, `/dashboard/owner/devices/details`, `/dashboard/owner/sheds/details` (`SmartFarms_test_db`) | Passed (`0` console errors, `0` HTTP 4xx/5xx errors; verified `+ Add Team Member` modal inline red validation + creation + auto-refresh, Simulated 4-sensor controller registration, Start Simulation persisting live 4-sensor readings across reload and updating Shed Details dashboard, and Stop Simulation) |


---

## Team Management Role Filter & Worker Task Management Verification (`2026-12-21`)

| Check | Command / Target | Result |
| --- | --- | --- |
| Migration (`[X] 15`) | `npm run migration:run` on `SmartFarms_db` and `SmartFarms_test_db` | Passed (`WorkerTaskManagement1765740015000` applied cleanly) |
| Backend Build & Lint | `Set-Location SmartFarms\backend; npm run build; npm run lint` | Passed (`0` warnings, `0` errors across `123` files) |
| Backend Unit Tests | `Set-Location SmartFarms\backend; npm test -- --runInBand` | Passed (`14` suites, `61` tests including `src/tasks/task-schedule.spec.ts`) |
| Backend PostgreSQL E2E | `Set-Location SmartFarms\backend; npm run test:e2e -- --runInBand` | Passed (`9` suites, `41` tests including `test/worker-tasks.e2e-spec.ts` verifying Daily/Weekly/One-Time tasks, worker isolation, server-timestamped check/uncheck preserving history, recurring rollover, worker `403` edit denial, and cross-farm `404` isolation) |
| Frontend Lint & Build | `Set-Location SmartFarms\frontend; npm run lint; npm run build` | Passed (`0` errors, `0` warnings; `68` static routes including `/dashboard/{owner,manager}/team/tasks`) |
| Live Browser Verification (Farm Owner) | Desktop `1280×800` on `/dashboard/owner/team` and `/dashboard/owner/team/tasks` (`SmartFarms_test_db`) | Passed (`0` console errors, `0` HTTP 4xx/5xx errors; verified Role dropdown + Search combination, `Tasks` button on worker cards only, `+ Add Task` red inline validation, Daily/Weekly/One-Time creation, Priority filter & reset, Edit persistence across reload, and permanent Activity Log) |

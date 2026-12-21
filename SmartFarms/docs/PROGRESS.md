# Project Progress

Single source of truth for verified implementation status across **SmartFarms**.

Last verified: **2026-12-15**

---

## 1. Completed & Verified

| Area | Item | Verification Evidence |
| --- | --- | --- |
| Farm management | Farm and owner directories, owner assignments, shed registry, staffing and controllers | Chrome workflows on the test database, management API E2E suite and production builds |
| Repository | Active branch `main` preserved; legacy `Web ssms/` untouched; commits `2c42508`, `3aa55cb`, `0aa4aa9`, and `737fba4` published to `origin/main` | `git status -sb`, `git log -n 4 --oneline` |
| OWASP `scrypt` Upgrade | Upgraded default `PasswordHasherService` cost to OWASP minimum `N=131072` ($2^{17}$), `r=8`, `p=1`, `maxmem=256 MiB` (~304ms locally, backward-compatible with existing hashes) | Benchmark + 31 unit tests + 24 e2e tests passed |
| Local `superadmin` Account | Confirmed existing `superadmin` record in `SmartFarms_db` (`platform_role: SUPER_ADMIN`, `status: ACTIVE`, `must_change_password: true`) without recreating or requesting passwords | Read-only PostgreSQL metadata check |
| Frontend Auth & Session Layer | Implemented `/login`, `/change-password`, `AuthProvider`, `RequireAuth`, `HttpOnly` cookie Axios client, double-submit CSRF, Web Locks + `BroadcastChannel` single-flight cross-tab refresh, logout, logout-all, `403` (`/forbidden`), `404` (`/not-found`), and `/system-status`; zero `localStorage`/`sessionStorage` usage | `npm run lint`, `npm run build` (10 routes), static storage scan, and live browser E2E verification |
| Figma V5 Cache & Alignment | Extracted all 40 V5 frame IDs and exact V5 tokens (`#F3F6F3` canvas, `#FFFFFF` floating sidebar/cards, `#173D30` headings, `#24684D` CTA, `#DDEBDD` summary banner, pastel icon tiles, `Inter` font) via Figma MCP, cached in [FIGMA.md](./FIGMA.md), and aligned all auth screens, shell, and role dashboards | Figma MCP `get_metadata`, `use_figma`, `get_screenshot` (`8:2`, `8:3867`, `9:2`, `8:2181`) + frontend lint/build + browser screenshot verification |
| Role-Based Dashboards | Implemented `/dashboard/admin`, `/dashboard/owner` (live controller devices API), `/dashboard/manager`, and `/dashboard/worker` (verified on-site controller only, lighting preview only, no critical settings/financials, labeled demo data) | Verified in browser across Owner, Super Admin, Worker smartphone rejection (`403`), and cross-role `/forbidden` (`403`) |
| Backend Build, Lint & Tests | `nest build`, `oxlint --type-aware` (0 warnings, 0 errors across 49 files), Jest unit (7 suites, 31 tests), Jest e2e (3 suites, 25 tests against `SmartFarms_test_db`) | All passed with exit code `0` |
| Frontend Build & Lint | `eslint` and `next build` (Next.js 16.5.1 Turbopack + TypeScript) | All passed with exit code `0` for all management routes |

---

## 2. Remaining User Action

- **Interactive `superadmin` First-Login Password Rotation on `SmartFarms_db`**: Because `superadmin`'s password must not be requested in chat or recreated, automated browser testing verified the full login -> mandatory password change -> re-login -> dashboard -> `403` -> logout flow against `SmartFarms_test_db`. Both live servers are running against `SmartFarms_db` (`http://localhost:3000/login` -> `http://localhost:3001`) so you can sign into `superadmin` directly in your browser.

---

## 3. Pending Features & Separate Hardware Tasks

### Pending Application Features
- [ ] V5 pixel/layout refinement once Figma plugin or browser sign-in is connected.
- [ ] Remaining compulsory features and pilot evidence are tracked in [REQUIREMENTS_TRACEABILITY.md](./REQUIREMENTS_TRACEABILITY.md).
- [ ] Automated frontend unit/component test runner.

### Separate Hardware Integration Tasks (Not Implemented)
- [ ] Physical on-site controller relay actuation (switching real lights on/off) and experimental bench testbed closed-loop environmental control.
- [ ] Offline controller authentication and edge credential synchronization.

## Broiler production milestone, 2026-12-16

Implemented batch lifecycle and capacity controls, audited daily corrections, offline English/Urdu flock entry, live dashboard counts and eight production pages. Software verification passed. Field agreement, entry time and usability remain unmeasured. See [flock production](./FLOCK_PRODUCTION.md) and [test evidence](./TESTING.md).

## Batch costing milestone, 2026-12-16

Implemented the four expense categories, measured sales, chronological population checks, versioned corrections, owner review and finalization, dashboard totals and six responsive owner pages. The [costing guide](./BATCH_COSTING.md) records the assumptions. Partner-farm receipt reconciliation remains unmeasured under P3. Generator monitoring remains planned under P4.

## Environmental monitoring milestone, 2026-12-16

Implemented sensor registration, individual/bulk authenticated telemetry, durable simulator buffering, idempotency, late readings, timestamp checks, configurable anomaly detection, fault reviews, calibration pairs, reporting schedules, completeness and communication gaps. Eight monitoring pages and Owner/Manager summaries read PostgreSQL. Software verification and screenshots are recorded in [TESTING.md](./TESTING.md).

Physical instruments, reference calibration, four-week data collection and actual outage/fault research evaluation remain pending. See [IOT_TELEMETRY.md](./IOT_TELEMETRY.md) and [SENSOR_RELIABILITY.md](./SENSOR_RELIABILITY.md).

## Power and generator monitoring milestone, 2026-12-17

Implemented main electricity and generator current monitoring (`main_current`, `generator_current` on existing telemetry pipeline), configurable hysteresis/debounce outage & session detection (never treating missing telemetry as a confirmed outage), manual hour-meter comparisons, Owner-only actual diesel logging and multi-batch costing allocation (`single_batch`, `equal_split`, `bird_count_weighted`, `custom_percentage` with unique `diesel_ref` duplicate prevention), Python simulator `power-scenario` + evaluation CLI extensions, six Figma V5 pages (`/power/{overview,outages,generator,runtime,diesel,analytics}`), and Owner/Manager dashboard summaries. Verified via unit, PostgreSQL E2E, Python, and desktop/mobile Playwright browser tests (`TESTING.md`). Physical current clamps and partner-farm P4 validation remain unmeasured. See [POWER_MONITORING.md](./POWER_MONITORING.md).

## Heat-stress risk & environmental forecasting milestone (C2), 2026-12-17

Recovered `AI & datasets/S1_Dataset.csv` (read-only), implemented poultry-specific broiler THI (Tao & Xin 2003), age/breed targets, configurable hysteresis, advisory ventilation recommendations, outside weather integration with graceful unavailability, Python stdlib Ridge forecasting pipeline (`SmartFarms/ai/`, `temp-ridge-v1` trained on strict chronological splits with graceful persistence-baseline fallback), deduplicated `risk_events` for C3, six Figma V5 `/heat-stress/*` pages, and Owner/Manager dashboard summaries. Verified via unit, PostgreSQL E2E, Python AI, and desktop/mobile Playwright browser tests (`TESTING.md`). Partner-farm C2 field targets remain unmeasured. See [HEAT_STRESS_ENGINE.md](./HEAT_STRESS_ENGINE.md), [AI_MODEL_INTEGRATION.md](./AI_MODEL_INTEGRATION.md), and [FORECAST_EVALUATION.md](./FORECAST_EVALUATION.md).


---

## Milestone 10 — Intelligent Alerts, Escalation & Daily Urdu WhatsApp Summary (C3 + P2) — Completed (`2026-12-17`)

- Added additive migration `AlertsNotificationsAndUrduSummary1765740011000` (`[X] 11`) creating 9 tables (`alerts`, `alert_events`, `alert_actions`, `alert_policies`, `notification_preferences`, `notification_deliveries`, `notification_audit_logs`, `daily_urdu_summary_configs`, `daily_urdu_summaries`).
- Implemented `AlertsModule` (`alert-engine.ts`, `notification-provider.ts`, `alerts.service.ts`, `urdu-summary.service.ts`, `alerts.controller.ts`) with unattended background scanning, grouping/deduplication/cooldown, persisted Manager-to-Owner escalation, durable retry queue with restart recovery, HMAC-SHA256 delivery/read webhooks, mock/live provider adapters, `c5-camera-alert-v1` contract, and Owner-only Daily Urdu WhatsApp Summary (`Asia/Karachi` default).
- Implemented 9 Figma V5 frontend routes (`/alerts/{center,priority,details,history,escalation,preferences,deliveries,urdu-summary,whatsapp-settings}`) and connected the `AppShell` header notification bell to live database-backed alerts.
- Added `SmartFarms/edge/evaluate_alerts.py` + unit tests, `src/alerts/alert-engine.spec.ts`, `test/alerts-urdu.e2e-spec.ts`, and Playwright browser verification (`--alerts`).
- Verified: backend build & `oxlint` (`0` warnings/errors across `103` files), `13` unit suites (`55` tests), `4` PostgreSQL E2E suites (`33` tests), Python alert evaluation tests, frontend `eslint` & `next build` (`61` static routes), and desktop + `390×844` mobile browser workflows.


---

## Milestone 11 — Overview Redesign, Navigation & Filtering Improvements — Completed (`2026-12-20`)

- **Backend (`SmartFarms/backend/src/management/overview.{service,controller}.ts`)**: Added `GET /api/v1/overview/summary`, `GET /api/v1/overview/team`, and `GET /api/v1/search` with strict RBAC enforcement, 4-scenario Farm/Shed filtering (`All+All`, `Farm+All`, `Farm+Shed`, `All+Shed`), distinct multi-farm team counting, and verified connectivity rules (`controller_devices.last_seen_at` within 15 minutes + `sensor_nodes.last_communication_at` within `interval_seconds * silentIntervals`). Zero database schema changes or migrations required.
- **Sidebar & Navigation (`navigation.ts`, `app-shell.tsx`)**: Placed `Overview` at the top of the sidebar for all roles, grouped items by operational priority (`Overview`, `Farm Operations`, `Management`, `General`) with expandable submenus, enforced role boundaries, and marked unfinished `Camera Monitoring` as disabled (`Planned`).
- **Global Filters & Overview (`scope-provider.tsx`, `overview-dashboard.tsx`)**: Added shared URL/session-synchronized Farm and Shed dropdown filters (defaulting to `All Farms` + `All Sheds`, auto-resetting Shed on Farm change), six clickable DB-backed summary cards (`Total Farms`, `Total Sheds`, `Active Sheds`, `Active Batches`, `Team Members`, `Connected Devices`), concise `Priority Alerts`, and `Current Farm Conditions`.
- **Global Search & Card Views (`global-search.tsx`, `farm-workspace.tsx`, `platform.tsx`)**: Implemented authorized header Global Search and upgraded Farms (`/dashboard/{owner,manager}/farms`), Sheds, Team Management, Devices & Controllers, and Super Admin directories to responsive card layouts.
- **Verified**: Backend `nest build` & `oxlint` (`0` warnings/errors across `105` files), `13` unit suites (`55` tests), `5` PostgreSQL E2E suites (`35` tests on `SmartFarms_test_db`, including `test/overview-search.e2e-spec.ts`), frontend `eslint` (`0` errors/warnings) & `next build` (`63` static routes), and live desktop (`1280×800`) + mobile (`390×844`) browser verification across Super Admin, Farm Owner, and Farm Manager (`0` console errors, `0` HTTP 4xx/5xx errors).


---

## Milestone 12 — Super Admin Farm Owner Capacity, Intelligent Assignment & Quick Create Modal — Completed (`2026-12-20`)

- Applied additive migration `AddFarmMaxOwners1765740012000` (`[X] 12`) to `SmartFarms_db` and `SmartFarms_test_db`.
- Implemented `FOR UPDATE` transaction-safe owner capacity enforcement, leading-zero-preserving unique farm codes, owner farm reassignment with slot release, and red inline validation across Create Farm, Edit Farm, and `+ Create New Farm` popup modal.
- Verified: backend build & `oxlint` (`0` warnings, `0` errors across `108` files), `6` PostgreSQL E2E suites (`37` tests including `test/farm-owner-capacity.e2e-spec.ts`), frontend `eslint` & `next build` (`63` routes), and live Super Admin browser verification (`0` console errors, `0` HTTP 4xx/5xx errors).


---

## Milestone 13 — Shed, Controller, Connected Devices & Shed-First Batch Management — Completed (`2026-12-21`)

- Applied additive migration `ShedControllerAndEquipmentDevices1765740013000` (`[X] 13`) to `SmartFarms_db` and `SmartFarms_test_db`.
- Implemented shed-bound controller registration (shed dropdown, auto-generated display name, DB-enforced uniqueness), Controller Details with connected equipment devices, dedicated Shed Details pages (`/dashboard/{owner,manager}/sheds/details`), and shed-first Batch Management (`/production/batches`) with overall PKR financial summary bar and separated Current/Recent shed batch views.
- Verified: backend build & `oxlint` (`0` warnings/errors across `110` files), `7` PostgreSQL E2E suites (`39` tests including `test/shed-controller-batch.e2e-spec.ts`), frontend `eslint` & `next build` (`66` static routes), and live Owner browser E2E (`0` console errors, `0` HTTP 4xx/5xx errors).


---

## Milestone 14 — Team Management Modal & Controller Simulation — Completed (`2026-12-21`)

- Applied additive migration `ControllerModeAndSimulationState1765740014000` (`[X] 14`) to `SmartFarms_db` and `SmartFarms_test_db`.
- Replaced the permanently visible Add Team Member form with `+ Add Team Member` modal (`AddTeamMemberModal`) and compact Farm/Status filter bar.
- Added Physical vs Simulated controller registration with automatic 4-sensor virtual provisioning (`Temperature`, `Humidity`, `Ammonia`, `CO₂`), Start/Stop 10-second telemetry simulation (`SimulationController`/`SimulationService`) stored in PostgreSQL with `source = 'simulator'`, clear separation of Environmental Sensors vs Controllable Equipment, and strict separation preventing simulated commands on physical controllers.
- Verified: backend build & `oxlint` (`0` warnings/errors across `114` files), `8` PostgreSQL E2E suites (`40` tests including `test/controller-simulation.e2e-spec.ts`), Python Edge Simulator unit tests (`7/7`), frontend `eslint` & `next build` (`66` static routes), and live Owner browser E2E (`0` console errors, `0` HTTP 4xx/5xx errors). Physical ESP32 hardware integration remains unverified until physical hardware testing is performed.


---

## Milestone 15 — Team Management Role Filter & Worker Task Management — Completed (`2026-12-21`)

- Applied additive migration `WorkerTaskManagement1765740015000` (`[X] 15`) to `SmartFarms_db` and `SmartFarms_test_db`.
- Added Role dropdown filtering alongside Search, Farm Assignment, and Status in Team Management, plus a `Tasks` button on every worker card.
- Built `TasksModule` (Daily/Weekly-Monday/One-Time recurring schedule engine in `Asia/Karachi`, restart-safe unique occurrences, permanent check/uncheck activity logs, worker edit prohibition, cross-farm isolation), Owner/Manager Worker Tasks pages (`/dashboard/{owner,manager}/team/tasks`) with `+ Add Task` / Edit modal, and worker-side `My Tasks` tab on `/dashboard/worker`.
- Verified: backend build & `oxlint` (`0` warnings/errors across `123` files), `14` unit suites (`61` tests), `9` PostgreSQL E2E suites (`41` tests including `test/worker-tasks.e2e-spec.ts`), frontend `eslint` & `next build` (`68` static routes), and live Owner browser E2E (`0` console errors, `0` HTTP 4xx/5xx errors).

# Database Documentation

This document records the verified PostgreSQL and TypeORM configuration, implemented entities, and applied migrations for **SmartFarms**.

> **Security Rule**: Never place database passwords, JWT secrets, device keys, or `.env` values in this document.

---

## 1. Verified Configuration

| Property | Value / Setting | Source |
| --- | --- | --- |
| Database Engine | PostgreSQL `19.0` | Local verification |
| Development Database | `SmartFarms_db` | `SmartFarms/backend/.env.example` |
| Separate Test Database | `SmartFarms_test_db` (`TEST_DB_NAME`) | `SmartFarms/backend/test/auth-rbac.e2e-spec.ts` |
| ORM | TypeORM `^1.1.4` (`@nestjs/typeorm` `^12.0.3`) | `SmartFarms/backend/package.json` |
| Driver | `pg` `^8.23.1` | `SmartFarms/backend/package.json` |
| Shared Config Factory | `createBasePostgresOptions`, `createTypeOrmModuleOptions`, `createDataSourceOptions` | `SmartFarms/backend/src/database/database.config.ts` |
| CLI DataSource | `AppDataSource` (loads `.env` via `dotenv` with `quiet: true`) | `SmartFarms/backend/src/database/data-source.ts` |
| `autoLoadEntities` | `true` (NestJS runtime) | `SmartFarms/backend/src/database/database.config.ts` |
| `synchronize` | `false` (enforced for both app and CLI) | `SmartFarms/backend/src/database/database.config.ts` |
| `dropSchema` | `false` (enforced for both app and CLI) | `SmartFarms/backend/src/database/database.config.ts` |
| `connectTimeoutMS` | `5000` | `SmartFarms/backend/src/database/database.config.ts` |
| `migrationsTableName` | `typeorm_migrations` | `SmartFarms/backend/src/database/database.config.ts` |

### Required Environment Variables (Names Only)
Configured in local `SmartFarms/backend/.env` (Git-ignored) and documented as non-secret placeholders in `SmartFarms/backend/.env.example`:
- Database: `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME`, `TEST_DB_NAME`
- Auth & HTTP: `PORT`, `CORS_ORIGIN`, `JWT_ACCESS_SECRET` (>= 32 bytes), `JWT_ISSUER`, `JWT_AUDIENCE`, `COOKIE_SECURE`, `COOKIE_SAME_SITE`
- Development Admin Bootstrap (`npm run bootstrap:admin`): `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_USERNAME`, `BOOTSTRAP_ADMIN_FULL_NAME`, `BOOTSTRAP_ADMIN_PASSWORD`

---

## 2. Migrations Setup & Applied Status

- **Status**: **Completed & Applied to Local `SmartFarms_db`** (`2026-12-14`)
- **Commands (`SmartFarms/backend`)**:
  - `npm run typeorm` — Direct `typeorm-ts-node-commonjs` CLI entrypoint
  - `npm run migration:create -- src/database/migrations/<MigrationName>` — Create an empty migration file
  - `npm run migration:generate -- src/database/migrations/<MigrationName>` — Generate a migration from entity diff
  - `npm run migration:run` — Execute pending migrations
  - `npm run migration:show` — Check applied and pending migration status
  - `npm run migration:revert` — Roll back the last executed migration
  - `npm run bootstrap:admin` — Idempotently create initial Super Admin from `BOOTSTRAP_ADMIN_*` env vars (`must_change_password = true`)

### Applied Migrations (`npm run migration:show` Verified)
1. `[X] 1 CreateUsersTable1765740001000` — `platform_role_enum`, `user_status_enum`, `users`, `IDX_users_status`
2. `[X] 2 CreateFarmsAndMembershipsTables1765740002000` — `farm_role_enum`, `farms`, `IDX_farms_is_active`, `farm_memberships`, `UQ_farm_memberships_user_farm`, membership indexes
3. `[X] 3 CreateControllerDevicesTable1765740003000` — `controller_device_type_enum`, `controller_devices`, `UQ_controller_devices_identifier`, `IDX_controller_devices_farm_active`
4. `[X] 4 CreateAuthSessionsTable1765740004000` — `auth_channel_enum`, `auth_sessions`, `UQ_auth_sessions_refresh_token_hash`, user/family/expiry/device indexes

---

## 3. Implemented Entities (`SmartFarms/backend/src/database/entities/`)

1. **`users`** (`user.entity.ts`)
   - `id` (`uuid` PK, `gen_random_uuid()`), `email` (`varchar(255)`, unique, nullable), `username` (`varchar(100)`, unique, not null), `full_name` (`varchar(150)`), `password_hash` (`text`, `select: false`), `platform_role` (`SUPER_ADMIN` | `NONE`), `status` (`ACTIVE` | `SUSPENDED` | `DEACTIVATED`), `token_version` (`integer`, default `1`), `must_change_password` (`boolean`, default `false`), `created_at`, `updated_at` (`timestamptz`).
2. **`farms`** (`farm.entity.ts`)
   - `id` (`uuid` PK), `name` (`varchar(150)`), `code` (`varchar(64)`, unique), `is_experimental_testbed` (`boolean`, default `false`), `is_active` (`boolean`, default `true`), `created_at`, `updated_at` (`timestamptz`).
3. **`farm_memberships`** (`farm-membership.entity.ts`)
   - `id` (`uuid` PK), `user_id` (`uuid` FK -> `users.id` CASCADE), `farm_id` (`uuid` FK -> `farms.id` CASCADE), `role` (`FARM_OWNER` | `FARM_MANAGER` | `FARM_WORKER`), `is_active` (`boolean`, default `true`), `assigned_by_user_id` (`uuid` FK -> `users.id` SET NULL), `created_at`, `updated_at` (`timestamptz`), unique `(user_id, farm_id)`.
4. **`controller_devices`** (`controller-device.entity.ts`)
   - `id` (`uuid` PK), `farm_id` (`uuid` FK -> `farms.id` CASCADE), `device_identifier` (`varchar(128)`, unique), `name` (`varchar(150)`), `device_type` (`ON_SITE_CONTROLLER` | `BENCH_TESTBED_CONTROLLER`), `secret_hash` (`varchar(128)`, `select: false`, SHA-256 hex only), `is_active` (`boolean`, default `true`), `revoked_at`, `last_seen_at`, `created_by_user_id` (`uuid` FK -> `users.id` SET NULL), `created_at`, `updated_at` (`timestamptz`).
5. **`auth_sessions`** (`auth-session.entity.ts`)
   - `id` (`uuid` PK), `user_id` (`uuid` FK -> `users.id` CASCADE), `device_id` (`uuid` FK -> `controller_devices.id` SET NULL), `farm_id` (`uuid` FK -> `farms.id` SET NULL), `family_id` (`uuid`), `refresh_token_hash` (`varchar(128)`, unique, `select: false`, SHA-256 hex only), `channel` (`SMARTPHONE` | `ON_SITE_CONTROLLER`), `expires_at`, `revoked_at`, `replaced_by_session_id`, `last_used_at`, `created_at`, `updated_at` (`timestamptz`).

---

## 4. Pending Business Domain Entities (`Pending Confirmation`)

- All non-auth business domain tables (beyond the 5 auth/farm-isolation entities above) remain **Pending Confirmation**.

## Shed registry

Migration `CreateSheds1765740005000` adds `sheds` with a UUID primary key, farm foreign key, name (150 characters), active flag and unique (farm_id, name). The forward migration adds one table and leaves existing account and farm rows intact. Applied on the development and test databases on 2026-12-15.

## Production migration

`FlockProduction1765740006000` adds nullable bird capacity to sheds and creates flock_batches, flock_records, flock_history and growth_standards. A partial unique index enforces one active placement per shed. Record dates are unique per batch. History stores before/after snapshots, actor, request key and fingerprint in the mutation transaction. Capacity remains unset for inherited sheds until entered by an owner. The migration seeds only published reference weights.

## BatchCosting1765740007000

A composite key on flock_batches(id, farm_id) anchors the farm and batch association of batch_finance_entries. Each entry stores an expense or sale, calendar day, PKR amount and optional rate as numeric(16,2), optional quantity or measured kg as numeric(16,3), birds sold, category, notes, recorder, timestamps and version. Checks enforce each entry type. A batch/day index supports lookups and the unique (farm_id, diesel_ref) pair protects linked diesel events across batches.

Batch_finance_history stores the event, actor, time, request fingerprint, UUID key and JSONB snapshots. The unique batch/key pair supports safe retries. Batch_finance_closures contains one owner and closure timestamp per finalized batch. Reopening removes that lock and preserves the audit events.

## SensorTelemetry1765740008000

The forward migration creates sensor_nodes, sensor_schedules, sensor_readings, sensor_faults, sensor_fault_reviews, sensor_outages and sensor_calibrations. It changes no existing account, farm, flock or financial records.

Nodes link to farms, sheds and registered controllers. Readings use composite node/UUID primary keys, unique node/sequence constraints and a node/measurement-time index. Values are double precision measurements, and timestamps retain timezones. Policies are JSONB snapshots. Unique partial indexes allow one open silent fault and one open outage per node. Calibration request IDs prevent duplicate submission. The migration was applied to SmartFarms_db and SmartFarms_test_db.

## PowerGeneratorMonitoring1765740009000

Extends `sensor_nodes.type` check to include `main_current` and `generator_current` (amperes) and creates `power_configs`, `electricity_outages`, `generator_sessions`, `generator_hour_meters`, `diesel_consumption_logs`, and `diesel_batch_allocations`. `diesel_batch_allocations` links allocated actual diesel receipts to `batch_finance_entries` with `UNIQUE(farm_id, diesel_ref)` and `UNIQUE(diesel_log_id, batch_id)` to prevent duplicate financial entries. Applied cleanly to `SmartFarms_db` and `SmartFarms_test_db` (`[X] 9`) without altering existing account, farm, flock, or financial records.

## HeatStressAndForecasting1765740010000

Creates `heat_stress_configs`, `weather_observations`, `shed_risk_assessments`, `temperature_forecasts`, and `risk_events` (with `UNIQUE(dedup_key)` duplicate event prevention ready for C3 alerting). Applied cleanly to `SmartFarms_db` and `SmartFarms_test_db` (`[X] 10`) without altering existing records.


---

## Migration 11 — Alerts, Notifications & Daily Urdu Summary (`1765740011000-AlertsNotificationsAndUrduSummary.ts`)

Applied cleanly on `SmartFarms_db` and `SmartFarms_test_db` (`[X] 11`):

- `alerts`: Farm/shed/batch-scoped alerts (`Low|Medium|High|Critical`, `Open|Acknowledged|Resolved`), `dedup_key`, `occurrence_count`, escalation due/escalated/cancelled timestamps, source & simulation provenance.
- `alert_events`: Immutable raw event log preserving original event history when repeated alerts are grouped.
- `alert_actions`: Lifecycle audit trail (`created`, `grouped`, `acknowledged`, `resolved`, `escalated`, `farm_action_logged`).
- `alert_policies`: Per-farm grouping window, cooldown, and priority-based Manager-to-Owner escalation intervals.
- `notification_preferences`: Per-user per-farm E.164 phone, verification, channel toggles, minimum priority, consent, and opt-out timestamp.
- `notification_deliveries`: Persistent outbound queue with `UNIQUE(idempotency_key)`, retry backoff (`attempt_count`, `next_retry_at`, `failure_history`), provider message IDs, mock provenance, and `sent_at`/`delivered_at`/`read_at` timestamps.
- `notification_audit_logs`: Audit trail for changes to escalation, preference, and Urdu summary settings.
- `daily_urdu_summary_configs`: Per-farm Owner daily Urdu summary schedule (`HH:MM`, default `Asia/Karachi`), verified phone, consent, and WhatsApp template name.
- `daily_urdu_summaries`: Generated Urdu daily reports with partial unique index `uq_daily_urdu_summary_scheduled(farm_id, report_date) WHERE is_test = false` preventing duplicate scheduled daily sends.


---

## Farm Owner Capacity Column (`2026-12-20`)

- **Migration `[X] 12 AddFarmMaxOwners1765740012000`**: Added `farms.max_owners integer NOT NULL DEFAULT 1 CHECK (max_owners >= 1)` and safely backfilled existing farms to `GREATEST(1, active_owner_count)`. `farms.code` remains `varchar(64) UNIQUE` to preserve leading zeros (e.g., `"001"`). Existing `Farm -> Multiple Sheds` relationships are untouched.


---

## Shed-Controller Binding & Connected Equipment Devices (`2026-12-21`)

- **Migration `[X] 13 ShedControllerAndEquipmentDevices1765740013000`**:
  - Added `controller_devices.shed_id uuid REFERENCES sheds(id) ON DELETE SET NULL` and partial unique index `uq_controller_devices_active_shed` (`WHERE shed_id IS NOT NULL AND is_active = true AND revoked_at IS NULL`) enforcing at most one active controller per shed at the database level.
  - Added `controller_equipment_devices` table (`ventilation_fan`, `light`, `heater`, `cooling_pad`, `air_inlet`) linked to `farms`, `controller_devices`, and `sheds` with `is_on`, `activity_status`, `control_mode`, and `communication_status`.
- **14 — `ControllerModeAndSimulationState1765740014000` (`2026-12-21`)**:
  - Added `controller_mode` (`varchar(16) NOT NULL DEFAULT 'physical' CHECK (controller_mode IN ('physical', 'simulated'))`), `simulation_running` (`boolean NOT NULL DEFAULT false`), `simulation_started_at` (`timestamptz`), and `simulation_last_reading_at` (`timestamptz`) to `controller_devices`.
  - Added partial unique index `uq_sensor_nodes_controller_type_sim` on `sensor_nodes(controller_id, type) WHERE source = 'simulator' AND identifier LIKE 'sim\_%'` to prevent duplicate auto-provisioned virtual sensors per simulated controller.
- **15 — `WorkerTaskManagement1765740015000` (`2026-12-21`)**:
  - Added `worker_tasks` (farm/shed/worker-scoped task definitions with `frequency` `'daily'|'weekly'|'one_time'`, `priority` `'low'|'medium'|'high'`, `start_date`, `scheduled_time`, `due_date`, `timezone` `'Asia/Karachi'`, `is_active`).
  - Added `worker_task_occurrences` with `UNIQUE (task_id, cycle_key)` (`uq_worker_task_occurrences_task_cycle`) to store independent recurring/one-time cycles with server-generated `completed_at`.
  - Added `worker_task_activity_logs` for permanent audit/completion history (`created`, `updated`, `deactivated`, `reactivated`, `checked`, `unchecked`).

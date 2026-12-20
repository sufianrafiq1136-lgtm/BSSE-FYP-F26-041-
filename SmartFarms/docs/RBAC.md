# Role-Based Access Control (RBAC) & Authentication

This document records the **implemented and verified** backend RBAC model and clearly separates implemented controls from pending domain endpoints and hardware tasks.

---

## 1. Confirmed & Implemented Roles

1. **Super Admin** (`users.platform_role = 'SUPER_ADMIN'`)
2. **Farm Owner** (`farm_memberships.role = 'FARM_OWNER'`)
3. **Farm Manager** (`farm_memberships.role = 'FARM_MANAGER'`)
4. **Farm Worker** (`farm_memberships.role = 'FARM_WORKER'`)

All authorization rules are enforced on the backend via guards and permission policies in `SmartFarms/backend/src/auth/`.

---

## 2. Implemented Permission & Channel Matrix

| Capability / Permission | Super Admin | Farm Owner | Farm Manager | Farm Worker | Enforcement Status |
| --- | --- | --- | --- | --- | --- |
| Smartphone / Browser Channel (`HttpOnly` cookies + CSRF) | Allowed | Allowed | Allowed | **Denied (`403`)** | Implemented & Tested |
| Verified On-Site Controller Channel (`Bearer` + `X-Device-Id` / `X-Device-Key`) | N/A (Platform role) | Allowed (Assigned Farm) | Allowed (Assigned Farm) | **Allowed (Required)** | Implemented & Tested |
| Platform Accounts & Farm Registration (`platform:accounts:manage`, `platform:farms:manage`) | Allowed | Denied (`403`) | Denied (`403`) | Denied (`403`) | Guards Implemented & Tested; CRUD endpoints planned |
| Private Farm Operational & Financial Routes (without farm membership) | **Denied (`404`)** | Own Farms Only (`404` cross-farm) | Assigned Farms Only (`404` cross-farm) | Assigned Controller Farm Only (`404` cross-farm) | Implemented & Tested |
| Manage Owned Farm (`farm:manage`) | Denied (`404`) | Allowed | Denied (`403`) | Denied (`403`) | Policy & Guards Implemented |
| Assign Farm Managers (`farm:members:manage_managers`) | Denied (`404`) | Allowed | Denied (`403`) | Denied (`403`) | Policy (`canAssignFarmRole`) Unit Tested |
| Assign Farm Workers (`farm:members:manage_workers`) | Denied (`404`) | Allowed | Allowed | Denied (`403`) | Policy (`canAssignFarmRole`) Unit Tested |
| Transfer / Assign Owner Role | Denied | Denied | Denied | Denied | Blocked by `canAssignFarmRole` (Unit Tested) |
| Register / Rotate / Revoke Controller Devices (`farm:devices:manage`) | Denied (`404`) | **Allowed** | Denied (`403`) | Denied (`403`) | Endpoints Implemented & E2E Tested |
| Owner-Only Financial Reports (`farm:financials:read`) | Denied (`404`) | **Allowed** | Denied (`403`) | Denied (`403`) | Owner costing and reporting implemented and tested |
| Manage Farm Operations / Batches / Alerts (`farm:operations:manage`) | Denied (`404`) | Allowed | Allowed | Denied (`403`) | Policy & Guards Implemented; domain endpoints planned |
| Authorized Environmental Settings (`environment:settings:manage`) | Denied (`404`) | Allowed | Allowed | **Denied (`403`)** | Guards Implemented & E2E Tested; domain endpoints planned |
| Closed-Loop Environmental Control (`environment:closed_loop:control` + `@RequireTestbed()`) | Denied (`404`) | **Testbed Only** (`403` on prod farms) | **Testbed Only** (`403` on prod farms) | **Denied (`403`)** | Guards Implemented & E2E Tested; physical loop is Hardware Pending |
| Switch Lights On / Off (`lighting:control`) | Denied (`404`) | Allowed | Allowed | **Allowed (Controller Only)** | Guards Implemented & E2E Tested; physical relay is Hardware Pending |

---

## 3. Implemented Backend Guard Pipeline (`SmartFarms/backend/src/auth/guards/`)

1. **`JwtAuthGuard` (Global `APP_GUARD`)**:
   - Fail-closed by default; only `@Public()` routes (`GET /health`, `GET /`, login, controller login, refresh) bypass JWT auth.
   - Verifies `HS256`, `issuer`, `audience`, and `exp`.
   - Enforces transport binding (`SMARTPHONE` -> `HttpOnly` cookie; `ON_SITE_CONTROLLER` -> `Bearer` + verified `X-Device-Id`/`X-Device-Key`).
   - Revalidates live PostgreSQL state on every request: `users.status === 'ACTIVE'`, `users.token_version === payload.sv`, active unrevoked `auth_sessions`, active `controller_devices`, and active `farm_memberships`.
   - Enforces `must_change_password`: blocks all protected routes (`403`) except `@AllowPasswordChangeRequired()` (`/auth/me`, `/auth/password`, `/auth/logout`, `/auth/logout-all`).
2. **`CsrfGuard`**:
   - Protects cookie-authenticated state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) via double-submit cookie verification (`sf_csrf_token` cookie vs `X-CSRF-Token` header using `timingSafeEqual`) and `Origin` header validation against `CORS_ORIGIN`.
   - Bypassed for `Bearer`-authenticated controller requests and safe methods (`GET`, `HEAD`, `OPTIONS`).
3. **`DeviceAuthGuard`**:
   - Cryptographically verifies `X-Device-Id` + `X-Device-Key` against SHA-256 `controller_devices.secret_hash` and confirms `is_active = true`, `revoked_at IS NULL`, and parent `farm.is_active = true`.
   - Never trusts client-supplied user-agent or spoofable channel headers.
4. **`FarmScopeGuard`**:
   - Validates `:farmId` UUID, verifies active farm and active membership (plus controller-bound `farmId` match on controller sessions).
   - Returns **`404 Not Found`** for unauthorized cross-farm access (preventing farm ID enumeration).
5. **`RbacGuard`**:
   - Enforces `@PlatformAdminOnly()`, `@AllowedChannels()`, `@Roles()`, `@RequirePermissions()`, and `@RequireTestbed()`.

---

## 4. Remaining / Deferred Items

- Frontend authentication screens and role-based UI views (**Pending Figma V5 review**).
- Domain endpoints for alerts, environmental thresholds and lighting actuation (**Pending domain confirmation**).
- Physical on-site controller relay/sensor integration and offline controller authentication (**Hardware Integration Pending**).

## Implemented management permissions

Super Admin manages farm registrations, owner assignments and owner account status. Platform administration does not grant access to shed or staff records. A Farm Owner can edit sheds, manage worker and manager assignments and administer controllers within the selected farm. A Farm Manager can read sheds and manage worker assignments there. The existing on-site controller restriction applies to Farm Workers.

## Production access

Owners and managers use their assigned active farm membership to create batches, change lifecycle and maintain daily entries. Owners set shed capacity. Worker controller permissions exclude production management. Platform administration alone grants no production access. Queued writes must also match the current account ID and pass the normal farm guard.

## Financial operations

Only an active Farm Owner in the requested farm may list financial summaries, view entries or history, add or correct expenses and sales, finalize results or reopen them. A Farm Manager or Farm Worker membership grants no financial privileges. Platform status alone grants none. A user's ownership of one farm does not confer financial rights on other farms. Operational batch counts account for birds sold while excluding sale amounts, prices, financial histories and expense records.

## Environmental monitoring

Owners and Managers can read monitoring data, configure reporting and anomaly policies, record calibration pairs and review faults in their assigned farms. Only Owners register sensor nodes. Workers have no environmental mutation or read endpoints in this milestone. Platform status alone grants no access.

Machine ingestion uses the existing DeviceAuthGuard. It does not grant a human session or financial access. An upload can address only sensors assigned to the authenticated controller and farm, and its source must match the registered source. Device key rotation, revocation and farm suspension invalidate ingestion credentials through the existing verification service.


---

## Alerts & Daily Urdu Summary Permissions (C3 + P2)

- **Farm Owner**: Full access to farm alerts, acknowledge/resolve, escalation policy configuration (`PATCH /policy`), personal notification preferences, delivery history, notification audit logs, and all Daily Urdu WhatsApp Summary endpoints/pages.
- **Farm Manager**: View, scan, acknowledge, and resolve farm alerts; manage personal notification preferences; view delivery history and escalation policy (read-only). Denied (`403`) from modifying farm escalation policies, viewing audit logs, or accessing Owner-only Daily Urdu Summary routes.
- **Farm Worker**: No smartphone alert or summary access (restricted to verified on-site controller lighting).
- **Super Admin**: No unrestricted access to private farm alert content or summaries (`404`).


---

## Overview Aggregation & Global Search Authorization (`2026-12-20`)

- **Farm Owner**: Full overview aggregation across owned farms and sheds, including verified `controller_devices` and `sensor_nodes` connectivity counts, Farms/Sheds/Team/Devices cards, Batch & Finance sidebar access, and authorized Global Search.
- **Farm Manager**: Overview aggregation across assigned farms and sheds; `controller_devices` counts and management actions are excluded (`0` controllers counted; sensor nodes included); `Batch & Finance` and `Devices & Controllers` are omitted from the sidebar and blocked on backend endpoints.
- **Super Admin**: Blocked (`403`) from `/api/v1/overview/summary`; Global Search returns only platform `farms` and `owners` (never sheds, batches, devices, or alerts).
- **Farm Worker**: Denied smartphone access to overview and global search endpoints; restricted to verified on-site controller workspace.

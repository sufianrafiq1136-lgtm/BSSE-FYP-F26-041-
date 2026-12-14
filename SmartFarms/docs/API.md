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

- Platform admin account/farm CRUD endpoints, farm membership assignment endpoints, operational endpoints (batches, alerts, environmental settings, lighting control, financial reports), pagination conventions, and OpenAPI/Swagger setup remain **Planned / Pending Confirmation**.

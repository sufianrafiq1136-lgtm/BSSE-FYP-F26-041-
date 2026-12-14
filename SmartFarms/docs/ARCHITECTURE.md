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
  - `crypto/password-hasher.service.ts` — Built-in async Node.js `scrypt` (`N=32768`, `r=8`, `p=1`, unique random 16-byte salts, `timingSafeEqual`, dummy-hash verification, bounded hash parameter validation).
  - `crypto/token-hash.util.ts` — High-entropy secret generation and SHA-256 constant-time hash comparison.
  - `services/auth.service.ts` — Smartphone cookie login, controller Bearer login, atomic row-locked (`SELECT ... FOR UPDATE`) refresh token rotation + reuse detection/family revocation, logout, logout-all, profile (`/me`), password change, and active-farm membership filtering.
  - `services/device-auth.service.ts` — Cryptographic controller credential verification, provisioning, key rotation, and revocation.
  - `guards/` — Global `JwtAuthGuard` (revalidates live DB user/session/device/active-farm membership state and `must_change_password`), `CsrfGuard` (double-submit cookie + Origin/Referer check, rejects mixed cookie+Bearer transport), `DeviceAuthGuard`, `FarmScopeGuard` (`404` cross-farm isolation), `RbacGuard` (`@PlatformAdminOnly`, `@Roles`, `@RequirePermissions`, `@AllowedChannels`, `@RequireTestbed`).
  - `ThrottlerModule` — Rate limiting on `/api/v1/auth/*` (`10/60s` on credential/mutation routes, `60/60s` on `GET /api/v1/auth/me`).
  - HTTP hardening (`src/common/app.config.ts`, `src/auth/auth.config.ts`) — Disables `X-Powered-By`, rejects placeholder/short JWT secrets, enforces `COOKIE_SECURE=true` in production, rejects `SameSite=none` without `Secure`, and rejects wildcard `CORS_ORIGIN=*`.

---

## 3. Frontend Architecture (`SmartFarms/frontend`) — Verified Foundation & Planned Auth Integration

- Next.js `16.5.1` (App Router, Turbopack), React `19.3.1`, TypeScript, Tailwind CSS `4.3.3`, TanStack Query `5`, Axios, Zod `4`, React Hook Form, Lucide React, Recharts.
- Currently renders only the verified development connection status page (`src/app/page.tsx`) checking root `GET /health`.
- **Planned Frontend Auth Integration (Pending Figma V5 Designs — Not Yet Implemented)**:
  - **Cookie & CSRF Transport (`src/lib/api.ts`, `src/lib/csrf.ts`)**: Enable `withCredentials: true` on the Axios client; read non-HttpOnly `sf_csrf_token` cookie and send `X-CSRF-Token` on `POST`/`PUT`/`PATCH`/`DELETE`; never store JWTs or refresh tokens in `localStorage` or `sessionStorage`; never embed controller credentials in frontend code.
  - **Single-Flight Auto-Refresh**: Queue concurrent `401` responses behind one shared in-flight `POST /api/v1/auth/refresh` promise so parallel requests never collide with backend refresh-token reuse detection; clear client state and redirect to `/login` if refresh fails.
  - **Auth Service & Provider (`src/services/auth.ts`, `src/providers/auth-provider.tsx`)**: Zod-validated wrappers for `/api/v1/auth/*`, session restoration via `GET /api/v1/auth/me` inside `QueryProvider`, and cache clearing (`queryClient.clear()`) on logout/401.
  - **Protected Routes & Role Navigation**: Enforce unauthenticated redirect to `/login`, mandatory `mustChangePassword` redirect to `/change-password`, role-filtered navigation (`Super Admin`, `Farm Owner`, `Farm Manager`), and dedicated `403`/`404` UX handling (visual layouts strictly deferred until Figma V5 specs are reviewed).

---

## 4. Planned & Pending Architectural Decisions

| Area | Status | Notes |
| --- | --- | --- |
| TypeORM CLI `DataSource` & migrations | Completed | 4 auth/farm-isolation migrations applied to `SmartFarms_db`. |
| Global request validation & error handling | Completed | `ValidationPipe` and `AllExceptionsFilter` active globally. |
| Backend Authentication, Device Auth & RBAC | Completed | Implemented and verified with unit + real-DB e2e tests. |
| Frontend Authentication Screens | Pending Figma V5 | Do not build UI screens until Figma V5 designs are reviewed. |
| Physical Controller & Offline Auth | Hardware Integration Pending | Relay actuation, testbed loop, and offline edge auth are separate hardware integration tasks. |
| OpenAPI / Swagger documentation | Planned | `@nestjs/swagger` candidate as domain endpoints expand. |
| Frontend automated test runner | Planned | Unit/component and browser e2e test tooling not yet selected. |
| Production deployment & hosting | Pending Confirmation | Deployment topology, HTTPS reverse proxy (`COOKIE_SECURE=true`), and CI/CD. |

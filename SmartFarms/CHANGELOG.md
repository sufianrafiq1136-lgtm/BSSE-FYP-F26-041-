# Changelog

All notable changes to the **SmartFarms** application are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Planned
- Bootstrap initial local development Super Admin in `SmartFarms_db` once user provides initial credentials, and run live login/password-change/logout verification.
- Review approved Figma V5 designs and implement the planned frontend authentication integration (`HttpOnly` cookies, CSRF, single-flight refresh, `AuthProvider`, protected routes).
- Implement domain CRUD endpoints and separate physical controller / offline auth hardware integration track.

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

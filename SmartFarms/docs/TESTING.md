# Testing & Verification

This document records the verified testing setup, commands, latest results, and planned testing work for **SmartFarms**.

Last verified: **2026-12-14**

---

## 1. Backend Testing (`SmartFarms/backend`)

### Configured Tooling (Verified)
- **Test Runner**: Jest `^30.0.0` with `ts-jest` `^29.4.0` (`node --experimental-vm-modules ./node_modules/jest/bin/jest.js`)
- **HTTP E2E Assertions**: Supertest `^7.0.0`
- **Unit Config**: `SmartFarms/backend/jest.config.ts` (`*.spec.ts`)
- **E2E Config**: `SmartFarms/backend/test/jest-e2e.json` (`*.e2e-spec.ts`)
- **Static Checks**: `nest build` (TypeScript `6.0.2`), `oxlint --type-aware src/ test/`

### Commands & Verified Results (`2026-12-14`)

| Check | Command | Status | Verified Result |
| --- | --- | --- | --- |
| Production Build | `npm run build` | Passed | Compiled cleanly via `nest build` |
| Type-Aware Lint | `npm run lint` | Passed | 0 warnings, 0 errors (13 files, 111 rules) |
| Unit Tests | `npm test` | Passed | 3 suites, 12 tests (`app.controller.spec.ts`, `database.config.spec.ts`, `all-exceptions.filter.spec.ts`) |
| E2E Tests | `npm run test:e2e` | Passed | 2 suites, 10 tests (`app.e2e-spec.ts` [3], `api-standards.e2e-spec.ts` [7]) |
| TypeORM Migration Status | `npm run migration:show` | Passed | Exit code `0` against PostgreSQL `SmartFarms_db` (0 migrations defined) |
| Live DB Health & Filter Probe | `GET /health` and `GET /non-existent-check` on port `3001` | Passed | `/health` returned HTTP `200`, `{"status":"ok","database":"up"}`, `Access-Control-Allow-Origin: http://localhost:3000`; unknown route returned standardized `404` JSON envelope |

> **Note on E2E Coverage**: `test/app.e2e-spec.ts` and `test/api-standards.e2e-spec.ts` override TypeORM `DataSource` with a Jest mock so `200`/`503` health paths, global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`), and `AllExceptionsFilter` database/internal error sanitization run deterministically without mutating PostgreSQL. Real PostgreSQL connectivity is verified separately via `npm run migration:show` and the live `/health` probe.

---

## 2. Frontend Testing (`SmartFarms/frontend`)

### Configured Tooling (Verified)
- **Lint**: ESLint `^9.39.5` with `eslint-config-next` `16.5.1` (`eslint.config.mjs`)
- **Type Check & Build**: `next build` (Next.js `16.5.1` Turbopack + TypeScript `^5`)
- **Automated Unit / Component / Browser E2E Runner**: Not configured yet (**Planned**)

### Commands & Verified Results (`2026-12-14`)

| Check | Command | Status | Verified Result |
| --- | --- | --- | --- |
| ESLint | `npm run lint` | Passed | Exit code `0` |
| Production Build & TypeScript | `npm run build` | Passed | Compiled and prerendered `/` and `/_not-found` |
| Live Browser Integration | Open `http://localhost:3000` against `http://localhost:3001/health` (connected, failure, recovery) | Passed | Verified connected (`Running`/`Reachable`/`Connected`), failure after stopping port `3001` (`Unreachable`/`Unknown`/`Could not reach the backend.`), and recovery after restarting port `3001` |

---

## 3. Planned Testing Standards

- [x] Verified live browser integration for the frontend-to-backend `/health` connected, failure, and recovery flows.
- [ ] Select and configure frontend unit/component and e2e test tooling (Pending Confirmation / Planned).
- [ ] Add integration tests against a dedicated test PostgreSQL database once TypeORM entities and migrations are introduced (Pending Confirmation).
- [ ] Require focused tests for every new backend module, service, and controller before marking features complete.

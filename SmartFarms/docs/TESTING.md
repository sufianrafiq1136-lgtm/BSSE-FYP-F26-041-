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
| Type-Aware Lint | `npm run lint` | Passed | 0 warnings, 0 errors (6 files, 111 rules) |
| Unit Tests | `npm test` | Passed | 1 suite, 1 test (`src/app.controller.spec.ts` — mocks `DataSource`) |
| E2E Tests | `npm run test:e2e` | Passed | 1 suite, 3 tests (`test/app.e2e-spec.ts` — `GET /`, `GET /health` 200 & 503; mocks `DataSource`) |
| Live DB Health Probe | `GET http://localhost:3001/health` (`Origin: http://localhost:3000`) | Passed | HTTP `200`, `{"status":"ok","database":"up"}`, `Access-Control-Allow-Origin: http://localhost:3000` |

> **Note on E2E Coverage**: `test/app.e2e-spec.ts` intentionally overrides TypeORM `DataSource` with a Jest mock so both healthy (`200`) and unavailable (`503`) database paths are tested deterministically. Real PostgreSQL connectivity is verified separately via the live `/health` probe.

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
| Live Browser Integration | Open `http://localhost:3000` against `http://localhost:3001/health` | Unverified | Not yet executed in an interactive browser session |

---

## 3. Planned Testing Standards

- [ ] Add live browser verification for the frontend-to-backend `/health` flow.
- [ ] Select and configure frontend unit/component and e2e test tooling (Pending Confirmation / Planned).
- [ ] Add integration tests against a dedicated test PostgreSQL database once TypeORM entities and migrations are introduced (Pending Confirmation).
- [ ] Require focused tests for every new backend module, service, and controller before marking features complete.

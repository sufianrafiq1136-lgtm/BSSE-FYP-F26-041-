# Testing & Verification

This document records the verified testing setup, commands, latest results, and pending testing tasks for **SmartFarms**.

Last verified: **2026-12-15**

---

## 1. Backend Testing (`SmartFarms/backend`)

### Configured Tooling (Verified)
- **Test Runner**: Jest `^30.0.0` with `ts-jest` `^29.4.0`
- **HTTP E2E Assertions**: Supertest `^7.0.0`
- **Separate Integration Database**: `SmartFarms_test_db` (`TEST_DB_NAME`) — `test/auth-rbac.e2e-spec.ts` asserts `dataSource.options.database === testDbName` and refuses to run against `SmartFarms_db`, protecting development data.
- **Static Checks**: `nest build` (TypeScript `6.0.2`), `oxlint --type-aware src/ test/`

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
| ESLint | `npm run lint` | Passed | Verified in `0aa4aa9` (frontend unchanged in auth backend milestone) |
| Production Build & TypeScript | `npm run build` | Passed | Verified in `0aa4aa9` |
| Live Browser Integration | `http://localhost:3000` -> `http://localhost:3001/health` | Passed | Verified connected, failure, and recovery states in `0aa4aa9` |
| Automated Unit / E2E Runner | Not configured yet | Planned | Pending tooling selection |

---

## 3. Remaining / Deferred Test Scope

- [ ] Frontend authentication UI & cookie/CSRF browser e2e tests (after Figma V5 login screens are approved and implemented).
- [ ] Physical controller hardware-in-the-loop and offline edge authentication tests (separate hardware integration task).

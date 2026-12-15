# Project Progress

Single source of truth for verified implementation status across **SmartFarms**.

Last verified: **2026-12-15**

---

## 1. Completed & Verified

| Area | Item | Verification Evidence |
| --- | --- | --- |
| Repository | Active branch `main` preserved; legacy `Web ssms/` untouched; commits `2c42508`, `3aa55cb`, `0aa4aa9`, and `737fba4` published to `origin/main` | `git status -sb`, `git log -n 4 --oneline` |
| OWASP `scrypt` Upgrade | Upgraded default `PasswordHasherService` cost to OWASP minimum `N=131072` ($2^{17}$), `r=8`, `p=1`, `maxmem=256 MiB` (~304ms locally, backward-compatible with existing hashes) | Benchmark + 31 unit tests + 24 e2e tests passed |
| Local `superadmin` Account | Confirmed existing `superadmin` record in `SmartFarms_db` (`platform_role: SUPER_ADMIN`, `status: ACTIVE`, `must_change_password: true`) without recreating or requesting passwords | Read-only PostgreSQL metadata check |
| Frontend Auth & Session Layer | Implemented `/login`, `/change-password`, `AuthProvider`, `RequireAuth`, `HttpOnly` cookie Axios client, double-submit CSRF, Web Locks + `BroadcastChannel` single-flight cross-tab refresh, logout, logout-all, `403` (`/forbidden`), `404` (`/not-found`), and `/system-status`; zero `localStorage`/`sessionStorage` usage | `npm run lint`, `npm run build` (10 routes), static storage scan, and live browser E2E verification |
| Responsive App Shell | Implemented `AppShell` with desktop sidebar, mobile slide-over drawer, sticky header, profile dropdown, demo notifications popover, and authorized Farm & Shed selector (hidden for `Super Admin`) | Visually verified on desktop and mobile `375x812` viewports in browser |
| Role-Based Dashboards | Implemented `/dashboard/admin`, `/dashboard/owner` (live controller devices API), `/dashboard/manager`, and `/dashboard/worker` (verified on-site controller only, lighting preview only, no critical settings/financials, labeled demo data) | Verified in browser across Owner, Super Admin, Worker smartphone rejection (`403`), and cross-role `/forbidden` (`403`) |
| Backend Build, Lint & Tests | `nest build`, `oxlint --type-aware` (0 warnings, 0 errors across 49 files), Jest unit (7 suites, 31 tests), Jest e2e (3 suites, 24 tests against `SmartFarms_test_db`) | All passed with exit code `0` |
| Frontend Build & Lint | `eslint` and `next build` (Next.js 16.5.1 Turbopack + TypeScript) | All passed with exit code `0` across 10 routes |

---

## 2. Genuine Blockers & Pending User Actions

- **Figma V5 Login Wall**: `https://www.figma.com/design/3bFCTZasxL3wtEeKKRq5jR/SmartFarms?node-id=8-2` returned an authentication modal (`"Sign up or log in to view 'SmartFarms'"`) in the browser, and the Figma Marketplace plugin is not installed yet. Existing repository SmartFarms visual tokens were preserved in `globals.css` and cached in [FIGMA.md](./FIGMA.md) for 1-to-1 V5 refinement once Figma access is granted.
- **Interactive `superadmin` Login on `SmartFarms_db`**: Because `superadmin`'s password must not be requested in chat or recreated, automated browser testing verified the full login -> mandatory password change -> re-login -> dashboard -> `403` -> logout flow against `SmartFarms_test_db` (`temp_owner`, `worker_a`, `superadmin` test accounts). Both servers are now running on `SmartFarms_db` (`http://localhost:3000/login` -> `http://localhost:3001`) so you can interactively sign into your local `superadmin` account and complete its password rotation directly in your browser.

---

## 3. Pending Features & Separate Hardware Tasks

### Pending Application Features
- [ ] V5 pixel/layout refinement once Figma plugin or browser sign-in is connected.
- [ ] Approved domain CRUD endpoints (platform account/farm management, farm membership assignment, batches, alerts, environmental settings, lighting control APIs, owner financial summaries).
- [ ] Automated frontend unit/component test runner.

### Separate Hardware Integration Tasks (Not Implemented)
- [ ] Physical on-site controller relay actuation (switching real lights on/off) and experimental bench testbed closed-loop environmental control.
- [ ] Offline controller authentication and edge credential synchronization.

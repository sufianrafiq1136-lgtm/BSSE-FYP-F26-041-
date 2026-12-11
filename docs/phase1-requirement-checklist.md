# Phase 1 requirement checklist

Baseline reviewed against the active `SmartPoultry.sln`, `docs/phase1-report.md`, API/domain/infrastructure projects, MVC controllers/views, and the supplied master requirements on 2026-12-09. The root solution is the active SQL Server web/API solution; the Flutter client remains outside scope.

| Area | Existing baseline | Work needed / current status |
|---|---|---|
| Authentication | SQL accounts, PBKDF2 hashes, signed API token, MVC secure cookie, registration/login/logout, password change, profile, activation/deactivation and rate-limited reset-token workflow | Current auth handler is custom rather than framework `JwtBearer`; SMTP and security/role acceptance need live verification |
| Farm management | SQL CRUD, Broiler/Layer type, City/contact/address, archive/activate, ownership checks and SuperAdmin owner reassignment | Broader list UX remains |
| Shed management | CRUD, shed type, archive/activate, capacity validation, readings, farm authorization | SQL-backed capacity transition tests and complete acceptance remain |
| Batch management | Create/edit/complete, breed/type, hatchery info, one active batch per shed, placement capacity check and history | Batch lifecycle and cross-farm tests remain |
| Daily operations | SQL dated append-only records, bird movement arithmetic, duplicate/date/capacity rules, MVC list/form | SQL-backed concurrency and edge-case tests remain |
| Dashboard | SQL counts and bird/feed/mortality/weight KPIs, 14-day real-data charts, quick actions and responsive theme | Farm/context selectors, notifications/settings and report views remain |
| Database | EF baseline and additive migrations/model snapshot, startup adoption guard for the old schema | Actual clean and existing SQL Server migration runs remain unverified in this environment |
| API / UI | Layered API and MVC, antiforgery forms, validation and role-aware workflows | Complete route/view workflow and browser acceptance verification remain |
| Tests | 18 unit tests pass for access/input and daily balance rules | No SQL-backed integration suite or browser acceptance verification evidenced in baseline |
| Documentation | README, architecture, SQL setup, checklist and Phase 1 report now describe the SQL-backed solution | Environment-specific SQL migration and SMTP setup still need live verification |

No existing accounts or database data are to be deleted or recreated. Schema changes must be additive and reviewed before being applied to an existing SQL Server database.

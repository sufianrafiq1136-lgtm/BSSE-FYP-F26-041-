# SmartPoultry Phase 1 implementation report

## Status

**Phase 1 is not complete.** This report supersedes the previous report, which described a Firebase-backed implementation that did not match the active SQL Server solution. The active work is the root `SmartPoultry.sln`; the Flutter/Firebase implementation remains outside the web scope.

## Implemented in the active solution

- SQL Server entities and API/MVC workflows for users, farms, sheds, batches, team assignments, profiles, environment readings, and account activation.
- PBKDF2 password hashing; registration, login, logout, password change, role authorization, and API account status reload.
- Additive Farm Type (Broiler/Layer) and City fields; add/edit forms and farm views include both.
- Farm contact number, hatchery name/details, and Broiler/Layer batch type in the API, database model and forms. Batch type must match the farm classification.
- Editable shed type and capacity updates that cannot reduce capacity below the current flock size.
- Farm/shed activation endpoints; shed restoration requires an active farm and no active batch.
- Shed capacity validation for initial placement and later daily additions.
- SQL-backed daily operational records for an active batch: date, opening/closing birds, mortality, culling, receipts, dispatches, feed, water, average weight, temperature, humidity, notes and recorder. Duplicate batch/date records and negative closing counts are rejected; records are accepted in date order.
- Dashboard SQL aggregates for current birds, today’s mortality/feed and average latest bird weight, plus a working daily operations list and form.
- Actual-data 14-day mortality and feed charts, with empty states when there are no daily records.
- Password reset request/completion endpoints with random single-use 30-minute tokens stored as hashes. SMTP delivery is configurable; reset email is not sent until SMTP is configured.
- Per-IP fixed-window limits on public registration, sign-in and password-reset endpoints.
- EF Core baseline and additive migrations, and a startup schema check intended to adopt the prior `EnsureCreated` database without dropping its tables.
- Forest-green/off-white styling was applied to the MVC theme and dashboard/side illustrations.

## Verification performed

- `dotnet build SmartPoultry.sln --no-restore -m:1`: passed, 0 warnings and 0 errors.
- `dotnet test SmartPoultry.sln --no-build --no-restore -m:1`: 18 passed, 0 failed.
- EF reports no pending model changes. The idempotent migration script was generated and reviewed; the migrations add tables/columns and do not drop tables/columns.
- Migration files cover the reviewed baseline, daily operations, farm classification/hatchery, password reset tokens, and farm contact/batch type.
- API startup against the configured local SQL Server could not be verified in this environment. The SQL connection failed because the server/client encryption negotiation was unsupported here; Windows Event Log access also denied logging the startup failure. No database migration was confirmed as applied.
- No browser acceptance test or SQL-backed integration test was completed.

## Remaining requirements

- Run final full build/tests after the newest changes and fix any failures.
- Verify a clean SQL Server database migration and an existing `EnsureCreated` data-preserving upgrade against a reachable SQL Server; inspect/backup before production upgrade.
- Add SQL-backed integration tests, including cross-farm access, duplicate daily records, capacity, deactivated accounts and migration upgrade.
- Replace the custom JWT scheme with the standard ASP.NET Core `JwtBearer` middleware and verify invalid/expired-token behavior.
- Verify password reset end to end with SMTP configured, including email delivery, one-use/expiry behavior, and rate limiting.
- Complete browser acceptance for sign up/sign in, password change/reset, farm/shed/batch workflows, team add modal, and daily operations across roles and mobile layouts.
- Complete dashboard farm/context selectors, notifications/settings actions, reports, and population/mortality/feed charts using SQL data. Financial tracking is not implemented and no financial figures are shown.
- Review sorting/filtering/pagination and role permissions across all module pages; confirm every workflow and button in browser.
- Finish auditing filters/sorting/pagination/confirmations across modules.
- Update operational setup docs after environment-specific SQL and SMTP settings are verified.

## Completion estimate

**Approximately 65% by feature coverage; verification is substantially lower.** This is a planning estimate, not a pass/fail score. Authentication, CRUD, ownership, dashboard and daily operations have useful implementations, but framework JWT middleware, live database migrations, integrations and browser/security acceptance remain unverified or incomplete. Do not declare Phase 1 complete until these are closed.

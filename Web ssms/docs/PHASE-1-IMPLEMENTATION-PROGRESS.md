# Phase 1 implementation progress

Baseline: main at 97b27a9c28a88442c90378de334147bdcf117034, 240/386 points. The active solution retains six projects.

## Checkpoint 1 · Disposable SQL and migration management

Test catalogs use fresh GUID names on local SQL Server. Test code cannot receive a caller-supplied database name. Cleanup applies only to the catalog that a fixture created. Normal API startup performs no DDL and no administrator seed. Provisioning and seed actions require explicit command-line options.

**Verification.** Real API and MVC Kestrel hosts run against the fixture. Readiness returns unavailable before migration and ready afterward. The migration test updates a populated earlier schema while preserving user and farm IDs.

**Roman Urdu.** Har test apna unique database banata hai. Test ke baad sirf fixture ka banaya hua database remove hota hai. Normal API startup schema ko khud nahin badalta.

## Checkpoint 2 · Identity and account lifecycle

The SQL account store implements ASP.NET Core Identity interfaces and is used by UserManager against existing users. Compatible PBKDF2 hashes are verified and rehashed after successful sign-in. Standard JWT validation checks issuer, audience, signature, expiry, role and database session version. MVC tickets last 45 minutes and check the current API profile on protected requests. Invitation and recovery links store token hashes and expire after 30 minutes. First-use accounts cannot authenticate to protected operations. External SMTP inbox delivery remains to be verified.

**Roman Urdu.** MVC sign-in ko API verify karti hai. API short-lived JWT deti hai, jo protected cookie ke andar rehti hai. Password change aur account disable purane tokens ko reject karte hain.

## Checkpoint 3 · Farm, shed and account management

Staff and managers require an active farm membership and an explicit active shed grant. Owners and administrators use a named member selector to assign or revoke access. Team views display login account status separately from farm membership status. Admin users have search, role/status filters, pagination, permitted account edit and owner selection. Profile screens show account status plus assigned farm/shed names.

**Flow.** MVC sends a named assignment to the API. The API checks role, farm ownership and active membership before EF saves grants. Shed-scoped API queries take effect on each request, so a signed-in token does not preserve a removed grant.

**Roman Urdu.** Owner farm team ko naam se choose karta hai aur alag alag sheds ki ijazat deta hai. Ijazat hatane ke baad aglay API request mein access band ho jata hai.

## Checkpoint 4 · Auditing, dashboard coverage and data integrity

Additive migrations add account session versions, explicit shed grants, audit events and operational issue reports. Audit entries record actor, action, entity and farm/shed scope without passwords or tokens. Operations and issue lists are scoped. Missing feed observations remain blank/“Not recorded”. API failure displays an unavailable dashboard state. Farm/shed/flock changes and daily chronology use serializable SQL transactions. SQL errors become active-flock conflicts only when the named unique index reports that violation.

**Roman Urdu.** Farm, shed, flock ya daily entry save karte waqt database current state dobara check karta hai. Is se saath saath hone wali archive aur flock creation ki takraar pakri jati hai. Record na hone ko zero nahin kehte.

## Checkpoint 5 · V3 role dashboards and visual work

Owner, Admin, Manager and Labour V3 overview frames were inspected earlier in this task. Nine SVG assets from the supplied Figma file were downloaded under web/SmartPoultry.Web/wwwroot/img/v3. Razor applies the existing green workspace theme with role-specific summary metrics and dashboard cards. Core data forms and weather/farm views remain integrated.

**Manual check.** Signed-in screenshots of the four role screens and the remaining required screens are still pending. 1440 × 900 and 1440 × 960 overflow, keyboard focus, and final parity have not been accepted.

## Checkpoint 6 · Acceptance evidence

The solution compiled successfully as part of the latest test run. The previous full disposable SQL run passed 25 tests before the latest shed/flock filter extensions. The latest run reports 17 passed and 8 failed: all eight failures occur when the disposable database fixture opens SQL Server, which reports that encryption is required but unsupported by this machine. A single-test retry using the system .NET host produced the same error. SQL-backed behavior from the latest changes is therefore not verified by the current run.

The test suite runs as real application HTTP hosts. It is not a replacement for the required interactive laptop screenshots. Workflows A–H have API/SQL evidence for several steps, but remain partial pending the complete interactive paths and saved screenshots. External SMTP delivery has not been exercised.

## Checkpoint 7 · Admin screens, notifications, filters and CRUD

The Super Admin dashboard now shows registered users, owners, farms, sheds, active flocks and active/inactive accounts. Platform Settings and System Health show safe configuration and live API/database readiness without exposing secrets. Notifications combines role-scoped activity and issue reports. Staff can submit an issue from the existing form and see it in the feed. Farm lists filter by search, city, type and status; shed and flock lists now filter by search and status. The staff navigation and dashboard no longer link to batch-management routes. `CoreCrudTests` covers farm, shed and flock create/edit/archive/restore/history and filters against disposable SQL, but the latest SQL connection failure prevented those test paths from executing.

The signed-in MVC acceptance test verifies admin and role-specific pages, settings authorization, farm filters, the staff issue-report POST, notifications, profile menu, notification link and absence of staff batch links. This is HTTP integration evidence, not a substitute for live-browser screenshots.

**Roman Urdu.** Admin dashboard par users, owners, farms, sheds, flocks aur active/inactive accounts ke asal numbers dikhte hain. Notifications mein sirf authorized activity aur issue reports aate hain. Farm list ko naam, city, type aur status se filter kiya ja sakta hai. Staff dashboard assigned sheds aur flock ki maloomat dikhata hai; batch management ka link nahi deta.

## Score and release state

The current requirement score is 306/386 = 79.27%. All 386 applicable baseline IDs are retained. Forty-one excluded/N/A/readiness records remain visible in the traceability file. Future readiness stays separate. Migration script and model snapshot match; the live working database was not changed. The release is not accepted and is not ready for Phase 2.

## Files added or changed

Backend: authentication, account provisioning, API resource authorization, account/farm/team/shed/flock operations, dashboard, audit/issue persistence, SQL context/repository and four additive migrations.

Web: authentication/profile flows, farm/team/user pages, role dashboards, issue/audit views, mobile layout, green V3 stylesheet and local Figma icon assets.

Tests: disposable database, live host helper and SQL/API/MVC tests for provisioning, lifecycle, permissions, migration and data integrity.

Docs: migration guide and reviewed idempotent script, requirements traceability, permission matrix, manual test guide, progress report and acceptance report.

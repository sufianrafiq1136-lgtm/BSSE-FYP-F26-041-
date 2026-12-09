# Phase 1 completion report

## Status

**Phase 1 features remain implemented across the web app and API. The Flutter app is being moved from the local API to direct Firebase Auth/Firestore access.** Emulator rules tests pass for the new role-scoped client access; live-project and physical-device acceptance is still pending. The new Firestore rules must be deployed before the updated mobile app can use the live project.

## Delivered

- ASP.NET Core 10 API and Razor MVC web app, with Firebase Authentication and Firestore-backed profiles, farms, sheds, batches, team assignments, user status, and dashboards.
- Farm Owner onboarding creates the Firebase-backed profile. Each owner can add and manage multiple farms at different locations; assigned team members can sign in on another device and access the farm they were added to.
- Team creation supports Farm Manager and Farm Staff. Farm Managers can manage batches; Farm Staff have read-only farm access. The same roles and restrictions are represented in web, Flutter, and API authorization.
- Team accounts use the configured initial password and receive a first-sign-in password-change prompt. Email and phone uniqueness are enforced.
- Transactional safeguards protect one-active-batch-per-shed, batch completion, and farm/shed archive operations.
- Flutter Android uses Firebase Authentication and Firestore directly; the ASP.NET API remains the web app's server-side data layer.
- Firestore client rules scope access to active profiles, farm ownership, and team assignments. The API continues to use privileged server credentials.
- Flutter Android supports login/reset, dashboard, farms/sheds/batches, profile language, Urdu RTL, Firestore cached reads, and role-aware team and batch screens.
- Responsive web and mobile operations UI, setup guides, API/database/architecture docs, and repeatable test commands.

## Verification results

- `dotnet build SmartPoultry.sln --no-restore -m:1`: passed, 0 warnings and 0 errors.
- .NET unit tests: 16 passed, 0 failed.
- Firestore rules emulator tests: 8 passed, 0 failed for owner/member reads, onboarding, team invite claim, Super Admin provisioning, and batch guard rules.
- API/Auth/Firestore emulator integration: passed owner onboarding and farm separation, manager/staff creation and access, staff write denial, batch concurrency, and archive guards.
- Flutter widget tests: 7 passed.
- Phase 1 Flutter source formatted; targeted analysis reports no analyzer errors and informational lint notices.
- Flutter tests and Android debug APK build are pending after the direct-Firebase migration.
- API development health endpoint and MVC login screen returned HTTP 200 locally.

## Remaining live acceptance

- Run browser-based sign-in, password reset, session, and logout acceptance with a dedicated test account.
- Run on a physical Android device, including offline/network recovery and small-screen checks.
- Deploy and verify the new rules in `first-app-131`, then test the updated app against live Firebase.
- Run on a physical Android device, including farm/team workflows and offline/network recovery.
- Run browser-based sign-in, password reset, session, and logout acceptance with a dedicated test account. Confirm password-reset email template and authorized domains.

These are live-environment acceptance checks. Emulator tests use only `demo-smartpoultry`; they do not modify or verify production Firebase data.

See [test instructions and evidence](testing.md), [Firebase setup](firebase-setup.md), [API setup](api-setup.md), and [Flutter setup](flutter-setup.md).

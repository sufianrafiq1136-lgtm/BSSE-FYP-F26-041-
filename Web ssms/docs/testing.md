# Test instructions and matrix

## Commands

```powershell
dotnet restore SmartPoultry.sln
dotnet build SmartPoultry.sln --no-restore -m:1
dotnet test backend/SmartPoultry.Tests/SmartPoultry.Tests.csproj --no-restore -m:1
cd firebase; npm install; npm run test:rules; npm run test:api
cd ..\BSSE-FYP-F26-041-; flutter analyze; flutter test; flutter build apk --debug
```

The Firestore rules and API commands start and stop local emulators using the demo project `demo-smartpoultry`; they do not access live Firebase data. `test:api` launches the built API against Auth and Firestore emulators and checks owner onboarding, farm boundaries, team roles, batch writes, concurrency, and archive behavior.

## Current evidence

| ID | Module / scenario | Expected result | Status / evidence |
|---|---|---|---|
| D-01 | Domain farm validation | Invalid and oversized farm names rejected | PASS - xUnit |
| D-02 | Domain capacity bounds | Capacity outside 1-1,000,000 rejected | PASS - xUnit |
| D-03 | Breed, count and date validation | Unsupported breed, invalid count and future date rejected | PASS - xUnit |
| D-04 | Batch age | Date-only age is never negative | PASS - xUnit |
| D-05 | Farm owner, manager and staff access | Only owners/assigned team members can access a farm | PASS - xUnit AccessPolicy tests |
| B-01 | Full .NET solution build | All projects compile | PASS - zero warnings/errors |
| B-02 | MVC web build | Razor project compiles | PASS - zero warnings/errors |
| B-03 | Flutter Phase 1 source | Source formatted and analyzed | PASS - no analyzer errors; info-level lints remain |
| B-04 | Flutter widget tests | Login, onboarding, Firebase-backed screens, offline state and RTL widgets work | PENDING - rerun after direct-Firebase migration |
| B-05 | Android build | Debug APK compiles | PENDING - rebuild after direct-Firebase migration |
| B-06 | Firebase scripts/config syntax | Node scripts and JSON configs parse | PASS |
| R-01 | Owner and assigned member access | Users can read only their authorized farm data | PASS - Firestore emulator |
| R-02 | Direct owner onboarding and team invite claim | Profile, farm, assignment, and phone reservation follow rules | PASS - Firestore emulator |
| R-03 | Farm Staff restrictions and Super Admin provisioning | Staff writes and role escalation denied; admin creates regular roles | PASS - Firestore emulator |
| R-04 | Active batch guard | Batch create and completion preserve one-active-batch rule | PASS - Firestore emulator |
| A-01 | Invalid Firebase token | 401 and no resource data | PASS - API emulator integration |
| A-02 | Owner onboarding and profile | Owner signs up before adding separate farms | PASS - API emulator integration |
| A-03 | Owner cross-farm access | 403 and no data | PASS - API emulator integration |
| A-04 | Team roles and farm assignment | Manager and Staff can access only their assigned farm | PASS - API emulator integration |
| A-05 | Staff write restrictions | Staff cannot create sheds or create/update/complete batches | PASS - API emulator integration |
| A-06 | Concurrent active batch creation | Exactly one active batch per shed | PASS - API/Firestore emulator integration |
| A-07 | Archive with active batch | Conflict; archive succeeds after completion | PASS - API/Firestore emulator integration |
| W-01 | Browser sign-in/reset/logout | Client Firebase and MVC session flow in a real browser | NOT RUN - requires browser acceptance with a test account |
| M-01 | Flutter Phase 1 screens and validation | Widgets build and validate input | PENDING - rerun after direct-Firebase migration |
| M-02 | Firebase cached reads while offline | Cached reads display; writes require connection | PENDING - physical-device check |
| M-03 | Urdu RTL | Direction and layout switch to right-to-left | PENDING - rerun Flutter widget tests |
| E-01 | Owner onboarding, team creation and access boundaries | Roles see only authorized farm data | PASS - API emulator integration |
| E-02 | Manager batch lifecycle and Staff view-only access | Same server state and role checks | PASS - API emulator integration |
| E-03 | Production Firebase, physical devices and network recovery | Live services and device behavior verified | NOT RUN - requires live Firebase/device acceptance |

## Execution notes

- The latest .NET suite passed 16 tests with 0 failures. The solution built with 0 warnings and 0 errors.
- `npm run test:rules` passed all 8 Firestore rule tests for direct Flutter client access. Logged denials are the expected negative authorization cases.
- `npm run test:api` passed against Auth and Firestore emulators, including separate owner farms, manager/staff provisioning, role-scoped access, staff mutation denials, batch concurrency and archive guards.
- Flutter source is formatted. Targeted analysis found no analyzer errors; info-level lint notices remain. Flutter widget tests and APK build must be rerun after the direct-Firebase migration.
- Local emulators do not verify the live project `first-app-131`. The new Firestore rules still need deployment and live access verification; browser auth in a real browser and physical-device acceptance remain pending.

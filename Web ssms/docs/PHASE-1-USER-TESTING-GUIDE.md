# Phase 1 user testing guide

## Run the disposable SQL suite

Prerequisites are SQL Server on localhost, Windows integrated authentication, .NET SDK 10, and the patched ASP.NET Core 10.0.16 runtime for API and MVC test hosts. The fixture chooses its own random SmartPoultry_Test_<guid> catalog, refuses a caller-supplied database name and drops only a catalog it created itself.

Run from the active solution folder:

```powershell
$env:SMARTPOULTRY_TEST_DOTNET = Join-Path $env:LOCALAPPDATA 'SmartPoultry/runtime-10.0.16/dotnet.exe'
dotnet build SmartPoultry.sln --no-restore -m:1
dotnet test SmartPoultry.sln --no-build --no-restore -m:1
```

If packages have not been restored, run dotnet restore SmartPoultry.sln first. Do not point test settings at the existing SmartPoultry database.

The suite checks empty-database readiness, runs SQL migrations and a baseline upgrade, creates random test accounts and fixtures, starts the real API and MVC hosts, exercises signed-in HTTP requests and removes the disposable databases at teardown.

**Roman Urdu.** Har test apna random SQL database banata aur kaam khatam hone par wahi database remove karta hai. Test existing SmartPoultry catalog ko select nahin kar sakta. Pehle SQL Server aur integrated login chala kar dekhein.

## Manual laptop and browser check

Use a newly disposable catalog, generated test accounts, and the local captured test-mail folder. Do not use an existing user account. Set the browser to 1440 × 900, then repeat at 1440 × 960. Save screenshots and record the role, URL and viewport.

| Workflow | Steps | Expected result |
|---|---|---|
| A · Platform administration | SuperAdmin creates an owner, owner opens one-use setup link, admin assigns a farm by name | Setup is unique and expires; owner sees only that farm |
| B · Team and shed grants | Owner creates/selects manager and staff, assigns farm and individual sheds, then removes one grant while user is signed in | Assignment and account state display separately; next API call rejects the removed shed |
| C · Farm setup | Owner creates farm, shed with capacity, then a matching active flock | SQL persists the parent/child records and flock capacity fits the shed |
| D · Manager access | Manager opens assigned farm, granted shed and flock, then opens a different shed URL | Granted data loads and unrelated shed is rejected |
| E · Staff entry | Staff opens assigned shed, saves a daily record and reports an issue | SQL shows correct author/date; other sheds and admin actions are denied |
| F · Flock lifecycle | Create flock, try a second active flock in same shed, complete the first, inspect its history | Unique active-flock rule holds and completed history stays readable |
| G · Account lifecycle | Provision, complete setup, sign in, change password, refresh the prior session, deactivate user | Old session and inactive login are rejected |
| H · Archive integrity | Try archiving a farm/shed with an active flock, complete it, archive parent and create another child | Archive is rejected until completion; archived parents reject new children |

Capture SuperAdmin, Owner, Manager and Staff dashboards, Users, Team and shed grants, farm/shed/flock lists, Profile, settings, notifications and issues. Check keyboard focus, anti-forgery on MVC POSTs, realistic long names, field errors after invalid input, 401/403 responses and horizontal overflow. Store evidence under docs/phase-1-evidence/.

Current automated evidence uses disposable SQL plus real API and MVC HTTP hosts. It does not establish that every interactive browser workflow above passed. Do not label screenshots or manual workflows passed until those checks are run.

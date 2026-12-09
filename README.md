# SmartPoultry

The ASP.NET Core web application and API now use SQL Server for accounts and farm data. Firebase Authentication and Cloud Firestore are no longer used by this web/API implementation. The database schema is created by the API on first startup and can be inspected in SSMS as `SmartPoultry`.

## Run locally

1. Start the Windows SQL Server service and confirm you can connect to `localhost` in SSMS using Windows Authentication.
2. From this folder, run `dotnet run --project backend/SmartPoultry.Api`. The API creates the `SmartPoultry` database and listens on port 5080.
3. In another terminal, run `dotnet run --project web/SmartPoultry.Web`. Open `http://localhost:5279/Auth/SignUp`.
4. In Development, the first account registered becomes `SuperAdmin`; later public signups are `FarmOwner` accounts. The administrator can provision other roles in the Admin area.

For instance and account options, see [SQL Server setup](docs/sql-server-setup.md). The default development connection string uses Windows Authentication and the local default SQL Server instance. Change `ConnectionStrings:SmartPoultry` or `ConnectionStrings__SmartPoultry` for another instance.

## Project folders

- `backend/` — ASP.NET Core API, domain, application services, and SQL Server persistence.
- `web/` — ASP.NET Core MVC application.
- `BSSE-FYP-F26-041-/` — the separate Flutter client, which still uses its existing Firebase implementation.
- `firebase/` — retained Firebase emulator/rules assets for that Flutter client and existing data; the ASP.NET web/API no longer references them.
- `SmartPoultry-SQLServer/` — the earlier clone, kept separate from the original project.
- `web Poltry management project/` — the separate Next.js/NestJS/PostgreSQL project.

The SQL database starts empty. Existing Firebase Authentication users and Firestore documents are not imported automatically. Passwords are stored as salted PBKDF2 hashes; they cannot be copied from Firebase as plaintext.

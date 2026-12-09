# API setup

The ASP.NET Core API targets .NET 10 and stores application data in SQL Server through Entity Framework Core. It uses Windows Authentication with the default local SQL Server instance unless `ConnectionStrings__SmartPoultry` overrides the connection string.

```powershell
dotnet restore backend/SmartPoultry.Api/SmartPoultry.Api.csproj
dotnet run --project backend/SmartPoultry.Api
```

The Development launch profile listens on `http://localhost:5080`. On startup the API creates the `SmartPoultry` database and tables if they do not exist. `/health` is anonymous; OpenAPI is available at `/openapi/v1.json` in Development.

The web/API code no longer uses Firebase Authentication, Firestore, Google credentials, or Firebase emulator variables. The separate Flutter client still has its old Firebase data layer.

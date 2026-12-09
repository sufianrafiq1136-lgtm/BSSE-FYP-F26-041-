# Web setup

The MVC app talks to the SQL-backed ASP.NET API over HTTP. It uses an encrypted, HttpOnly session cookie; browser signup and login post to the web server, and no Firebase JavaScript SDK or Firebase ID token is used by this app.

```powershell
dotnet run --project backend/SmartPoultry.Api
dotnet run --project web/SmartPoultry.Web
```

The Development profiles use `http://localhost:5080` for the API and `http://localhost:5279` for the web app. The web API address is in `web/SmartPoultry.Web/appsettings.Development.json`; change `PlatformApi:BaseUrl` when using a different API address.

Public signup creates SQL Server accounts. In Development, the first account receives `SuperAdmin`; later public signups receive `FarmOwner`. The Super Admin can provision farm roles and manage account status. Team members created from a farm start with `farm1234` and are required to change it after signing in. The account password is stored as a salted PBKDF2 hash in SQL Server.

For the SQL instance, schema, and admin bootstrap settings, see [SQL Server setup](sql-server-setup.md). The separate Flutter app is not part of this MVC web flow and still uses Firebase Auth/Firestore.

## Outdoor weather

The overview uses the OpenWeatherMap Current Weather and Geocoding APIs. Configure the key outside source control with .NET user secrets:

```powershell
dotnet user-secrets init --project .\web\SmartPoultry.Web
dotnet user-secrets set "OpenWeatherMap:ApiKey" "YOUR_OPENWEATHERMAP_KEY" --project .\web\SmartPoultry.Web
```

Restart the web app after setting the key. For hosting, set `OpenWeatherMap__ApiKey` as an environment variable. The key is only used by the server.

# API Documentation

This document records verified HTTP endpoints and tracks pending API standards for **SmartFarms**.

---

## 1. Base Configuration (Verified)

| Setting | Value | Source |
| --- | --- | --- |
| Local Backend URL | `http://localhost:3001` (`PORT` env var, default `3001`) | `SmartFarms/backend/src/main.ts` |
| Allowed CORS Origin | `http://localhost:3000` | `SmartFarms/backend/src/main.ts` |
| Frontend Env Variable | `NEXT_PUBLIC_API_URL=http://localhost:3001` | `SmartFarms/frontend/.env.example` |
| Frontend Request Timeout | `5000 ms` | `SmartFarms/frontend/src/lib/api.ts` |

---

## 2. Implemented Endpoints

### `GET /health`
- **Status**: Completed & Verified (e2e tests + live check against PostgreSQL `SmartFarms_db`)
- **Controller / Service**: `AppController.getHealth()` -> `AppService.getHealth()`
- **Behavior**: Executes `SELECT 1` through TypeORM `DataSource`.
- **Success Response (`200 OK`)**:
  ```json
  {
    "status": "ok",
    "database": "up"
  }
  ```
- **Failure Response (`503 Service Unavailable`)**:
  ```json
  {
    "status": "error",
    "database": "down"
  }
  ```
- **CORS Verification**: Confirmed `Access-Control-Allow-Origin: http://localhost:3000` when requested with `Origin: http://localhost:3000`.
- **Frontend Consumer**: `SmartFarms/frontend/src/services/health.ts` (`fetchHealth`, validated with Zod).

### `GET /`
- **Status**: Implemented; verified in unit and e2e tests (default NestJS starter route; live HTTP probe not separately executed).
- **Controller / Service**: `AppController.getHello()` -> `AppService.getHello()`
- **Success Response (`200 OK`)**:
  ```text
  Hello World!
  ```

---

## 3. Pending API Conventions & Business Endpoints

> **Status: Pending Confirmation**
>
> No business endpoints are implemented yet. Confirm the conventions and domain specifications below before adding feature routes.

- **Route Prefix & Versioning**: Pending confirmation (e.g., `/api/v1/...` vs root paths; keep `/health` consistent with frontend checks).
- **Validation & Error Contract**: Pending confirmation (standard error response shape and schema validation pipe).
- **Authentication & Authorization Headers/Cookies**: Pending confirmation (see [RBAC.md](./RBAC.md)).
- **Pagination, Sorting & Filtering**: Pending confirmation.
- **OpenAPI / Swagger**: Planned (not yet installed or configured).
- **Domain Endpoints**: Pending confirmation of business requirements and database schema.

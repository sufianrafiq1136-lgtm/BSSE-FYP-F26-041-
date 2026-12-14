# Database Documentation

This document records the verified PostgreSQL and TypeORM configuration for **SmartFarms** and tracks schema/migration progress.

> **Security Rule**: Never place database passwords, connection strings with credentials, or `.env` values in this document.

---

## 1. Verified Configuration

| Property | Value / Setting | Source |
| --- | --- | --- |
| Database Engine | PostgreSQL | `SmartFarms/backend/src/app.module.ts` |
| Database Name | `SmartFarms_db` | `SmartFarms/backend/.env.example` |
| ORM | TypeORM `^1.1.4` (`@nestjs/typeorm` `^12.0.3`) | `SmartFarms/backend/package.json` |
| Driver | `pg` `^8.23.1` | `SmartFarms/backend/package.json` |
| `autoLoadEntities` | `true` | `SmartFarms/backend/src/app.module.ts` |
| `synchronize` | `false` | `SmartFarms/backend/src/app.module.ts` |
| `dropSchema` | `false` | `SmartFarms/backend/src/app.module.ts` |
| `connectTimeoutMS` | `5000` | `SmartFarms/backend/src/app.module.ts` |

### Required Environment Variables (Names Only)
Configured in local `SmartFarms/backend/.env` (Git-ignored) and documented as non-secret placeholders in `SmartFarms/backend/.env.example`:
- `DB_HOST` (default template: `localhost`)
- `DB_PORT` (default template: `5432`)
- `DB_USERNAME`
- `DB_PASSWORD`
- `DB_NAME` (`SmartFarms_db`)

### Connectivity Verification
- **Status**: Completed & Verified (`2026-12-14`)
- Verified via live `GET http://localhost:3001/health`, which runs `SELECT 1` through TypeORM `DataSource` against `SmartFarms_db` and returned HTTP `200` with `{"status":"ok","database":"up"}`.

---

## 2. Migrations Setup

- **Status**: **Planned**
- Because `synchronize: false` is enforced, all table creation and schema changes must be managed through explicit TypeORM migrations.
- Pending setup items:
  - Dedicated TypeORM CLI `DataSource` file (e.g., `src/database/data-source.ts`)
  - Migrations directory (e.g., `src/database/migrations/`)
  - npm scripts (`migration:generate`, `migration:run`, `migration:revert`, `migration:show`)

---

## 3. Entities & Schema Design

> **Status: Pending Confirmation**
>
> No TypeORM entities or database tables have been implemented in `SmartFarms/backend` yet. Do not invent tables, columns, or relationships until the project owner confirms the ERD / domain schema.

### Planned Documentation Sections (To Be Completed Upon Approval)
- Entity catalog (table names, primary keys, timestamps, soft-delete policy)
- Foreign keys and relational constraints
- Indexes and uniqueness rules
- Enum types and validation constraints
- Seed data strategy (initial admin/reference records — without hardcoded production passwords)

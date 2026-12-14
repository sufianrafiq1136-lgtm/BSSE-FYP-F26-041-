# Database Documentation

This document records the verified PostgreSQL and TypeORM configuration for **SmartFarms** and tracks schema/migration progress.

> **Security Rule**: Never place database passwords, connection strings with credentials, or `.env` values in this document.

---

## 1. Verified Configuration

| Property | Value / Setting | Source |
| --- | --- | --- |
| Database Engine | PostgreSQL | `SmartFarms/backend/src/database/database.config.ts` |
| Database Name | `SmartFarms_db` | `SmartFarms/backend/.env.example` |
| ORM | TypeORM `^1.1.4` (`@nestjs/typeorm` `^12.0.3`) | `SmartFarms/backend/package.json` |
| Driver | `pg` `^8.23.1` | `SmartFarms/backend/package.json` |
| Shared Config Factory | `createBasePostgresOptions`, `createTypeOrmModuleOptions`, `createDataSourceOptions` | `SmartFarms/backend/src/database/database.config.ts` |
| CLI DataSource | `AppDataSource` (loads `.env` via `dotenv` with `quiet: true`) | `SmartFarms/backend/src/database/data-source.ts` |
| `autoLoadEntities` | `true` (NestJS runtime) | `SmartFarms/backend/src/database/database.config.ts` |
| `synchronize` | `false` (enforced for both app and CLI) | `SmartFarms/backend/src/database/database.config.ts` |
| `dropSchema` | `false` (enforced for both app and CLI) | `SmartFarms/backend/src/database/database.config.ts` |
| `connectTimeoutMS` | `5000` | `SmartFarms/backend/src/database/database.config.ts` |
| `migrationsTableName` | `typeorm_migrations` | `SmartFarms/backend/src/database/database.config.ts` |

### Required Environment Variables (Names Only)
Configured in local `SmartFarms/backend/.env` (Git-ignored) and documented as non-secret placeholders in `SmartFarms/backend/.env.example`:
- `DB_HOST` (default template: `localhost`)
- `DB_PORT` (default template: `5432`; validated as an integer `1–65535`)
- `DB_USERNAME`
- `DB_PASSWORD`
- `DB_NAME` (`SmartFarms_db`)

### Connectivity Verification
- **Status**: Completed & Verified (`2026-12-14`)
- Verified via live `GET /health` against PostgreSQL `SmartFarms_db` (HTTP `200`, `{"status":"ok","database":"up"}`) and via `npm run migration:show` (exit code `0`).

---

## 2. Migrations Setup

- **Status**: **Completed & Verified** (`2026-12-14`)
- Because `synchronize: false` and `dropSchema: false` are enforced, all table creation and schema changes must be managed through explicit TypeORM migrations.
- **Files & Paths**:
  - Shared config: `SmartFarms/backend/src/database/database.config.ts`
  - CLI `DataSource`: `SmartFarms/backend/src/database/data-source.ts`
  - Migrations directory: `SmartFarms/backend/src/database/migrations/`
  - Runtime-aware globs: uses `*.entity.ts` / `*.ts` under `ts-node` and `*.entity.js` / `*.js` from compiled `dist/` (avoiding `.d.ts` declaration files).
- **Available Scripts (`SmartFarms/backend`)**:
  - `npm run typeorm` — Direct `typeorm-ts-node-commonjs` CLI entrypoint
  - `npm run migration:create -- src/database/migrations/<MigrationName>` — Create an empty migration file
  - `npm run migration:generate -- src/database/migrations/<MigrationName>` — Generate a migration from entity changes
  - `npm run migration:run` — Execute pending migrations
  - `npm run migration:show` — Check applied and pending migration status
  - `npm run migration:revert` — Roll back the last executed migration
- **Current Migration Count**: `0` (no business entities or schema migrations created yet).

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

# SmartFarms

SmartFarms is the active full-stack web application for the **BSSE Final Year Project (`BSSE-FYP-F26-041-`)**.

## Current Status

- **Foundation**: Completed and verified (NestJS backend, PostgreSQL `SmartFarms_db` connectivity, Next.js frontend scaffold, lint/build/test checks, and centralized documentation).
- **Business Features**: Pending confirmation of requirements, database schema, RBAC permissions, and Figma V5 designs.

See [docs/PROGRESS.md](./docs/PROGRESS.md) for the detailed breakdown of completed, unverified, planned, and pending items.

## Verified Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js `16.5.1` (App Router, Turbopack), React `19.3.1`, TypeScript, Tailwind CSS `4.3.3`, TanStack Query `5`, Axios, Zod `4`, React Hook Form, Lucide React, Recharts |
| Backend | NestJS `12.0.1` (`@nestjs/platform-express`), TypeScript `6.0.2` (CommonJS), `@nestjs/config`, `@nestjs/typeorm` |
| ORM & Database | TypeORM `1.1.4`, `pg`, PostgreSQL (`SmartFarms_db`) |
| Testing & Linting | Jest `30`, Supertest, `oxlint` (backend); ESLint + `eslint-config-next` (frontend) |
| Runtime & OS | Windows, verified on Node.js `v24.18.0` and npm `11.16.0` |

## Directory Structure

```text
SmartFarms/
├── AGENTS.md           # Root agent rules and documentation workflow
├── README.md           # Project overview and setup guide (this file)
├── CHANGELOG.md        # Chronological record of project changes
├── docs/               # Centralized project documentation
├── backend/            # NestJS API (port 3001) — see backend/README.md
└── frontend/           # Next.js web app (port 3000) — see frontend/README.md
```

## Documentation Index

- [AGENTS.md](./AGENTS.md) — Engineering rules and mandatory workflow for coding agents
- [CHANGELOG.md](./CHANGELOG.md) — Change history
- [docs/REQUIREMENTS.md](./docs/REQUIREMENTS.md) — Verified technical constraints and pending functional requirements
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — System architecture and module layout
- [docs/DATABASE.md](./docs/DATABASE.md) — PostgreSQL & TypeORM configuration and pending schema specs
- [docs/API.md](./docs/API.md) — HTTP endpoints, CORS, and pending API conventions
- [docs/RBAC.md](./docs/RBAC.md) — Role-based access control (pending confirmation)
- [docs/DEVELOPMENT_PLAN.md](./docs/DEVELOPMENT_PLAN.md) — Phased implementation roadmap
- [docs/PROGRESS.md](./docs/PROGRESS.md) — Verified progress tracker
- [docs/FIGMA.md](./docs/FIGMA.md) — Figma V5 design references (pending confirmation)
- [docs/TESTING.md](./docs/TESTING.md) — Test strategy, commands, and verified results
- Subproject READMEs: [backend/README.md](./backend/README.md), [frontend/README.md](./frontend/README.md)

## Local Setup

1. **PostgreSQL**: Ensure PostgreSQL is running locally with database `SmartFarms_db`.
2. **Backend (`SmartFarms/backend`)**:
   - Copy `.env.example` to `.env` and fill in your local PostgreSQL credentials (never commit `.env`).
   - Install dependencies: `npm ci`
   - Run development server: `npm run start:dev` (listens on `http://localhost:3001`)
3. **Frontend (`SmartFarms/frontend`)**:
   - Copy `.env.example` to `.env.local` (sets `NEXT_PUBLIC_API_URL=http://localhost:3001`).
   - Install dependencies: `npm ci`
   - Run development server: `npm run dev` (listens on `http://localhost:3000`)

## Verification Commands

### Backend (`SmartFarms/backend`)
```powershell
npm run build
npm run lint
npm test
npm run test:e2e
```

### Frontend (`SmartFarms/frontend`)
```powershell
npm run lint
npm run build
```

## Repository Rules

- Keep all active development inside `SmartFarms/`.
- Do not modify or delete legacy folders (such as `Web ssms/`).
- Never commit `.env`, `.env.local`, passwords, or tokens.
- Keep all source code, comments, documentation, and UI text in English.

## Farm management

Sign in as Super Admin to register farms and create or assign owners. Owners can select a farm, manage sheds and staff, and register controllers. Managers can add and manage workers on their assigned farms. Apply pending migrations before starting the backend. The [traceability matrix](./docs/REQUIREMENTS_TRACEABILITY.md) and [evaluation protocol](./docs/RESEARCH_EVALUATION.md) track the compulsory work and pilot evidence.

## Batch and daily records

Owners and managers can select **Flock production** from the sidebar. Set shed capacity before the first placement. Open daily entry while connected to use English or Urdu during an outage. [Production guide and calculations](./docs/FLOCK_PRODUCTION.md)

## Owner batch costing

After running migrations, open **Batch costing** in the Farm Owner workspace. Select a farm and batch to record expenses and measured sales, review correction history and finalize completed batches. See the [costing guide](./docs/BATCH_COSTING.md).

## Environmental monitoring

Owners and Managers can open /environment/overview to inspect shed conditions, sensors, trends, reliability, fault reviews and calibration records. Owners register nodes against existing controllers. See [telemetry and simulator instructions](./docs/IOT_TELEMETRY.md) and [research protocols](./docs/SENSOR_RELIABILITY.md). Simulator output is explicitly labelled. Physical hardware remains pending.

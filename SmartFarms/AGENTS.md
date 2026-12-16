# SmartFarms — Project Architecture & Agent Guide

This file is the root engineering guide for the **SmartFarms** Final Year Project (`SmartFarms/` inside repository `BSSE-FYP-F26-041-`).

Read the app-specific agent guides before editing either subproject:
- `SmartFarms/backend/AGENTS.md` (NestJS 12 conventions and first-party packages)
- `SmartFarms/frontend/AGENTS.md` (Next.js 16 breaking changes and local docs under `node_modules/next/dist/docs/`)

---

## 0. Centralized Documentation System (Mandatory Agent Workflow)

All project specifications, architecture notes, API/DB contracts, and verified progress live in `SmartFarms/`:

- [README.md](./README.md) — Project overview, setup, and verification commands
- [CHANGELOG.md](./CHANGELOG.md) — Chronological record of verified changes
- [docs/REQUIREMENTS.md](./docs/REQUIREMENTS.md) — Verified technical constraints and pending functional requirements
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — System architecture and module layout
- [docs/DATABASE.md](./docs/DATABASE.md) — PostgreSQL/TypeORM setup, migrations, and schema documentation
- [docs/API.md](./docs/API.md) — HTTP endpoints, CORS, and API contracts
- [docs/RBAC.md](./docs/RBAC.md) — Authentication and role/permission matrix
- [docs/DEVELOPMENT_PLAN.md](./docs/DEVELOPMENT_PLAN.md) — Phased development roadmap
- [docs/PROGRESS.md](./docs/PROGRESS.md) — Completed, unverified, planned, and pending status tracker
- [docs/FIGMA.md](./docs/FIGMA.md) — Figma V5 design references and pending UI specs
- [docs/TESTING.md](./docs/TESTING.md) — Testing stack, commands, and latest verified results

Before implementing new functionality, read [RESEARCH_EVALUATION.md](./docs/RESEARCH_EVALUATION.md) and [REQUIREMENTS_TRACEABILITY.md](./docs/REQUIREMENTS_TRACEABILITY.md). Preserve teacher thresholds, update affected matrix rows and keep actual results unmeasured until supported by real partner-farm evidence. Refer discrepancies to the supervisor.

### Mandatory Rules for Future Coding Agents
1. **Read Before Implementing**: Before designing or coding any feature, read the relevant files above (at minimum `docs/REQUIREMENTS.md`, `docs/ARCHITECTURE.md`, `docs/PROGRESS.md`, plus `docs/DATABASE.md`, `docs/API.md`, `docs/RBAC.md`, `docs/FIGMA.md`, or `docs/TESTING.md` as applicable) along with the subproject `AGENTS.md`.
2. **Respect Pending Specifications**: Never invent business requirements, database entities, role permissions, or Figma V5 UI designs. If a specification is marked `Pending Confirmation`, ask the user before implementing it.
3. **Keep Documentation Synchronized**: Whenever relevant changes are made, update the corresponding files in the same task:
   - `docs/PROGRESS.md` — Update completed, unverified, planned, and pending items with verification evidence.
   - `CHANGELOG.md` — Record notable additions, changes, or fixes under `[Unreleased]`.
   - `docs/API.md` — Document any added, modified, or removed endpoints, payloads, status codes, or CORS/auth rules.
   - `docs/DATABASE.md` — Document any new entities, columns, relations, indexes, migrations, or TypeORM configuration changes (never secrets).
   - `docs/TESTING.md` — Update test commands, new suites, and verified pass/fail results.
   - Also update `docs/REQUIREMENTS.md`, `docs/ARCHITECTURE.md`, `docs/RBAC.md`, `docs/FIGMA.md`, `docs/DEVELOPMENT_PLAN.md`, and `README.md` whenever their scope changes.

---

## 1. Repository & Workspace Layout

```text
BSSE-FYP-F26-041-/
├── Web ssms/                 # Legacy folder — DO NOT modify or delete
└── SmartFarms/               # Active application root
    ├── AGENTS.md             # This file
    ├── README.md             # Project overview and local setup
    ├── CHANGELOG.md          # Chronological change log
    ├── docs/                 # Centralized Markdown documentation
    │   ├── REQUIREMENTS.md
    │   ├── ARCHITECTURE.md
    │   ├── DATABASE.md
    │   ├── API.md
    │   ├── RBAC.md
    │   ├── DEVELOPMENT_PLAN.md
    │   ├── PROGRESS.md
    │   ├── FIGMA.md
    │   └── TESTING.md
    ├── backend/              # NestJS 12 + TypeORM 1 + PostgreSQL API (port 3001)
    │   ├── src/
    │   │   ├── main.ts
    │   │   ├── app.module.ts
    │   │   ├── app.controller.ts
    │   │   ├── app.service.ts
    │   │   └── app.controller.spec.ts
    │   ├── test/
    │   │   ├── app.e2e-spec.ts
    │   │   └── jest-e2e.json
    │   ├── .env              # Local secrets (Git-ignored; never commit or log)
    │   ├── .env.example      # Non-secret template
    │   └── package.json
    └── frontend/             # Next.js 16 + React 19 + Tailwind CSS 4 web app (port 3000)
        ├── src/
        │   ├── app/          # App Router (`layout.tsx`, `page.tsx`, `globals.css`)
        │   ├── components/   # `layout/`, `shared/`, `ui/` (scaffolded)
        │   ├── features/     # Feature modules (scaffolded)
        │   ├── hooks/        # Shared React hooks (scaffolded)
        │   ├── lib/          # `api.ts` (Axios client + `ApiError`)
        │   ├── providers/    # `query-provider.tsx` (TanStack Query)
        │   ├── services/     # `health.ts` (Zod-validated `/health` client)
        │   ├── types/        # Shared TypeScript types (scaffolded)
        │   └── utils/        # Shared utilities (scaffolded)
        ├── .env.local        # Local environment config (Git-ignored)
        ├── .env.example      # Non-secret template
        └── package.json
```

---

## 2. Current Architecture & Tech Stack

### Environment
- **OS**: Windows
- **Node.js / npm**: Verified with Node.js `v24.18.0` and npm `11.16.0`
- **Git Branch**: `main`

### Backend (`SmartFarms/backend`)
- **Framework**: NestJS `^12.0.1` (`@nestjs/platform-express`), TypeScript `^6.0.2`, CommonJS output (`module: "nodenext"`, no `"type": "module"` in `package.json`)
- **Configuration**: `@nestjs/config` (`ConfigModule.forRoot({ isGlobal: true })`)
- **Database & ORM**: PostgreSQL (`SmartFarms_db`) via `@nestjs/typeorm` `^12.0.3`, `typeorm` `^1.1.4`, `pg` `^8.23.1`
  - `autoLoadEntities: true`
  - `synchronize: false` (schema changes must use migrations, not auto-sync)
  - `dropSchema: false`
  - `connectTimeoutMS: 5000`
- **HTTP & CORS**:
  - Port: `PORT` env var (defaults to `3001`)
  - CORS origin: `http://localhost:3000`
- **Endpoints**:
  - `GET /` — Returns `"Hello World!"`
  - `GET /health` — Runs `SELECT 1` via TypeORM `DataSource`; returns `200 { "status": "ok", "database": "up" }` or `503 { "status": "error", "database": "down" }`
- **Quality & Testing**:
  - Build: `npm run build` (`nest build`)
  - Lint: `npm run lint` (`oxlint --type-aware src/ test/`)
  - Unit tests: `npm test` (Jest 30 + `ts-jest`)
  - E2E tests: `npm run test:e2e` (Jest + Supertest; currently mocks `DataSource` to test 200/503 paths deterministically)

### Frontend (`SmartFarms/frontend`)
- **Framework**: Next.js `16.5.1` (App Router, Turbopack, `cacheComponents: true`, `partialPrefetching: true`), React `19.3.1`, TypeScript `^5`
- **Styling**: Tailwind CSS `4.3.3` via `@tailwindcss/turbopack`
- **Data Fetching & Validation**: `@tanstack/react-query` `^5.108.7`, `axios` `^1.22.0`, `zod` `^4.6.7`
- **Forms, Icons & Charts**: `react-hook-form` `^7.93.0`, `@hookform/resolvers` `^7.0.16`, `lucide-react` `^1.91.0`, `recharts` `^3.11.3`
- **API Integration**:
  - Uses `NEXT_PUBLIC_API_URL` (default in `.env.example`: `http://localhost:3001`)
  - `src/lib/api.ts` configures Axios with a 5-second timeout and `ApiError` normalization
  - `src/services/health.ts` calls `GET /health` and validates responses with Zod
  - `src/app/page.tsx` renders a development status screen showing Frontend, Backend, and PostgreSQL connectivity with manual retry
- **Quality**:
  - Lint: `npm run lint` (`eslint` with `eslint-config-next`)
  - Build: `npm run build` (`next build`)

---

## 3. Environment Variables (No Secrets)

Do **not** commit `.env` or `.env.local` files, and never print or document secret values.

### Backend (`SmartFarms/backend/.env.example`)
- `DB_HOST` (e.g., `localhost`)
- `DB_PORT` (e.g., `5432`)
- `DB_USERNAME` (local PostgreSQL user)
- `DB_PASSWORD` (local PostgreSQL password — keep local only)
- `DB_NAME` (`SmartFarms_db`)
- `PORT` (`3001`)

### Frontend (`SmartFarms/frontend/.env.example`)
- `NEXT_PUBLIC_API_URL` (`http://localhost:3001`)

---

## 4. Development Rules & Constraints

1. **Workspace Scope**: Keep all new work inside `SmartFarms/`. Do not modify or delete legacy folders (`Web ssms/` or any old FYP folders).
2. **Git Hygiene**:
   - Preserve the `main` branch and existing Git commit history.
   - Do **not** commit or push without explicit user approval.
   - Verify `.env` and `.env.local` remain Git-ignored before staging any files.
3. **Security**: Never expose database passwords, tokens, or `.env` contents in code, docs, logs, or responses.
4. **No Redundant Rework**: Do not recreate already-verified backend or frontend foundation pieces.
5. **Design Fidelity**: Do **not** invent UI screens or Figma V5 designs. Wait for explicit requirements or Figma V5 specifications before implementing business UI.
6. **Database Safety**: Keep TypeORM `synchronize: false` and `dropSchema: false`. Use explicit TypeORM migrations once entities and schema design are approved.
7. **Language**: All source code, comments, documentation, commit messages, and UI text must be in English.
8. **Verification**: Run relevant lint, build, and test commands after changes (`npm run build`, `npm run lint`, `npm test`, `npm run test:e2e` in `backend/`; `npm run lint`, `npm run build` in `frontend/`).

---

## 5. Verified Progress (Baseline Audit)

All items below have been independently verified on the local environment:

- [x] **Git State**: On branch `main` (1 commit ahead of `origin/main`, latest commit `2c42508`). `SmartFarms/` is currently untracked; legacy `Web ssms/` is untouched.
- [x] **Git Ignore Protection**: Confirmed via `git check-ignore` that `backend/.env`, `frontend/.env.local`, `node_modules/`, `backend/dist/`, and `frontend/.next/` are ignored.
- [x] **Backend Build & Lint**: `npm run build` (`nest build`) and `npm run lint` (`oxlint --type-aware`: 0 warnings, 0 errors) pass.
- [x] **Backend Automated Tests**: `npm test` (1 suite, 1 test) and `npm run test:e2e` (1 suite, 3 tests) pass.
- [x] **Live Backend & PostgreSQL Connectivity**: Verified live `GET http://localhost:3001/health` with `Origin: http://localhost:3000` returns HTTP `200`, `{"status":"ok","database":"up"}`, and `Access-Control-Allow-Origin: http://localhost:3000`.
- [x] **Frontend Initialization**: `SmartFarms/frontend` is already initialized with Next.js 16, React 19, Tailwind CSS 4, TanStack Query, Axios, Zod, React Hook Form, Lucide React, and Recharts, plus folder scaffolding and the `/health` status page.
- [x] **Frontend Lint & Build**: `npm run lint` (ESLint) and `npm run build` (`next build` + TypeScript check) pass.
- [x] **Centralized Documentation**: Created `README.md`, `CHANGELOG.md`, and `docs/{REQUIREMENTS,ARCHITECTURE,DATABASE,API,RBAC,DEVELOPMENT_PLAN,PROGRESS,FIGMA,TESTING}.md`.
- [ ] **Unverified**: Live interactive browser check of `http://localhost:3000` calling `http://localhost:3001/health`.

---

## 6. Next Tasks (Pending User Direction)

Do not start business feature implementation until specifications are confirmed by the user. Recommended sequence:

1. **Database Migration Setup**: Configure TypeORM CLI `DataSource` and migration scripts (`migration:generate`, `migration:run`, `migration:revert`) in `SmartFarms/backend` since `synchronize: false` is enforced.
2. **Backend Validation & API Standards**: Confirm global request validation (`StandardSchemaValidationPipe` with Zod or `ValidationPipe`), API prefixing/versioning, error contract, and OpenAPI/Swagger setup in `docs/API.md`.
3. **Browser Connectivity Check**: Verify `http://localhost:3000` communicating live with `http://localhost:3001/health` in a browser and update `docs/PROGRESS.md` and `docs/TESTING.md`.
4. **Confirm Specifications**: Capture approved business requirements (`docs/REQUIREMENTS.md`), database schema (`docs/DATABASE.md`), RBAC matrix (`docs/RBAC.md`), and Figma V5 designs (`docs/FIGMA.md`) before writing domain modules.

## Environmental development

Read [IOT_TELEMETRY.md](./docs/IOT_TELEMETRY.md) and [SENSOR_RELIABILITY.md](./docs/SENSOR_RELIABILITY.md) before changing sensor ingestion, edge synchronization or monitoring. Preserve immutable reading identities and source labels, historical reporting schedules and teacher-defined field evaluation thresholds.

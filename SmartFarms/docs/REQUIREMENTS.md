# Requirements

This document tracks verified technical constraints and functional requirements for **SmartFarms**.

## Status Legend

- **Completed**: Implemented and independently verified.
- **Planned**: Agreed engineering task, not yet implemented.
- **Pending Confirmation**: Specification not yet provided or approved by the project owner. Do not invent or assume details.
- **Unverified**: Implemented or claimed, but not yet independently verified in the target runtime.

---

## 1. Verified Technical & Project Requirements

| ID | Requirement | Status |
| --- | --- | --- |
| TR-01 | Active application lives inside `SmartFarms/` on branch `main`; preserve Git history and do not modify/delete legacy folders (`Web ssms/`). | Completed |
| TR-02 | Backend uses NestJS, TypeScript (CommonJS), TypeORM, PostgreSQL (`SmartFarms_db`), and Jest on Windows. | Completed |
| TR-03 | Backend runs on port `3001` (via `PORT`), enables CORS for `http://localhost:3000`, and exposes `GET /health` with real PostgreSQL connectivity verification. | Completed |
| TR-04 | TypeORM keeps `synchronize: false` and `dropSchema: false` to protect database integrity. | Completed |
| TR-05 | Frontend uses Next.js, TypeScript, and Tailwind CSS inside `SmartFarms/frontend`. | Completed |
| TR-06 | Environment secrets (`.env`, `.env.local`, database passwords, tokens) must never be committed or exposed in documentation/logs. | Completed |
| TR-07 | All source code, comments, documentation, and user-facing interface text must be in English. | Completed |
| TR-08 | Centralized Markdown documentation system maintained in `SmartFarms/` and synchronized with code changes. | Completed |
| TR-09 | UI implementation must follow approved Figma V5 specifications without inventing screens or layouts. | Pending Confirmation (awaiting Figma V5 specs) |

---

## 2. Functional / Business Requirements

> **Status: Pending Confirmation**
>
> Business requirements have not yet been formally specified or approved for the `SmartFarms/` rebuild. Do not assume or copy legacy features without explicit confirmation from the project owner.

### 2.1 Core Business Modules
- **Pending Confirmation**: List of approved domain modules, priorities, and scope boundaries.

### 2.2 User Roles & Workflows
- **Pending Confirmation**: Target user personas, authentication flows, and role-specific workflows (see [RBAC.md](./RBAC.md)).

### 2.3 Reporting, Analytics & Dashboards
- **Pending Confirmation**: Required KPIs, charts, filters, export formats, and reporting intervals.

### 2.4 Non-Functional Requirements
- **Pending Confirmation**: Target performance SLAs, audit logging, backup/recovery, accessibility standards, and deployment environment requirements.

### 2.5 Acceptance Criteria
- **Pending Confirmation**: Module-level acceptance criteria to be added once business requirements are confirmed.

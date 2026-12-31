# DevTrack — Project & Issue Management System

A full-stack project workspace for organizing software projects, tracking issues through a Kanban workflow, and collaborating with teammates.

**Next.js · React · TypeScript · Node.js · Express · PostgreSQL · Prisma · Tailwind CSS**

## Preview

![DevTrack dashboard](docs/screenshots/dashboard.webp)

## Features

- Dashboard with project progress, open issues and completion metrics.
- Project and issue CRUD, immutable project keys and automatically allocated issue identifiers.
- List and Kanban views with drag-and-drop or keyboard/touch status controls.
- Multi-word search, project/status/priority/assignee/due-date filters, My Issues and sorting.
- Authentication with hashed passwords, signed HttpOnly session cookies, server-side session expiration and protected APIs.
- Project-level owner, contributor and viewer permissions; in-app invitations and registered-user assignment.
- Issue comments and transactional activity history.
- Dark responsive interface with collapsible sidebar, keyboard focus and scrollable tables/boards.

| Kanban workflow | Issue discussion |
| --- | --- |
| ![Kanban board](docs/screenshots/board.webp) | ![Issue comments](docs/screenshots/discussion.webp) |

[Mobile dashboard preview](docs/screenshots/mobile.webp)

## Architecture

```mermaid
flowchart LR
    UI["Next.js / React"] -->|HTTP JSON + session cookie| API["Express REST API"]
    API --> AUTH["Auth / validation / authorization"]
    AUTH --> S["Service layer"]
    S --> ORM["Prisma Client + pg adapter"]
    ORM --> DB[("PostgreSQL")]
```

[Architecture & database relationships](docs/architecture.md) · [API reference](docs/API.md) · [Development milestones](docs/development-log.md)

## Run locally

Requirements: Node.js 22.12+ (or a compatible newer LTS), npm, PostgreSQL 17 and Git.

Clone and follow [RUN_PROJECT.md](RUN_PROJECT.md) to create the database, configure environment variables and apply migrations. No Docker or paid services are required.

```powershell
git clone https://github.com/officialutkarsh7/devtrack.git
cd devtrack
```

With environment and database configured, run the backend and frontend in separate terminals:

```powershell
# Terminal 1 — backend
cd backend
npm.cmd ci
npx.cmd prisma migrate deploy
npm.cmd run dev
```

```powershell
# Terminal 2 — frontend (from repository root)
cd frontend
npm.cmd ci
npm.cmd run dev
```

Open http://localhost:3000, register an account and create a project. API health: http://localhost:5000/api/health.

## Quality checks

- Frontend: `npm.cmd run lint`, `npm.cmd run test:filters`, `npm.cmd run build`.
- Backend: `npm.cmd run build`, `npm.cmd run test:projects`, `npm.cmd run test:issues`.
- Dependency review: `npm.cmd audit` in each package.
- Integration tests require a **separate migrated** `devtrack_test` database; see [testing instructions](RUN_PROJECT.md#testing).

## Scope

Local portfolio MVP. Invitations are in-app (no external email delivery or verification). Search/filter/sort operate on already-authorized loaded issues. The history is an issue activity feed, not an immutable audit log. No hosted deployment is required; production hosting would need HTTPS, deployment configuration, secrets management and operational monitoring.

Built by Utkarsh Shukla.

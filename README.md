# DevTrack

Project and issue management workspace built with Next.js, Express, TypeScript, PostgreSQL and Prisma.

## Day 6: Project management

Authenticated users can list, view and create projects. The project owner and admins can edit a project's name, description and color, or delete an empty project. Pre-existing demo projects have no owner and remain admin-managed. All authenticated users still share read access to the workspace; team membership and per-project read access are future work.

Project keys are unique and immutable after creation to preserve issue identifiers. Deleting a project with any linked issue returns HTTP 409; existing issues are never cascaded away by this feature. The dashboard uses stable project IDs to associate issues and update project cards without a page refresh.

| Method | Endpoint | Access |
| --- | --- | --- |
| GET | /api/projects | Signed-in user |
| GET | /api/projects/:id | Signed-in user |
| POST | /api/projects | Signed-in user |
| PATCH | /api/projects/:id | Owner or admin |
| DELETE | /api/projects/:id | Owner or admin; project must be empty |

Create payload: `{"name":"Customer portal","key":"PORTAL","description":"Website improvements","color":"#6ee7b7"}`. Only name, description and color are accepted on PATCH. Name: 2–100 characters; key: 2–10 uppercase letters/digits starting with a letter; description: max 500 characters; color: hex RGB.

## Run locally (Windows PowerShell)

Keep your existing backend `.env` and PostgreSQL installation from Day 4–5. Do not commit credentials.

Backend terminal:

```powershell
cd $HOME\devtrack\backend
npm.cmd ci
npx.cmd prisma migrate dev
npm.cmd run build
npm.cmd run dev
```

Frontend terminal:

```powershell
cd $HOME\devtrack\frontend
npm.cmd ci
npm.cmd run dev
```

Open http://localhost:3000 and sign in or register. Use **New project**, then the edit/delete icons on the project you created. Existing demo cards are read-only for members. Do not reset the existing database to apply the migration.

## Integration tests

Run on a **separate local database named `devtrack_test`**, never the regular development database. Create it, migrate it using the same migration history, and supply its connection URL through `DEVTRACK_TEST_DATABASE_URL` (not committed). Build the backend first. The tests use temporary accounts and project fixtures, start their own HTTP server, and clean up the records they create.

```powershell
npm.cmd run build
# DEVTRACK_TEST_DATABASE_URL must point to the migrated test database.
npm.cmd run test:projects
```

The suite tests registration/login, protected endpoints, validation, duplicate keys, owner/admin permissions, stable issue associations, blocked deletion of non-empty projects, and successful CRUD.

## Day 7: Issue management

Create and manage issues from the dashboard. All signed-in users can read issues;
only the owning project's manager (owner or admin) can create, edit or delete
them. Assignee is a free-text label until team membership is implemented.
Issue keys are immutable and allocated atomically per project (e.g. PORTAL-1);
existing numbered keys are preserved, and deleted numbers are not reused.

| Method | Endpoint | Access |
| --- | --- | --- |
| GET | /api/issues | Signed-in user |
| GET | /api/issues/:id | Signed-in user |
| POST | /api/issues | Owner or admin of selected project |
| PATCH | /api/issues/:id | Owner or admin of the issue's project |
| DELETE | /api/issues/:id | Owner or admin of the issue's project |

The display field `id` is the issue key; use `recordId` for detail, update and
delete API paths. Create accepts `projectId`, `title`, optional `description`,
`status`, `priority`, `assignee`, and `dueDate` (YYYY-MM-DD). Updates allow
only editable fields, not project or key. Use enum values TODO, IN_PROGRESS,
IN_REVIEW, DONE; LOW, MEDIUM, HIGH, CRITICAL. Set optional text/date fields to
null to clear them.

After pulling Day 7, stop the backend and apply the migration with
`npx.cmd prisma migrate dev`, then run `npm.cmd run dev` (which now generates
the Prisma Client automatically before starting). No database reset needed.

Integration suite (dedicated migrated devtrack_test database only):
`npm.cmd run build`, then `npm.cmd run test:projects` and
`npm.cmd run test:issues`.

## Day 8: Kanban board

Switch between **List** and **Board** in the Issues section, or select Board
in the sidebar. Cards are grouped into To Do, In Progress, In Review and Done.
Search, project and priority filters work in both views; the status filter is
list-only so the board always shows all four workflow columns.

Drag an editable card to another column, or use its status selector on
touchscreen or keyboard. Status changes use the existing authenticated
`PATCH /api/issues/:recordId` endpoint with only `{"status":"IN_PROGRESS"}`
(or another supported enum value). The card, issue table, dashboard metrics
and project progress update after the server confirms the change.
Failed requests leave the card in its original column and show an error.
Only project owners and admins can move cards; shared read-only issues remain
visible. No new database migration or package is required.

Test locally: create an issue in a project you own, move it through each
column, refresh, verify the List view and progress counts, try the filters,
and confirm that read-only demo cards cannot be moved. The issue integration
suite also verifies status-only transitions, persistence and permission checks.

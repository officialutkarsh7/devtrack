# DevTrack

Project and issue management workspace built with Next.js, Express, TypeScript, PostgreSQL and Prisma.

The day-by-day sections describe the features at each milestone. The Day 9 section defines current project access, team permissions and issue assignment behavior.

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

## Day 9: Project teams and invitations

Owned projects and their issues are now private to the owner, global admins,
and accepted project members. Existing ownerless demo projects remain visible
to signed-in users (read-only unless explicitly granted contributor access).
Owners and admins can manage project settings and invitations. Project-level
contributors can create, edit, move and delete issues but cannot manage the
project or team. Viewers can read only. Pending invitations grant no access.

Open **Team** on a project card, enter the email of an existing DevTrack
account and select Contributor or Viewer. The recipient signs in and accepts
or declines under **Invitations** (refresh the dashboard to see new invites).
There is no external email delivery or email verification in this local MVP.
Members can see active teammate names; only managers see roster emails and
pending invitations. Managers can change roles or revoke membership.
Issue assignees are now linked user IDs (owner or active contributor only).
Legacy text labels stay intact until explicitly replaced or cleared. Removing
or downgrading a contributor clears their registered assignments. Team and
issue writes lock the same project row to serialize permission changes.

| Method | Endpoint | Access |
| --- | --- | --- |
| GET | /api/projects/:id/team | Owner, admin, active team member |
| POST | /api/projects/:id/team | Owner/admin; email and role |
| PATCH | /api/projects/:id/team/:userId | Owner/admin; role |
| DELETE | /api/projects/:id/team/:userId | Owner/admin |
| GET | /api/invitations | Signed-in recipient |
| PATCH | /api/invitations/:id | Signed-in recipient; accept boolean |

Issue creation/update accepts `assigneeId` (registered user ID or null) instead
of free-text `assignee`. No dependency changes. Apply the additive migration
with `npx.cmd prisma migrate dev` in backend, then restart both servers.
Do not reset the database. Test with two local accounts; run the project and
issue integration suites against a dedicated migrated devtrack_test database.

## Day 10: Comments and issue activity

Open an issue from its title in List or Board view. The details dialog now
has Comments and Activity tabs. Comments are plain text (1–2,000 characters)
with author and creation/edit timestamps. Owners, admins and contributors
may post; only the author may edit their own comment, and owners/admins may
moderate by deleting comments. Viewers and demo readers cannot write.

Activity records issue creation, status, priority and assignee changes, and
comment creation/edit/deletion. The server derives actor identity and time;
writes and history are saved in the same transaction. Automatic unassignment
on member downgrade/removal is recorded too. No-op updates create no extra
events. History begins with this feature (no fabricated historical events),
and does not retain comment bodies. Deleting an issue deletes its discussion
and history; this is an issue-level activity feed, not an immutable audit log.
Comments and history load 30 records at a time, newest first.

| Method | Endpoint | Access |
| --- | --- | --- |
| GET | /api/issues/:id/comments | Issue read access; optional before cursor |
| GET | /api/issues/:id/activity | Issue read access; optional before cursor |
| POST | /api/issues/:id/comments | Issue write access; body |
| PATCH | /api/issues/:id/comments/:commentId | Current issue write access and comment author |
| DELETE | /api/issues/:id/comments/:commentId | Current issue write access and author or owner/admin |

Apply the additive migration with `npx.cmd prisma migrate dev` in backend,
then restart both servers. No new packages or database reset needed.

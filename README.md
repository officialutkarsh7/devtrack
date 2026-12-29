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

# REST API reference

Base URL: `http://localhost:5000/api`. Authentication uses the `devtrack_session` HttpOnly cookie after login. Browser requests use credentials and the configured frontend origin. JSON responses normally contain `success` and `data` or `message`; health returns status and message.

| Method | Path | Access |
| --- | --- | --- |
| GET | /health | Public |
| POST | /auth/register | Public (name, email, password) |
| POST | /auth/login | Public (email, password) |
| GET | /auth/me | Authenticated |
| POST | /auth/logout | Authenticated |
| GET | /projects | Authenticated; authorized projects |
| POST | /projects | Authenticated |
| GET | /projects/:id | Project read access |
| PATCH, DELETE | /projects/:id | Owner/admin; delete empty only |
| GET | /issues | Authenticated; authorized issues |
| POST | /issues | Project write access |
| GET | /issues/:id | Project read access |
| PATCH, DELETE | /issues/:id | Project write access |
| GET | /projects/:id/team | Owner/admin/active member |
| POST | /projects/:id/team | Owner/admin (email, role) |
| PATCH, DELETE | /projects/:id/team/:userId | Owner/admin |
| GET | /invitations | Authenticated recipient |
| PATCH | /invitations/:id | Recipient (accept boolean; ID is project ID) |
| GET | /issues/:id/comments | Issue read access |
| POST | /issues/:id/comments | Issue write access (body) |
| PATCH | /issues/:id/comments/:commentId | Issue write access and author |
| DELETE | /issues/:id/comments/:commentId | Issue write access and author/owner/admin |
| GET | /issues/:id/activity | Issue read access |
| GET | /admin/users | Global administrator |

Issue paths use the database `recordId`, not the human-readable `id` (e.g. WEB-1). Create project: name, key, description, color. Create issue: projectId, title, description, status, priority, assigneeId, dueDate. Issue PATCH accepts editable fields only. Status: TODO, IN_PROGRESS, IN_REVIEW, DONE; priority: LOW, MEDIUM, HIGH, CRITICAL. Dates are YYYY-MM-DD; nullable fields may be cleared with null. Team roles: CONTRIBUTOR, VIEWER. Comments/activity support an optional `before` cursor (30 per page).

For detailed validation and behavior see [development milestones](development-log.md); later milestones supersede earlier permission rules.

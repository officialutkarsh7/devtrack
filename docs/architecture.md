# Architecture and data model

The Next.js App Router renders the workspace; client components maintain view, filters and dialogs. The frontend calls Express REST endpoints with credentialed requests. Server middleware verifies an HttpOnly JWT against the persisted session, applies origin controls and delegates validation, permissions and business logic to controllers/services. Prisma uses its PostgreSQL adapter to read/write stored records. The browser never accesses the database directly.

```mermaid
erDiagram
  USER ||--o{ SESSION : has
  USER o|--o{ PROJECT : owns
  USER ||--o{ PROJECT_MEMBER : joins
  PROJECT ||--o{ PROJECT_MEMBER : contains
  PROJECT ||--o{ ISSUE : contains
  USER o|--o{ ISSUE : assigned
  ISSUE ||--o{ ISSUE_COMMENT : contains
  ISSUE ||--o{ ISSUE_ACTIVITY : records
  USER o|--o{ ISSUE_COMMENT : authors
  USER o|--o{ ISSUE_ACTIVITY : acts
  USER {
    string id PK
    string email UK
    string passwordHash
    enum role
  }
  SESSION {
    string id PK
    string userId FK
    datetime expiresAt
  }
  PROJECT {
    string id PK
    string key UK
    string ownerId FK
    int nextIssueNumber
  }
  PROJECT_MEMBER {
    string projectId PK,FK
    string userId PK,FK
    enum role
    enum status
  }
  ISSUE {
    string id PK
    string identifier UK
    string projectId FK
    string assigneeId FK
    enum status
    enum priority
    datetime dueDate
  }
  ISSUE_COMMENT {
    string id PK
    string issueId FK
    string authorId FK
    string body
  }
  ISSUE_ACTIVITY {
    string id PK
    string issueId FK
    string actorId FK
    enum kind
  }
```

## Permission model

- Global ADMIN can administer projects; normal MEMBER can create and own projects.
- Owner/admin can update project settings and team membership.
- Active contributor can read and manage issues; viewer can read only. Pending invitations grant no access.
- Legacy ownerless demo projects remain visible to authenticated users; writes require appropriate permissions.
- Registered assignments require active contributor or owner; legacy text labels stay until changed.
- Project row locks coordinate role changes, issue numbering and issue writes. Activity records and issue writes share a transaction.
- Project deletion is blocked while issues remain; deleting an issue deletes its comments and history.

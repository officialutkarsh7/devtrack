import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import test from "node:test";

test("issue management and project-level write permissions", async (t) => {
  const databaseUrl = process.env.DEVTRACK_TEST_DATABASE_URL;
  assert.ok(databaseUrl, "Set DEVTRACK_TEST_DATABASE_URL to the dedicated local devtrack_test database.");
  const url = new URL(databaseUrl);
  assert.ok(["postgresql:", "postgres:"].includes(url.protocol));
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(url.hostname));
  assert.equal(url.pathname, "/devtrack_test", "Refusing to use a non-test database.");

  process.env.DATABASE_URL = databaseUrl;
  process.env.JWT_SECRET = randomBytes(48).toString("hex");
  process.env.NODE_ENV = "test";
  const origin = "http://localhost:3000";
  process.env.FRONTEND_ORIGIN = origin;

  const { default: app } = await import("../dist/app.js");
  const { default: prisma } = await import("../dist/lib/prisma.js");
  const server = app.listen(0, "127.0.0.1");
  const prefix = randomBytes(5).toString("hex");
  const key = "I" + prefix.slice(0, 8).toUpperCase();
  const emailList = ["owner", "other", "admin"].map((name) => `${name}-${prefix}@example.com`);
  const password = randomBytes(22).toString("hex");
  const ids = [];
  let first;
  let project;

  try {
    await once(server, "listening");
    const base = `http://127.0.0.1:${server.address().port}/api`;
    async function request(path, { method = "GET", cookie, body, requestOrigin = origin } = {}) {
      const response = await fetch(base + path, {
        method,
        headers: {
          Origin: requestOrigin,
          ...(cookie ? { Cookie: cookie } : {}),
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      return { status: response.status, body: await response.json(), cookie: response.headers.get("set-cookie")?.split(";")[0] };
    }
    async function account(email, admin = false) {
      const registered = await request("/auth/register", { method: "POST", body: { name: "Issue test user", email, password } });
      assert.equal(registered.status, 201);
      if (admin) await prisma.user.update({ where: { email }, data: { role: "ADMIN" } });
      const login = await request("/auth/login", { method: "POST", body: { email, password } });
      assert.equal(login.status, 200);
      assert.ok(login.cookie?.startsWith("devtrack_session="));
      return login.cookie;
    }
    const owner = await account(emailList[0]);
    const other = await account(emailList[1]);
    const admin = await account(emailList[2], true);
    const ownerId = (await request("/auth/me", { cookie: owner })).body.data.id;
    const otherId = (await request("/auth/me", { cookie: other })).body.data.id;
    const p = await request("/projects", { method: "POST", cookie: owner, body: { name: "Issue project", key } });
    assert.equal(p.status, 201);
    project = p.body.data;
    ids.push(project.id);

    await t.test("unauthenticated and untrusted-origin mutations are rejected", async () => {
      assert.equal((await request("/issues")).status, 401);
      assert.equal((await request("/issues", { method: "POST", body: { title: "Example", projectId: project.id } })).status, 401);
      assert.equal((await request("/issues", { method: "POST", cookie: owner, body: { title: "Example", projectId: project.id }, requestOrigin: "http://untrusted.example" })).status, 403);
    });

    await t.test("invalid payloads, dates and nonexistent projects are rejected", async () => {
      const valid = { title: "Valid issue", projectId: project.id };
      for (const body of [
        { ...valid, title: "X" }, { ...valid, status: "INVALID" },
        { ...valid, priority: "INVALID" }, { ...valid, dueDate: "2027-02-30" },
        { ...valid, identifier: "INJECTED" }, { ...valid, assignee: "x".repeat(101) },
      ]) assert.equal((await request("/issues", { method: "POST", cookie: owner, body })).status, 400);
      assert.equal((await request("/issues", { method: "POST", cookie: owner, body: { ...valid, projectId: "nonexistent" } })).status, 404);
    });

    await t.test("another member cannot create issues in the owner's project", async () => {
      assert.equal((await request("/issues", { method: "POST", cookie: other, body: { projectId: project.id, title: "Forbidden" } })).status, 403);
    });

    await t.test("issue creation persists fields and generates a readable key", async () => {
      const created = await request("/issues", { method: "POST", cookie: owner, body: {
        projectId: project.id, title: "First issue", description: "Reproduction steps", priority: "HIGH",
        status: "IN_PROGRESS", assigneeId: ownerId, dueDate: "2027-01-15",
      } });
      assert.equal(created.status, 201, JSON.stringify(created.body));
      first = created.body.data;
      assert.equal(first.id, key + "-1");
      assert.equal(first.status, "In Progress");
      assert.equal(first.priority, "High");
      assert.equal(first.dueDate, "2027-01-15");
      assert.equal(first.canManage, true);
      assert.ok(first.recordId);
      assert.equal((await prisma.issue.findUniqueOrThrow({ where: { id: first.recordId } })).assigneeId, ownerId);
    });

    await t.test("list/detail keep private projects hidden from outsiders", async () => {
      const listed = await request("/issues", { cookie: other });
      assert.equal(listed.status, 200);
      assert.ok(!listed.body.data.some((item) => item.recordId === first.recordId));
      assert.equal((await request(`/issues/${first.recordId}`, { cookie: other })).status, 404);
      const detail = await request(`/issues/${first.recordId}`, { cookie: owner });
      assert.equal(detail.status, 200);
      assert.equal(detail.body.data.description, "Reproduction steps");
      assert.equal((await request("/issues/nonexistent", { cookie: owner })).status, 404);
    });

    await t.test("another member cannot edit or delete an issue", async () => {
      assert.equal((await request(`/issues/${first.recordId}`, { method: "PATCH", cookie: other, body: { title: "Forbidden" } })).status, 403);
      assert.equal((await request(`/issues/${first.recordId}`, { method: "DELETE", cookie: other })).status, 403);
    });

    await t.test("owner updates status, priority, clears optional fields; key and project are immutable", async () => {
      for (const body of [{ projectId: "other" }, { identifier: "OTHER" }, {}, { dueDate: "bad" }]) {
        assert.equal((await request(`/issues/${first.recordId}`, { method: "PATCH", cookie: owner, body })).status, 400);
      }
      const updated = await request(`/issues/${first.recordId}`, { method: "PATCH", cookie: owner, body: {
        title: "Updated issue", description: null, assigneeId: null, dueDate: null, status: "DONE", priority: "CRITICAL",
      } });
      assert.equal(updated.status, 200);
      assert.equal(updated.body.data.status, "Done");
      assert.equal(updated.body.data.priority, "Critical");
      assert.equal(updated.body.data.id, first.id);
      assert.equal(updated.body.data.dueDate, null);
      assert.equal(updated.body.data.assignee, null);
      assert.equal(updated.body.data.description, null);
    });

    await t.test("board status-only moves persist and preserve all other fields", async () => {
      const path = `/issues/${first.recordId}`;
      const before = (await request(path, { cookie: owner })).body.data;
      for (const [status, label] of Object.entries({
        TODO: "To Do", IN_PROGRESS: "In Progress", IN_REVIEW: "In Review", DONE: "Done",
      })) {
        const moved = await request(path, { method: "PATCH", cookie: owner, body: { status } });
        assert.equal(moved.status, 200);
        assert.deepEqual(moved.body.data, { ...before, status: label });
        assert.deepEqual((await request(path, { cookie: owner })).body.data, moved.body.data);
        assert.equal((await prisma.issue.findUniqueOrThrow({ where: { id: first.recordId } })).status, status);
      }
      assert.equal((await request(path, { method: "PATCH", cookie: other, body: { status: "TODO" } })).status, 403);
      assert.equal((await request(path, { method: "PATCH", cookie: owner, body: { status: "INVALID" } })).status, 400);
      assert.equal((await request(path, { cookie: owner })).body.data.status, "Done");
    });

    await t.test("activity is private, records creation and tracked changes, and ignores no-op edits", async () => {
      const path = `/issues/${first.recordId}`;
      assert.equal((await request(path + "/activity")).status, 401);
      assert.equal((await request(path + "/activity", { cookie: other })).status, 404);
      assert.equal((await request(path + "/comments", { cookie: other })).status, 404);
      const result = await request(path + "/activity", { cookie: owner });
      assert.equal(result.status, 200);
      const items = result.body.data.items;
      assert.ok(items.some(e => e.kind === "ISSUE_CREATED"));
      assert.ok(items.some(e => e.kind === "STATUS_CHANGED" && e.fromValue === "In Progress" && e.toValue === "Done"));
      assert.ok(items.some(e => e.kind === "PRIORITY_CHANGED" && e.fromValue === "High" && e.toValue === "Critical"));
      assert.ok(items.some(e => e.kind === "ASSIGNEE_CHANGED" && e.fromValue && e.toValue === null));
      assert.ok(items.every(e => e.actorName && e.createdAt));
      assert.equal((await request(path, { method: "PATCH", cookie: owner, body: { status: "DONE" } })).status, 200);
      assert.equal((await request(path + "/activity", { cookie: owner })).body.data.items.length, items.length);
    });

    let ownerComment;
    await t.test("owner comments are validated, persisted and attributed by server", async () => {
      const path = `/issues/${first.recordId}/comments`;
      assert.equal((await request(path, { method: "POST", body: { body: "Hello" } })).status, 401);
      assert.equal((await request(path, { method: "POST", cookie: other, body: { body: "Forbidden" } })).status, 404);
      assert.equal((await request(path, { method: "POST", cookie: owner, body: { body: "Hello" }, requestOrigin: "https://example.org" })).status, 403);
      for (const body of [{ body: "  " }, { body: "x".repeat(2001) }, { body: "Hello", authorId: otherId }]) {
        assert.equal((await request(path, { method: "POST", cookie: owner, body })).status, 400);
      }
      const added = await request(path, { method: "POST", cookie: owner, body: { body: "  Owner update  " } });
      assert.equal(added.status, 201);
      ownerComment = added.body.data;
      assert.equal(ownerComment.body, "Owner update");
      assert.equal(ownerComment.canEdit, true);
      assert.equal(ownerComment.canDelete, true);
      assert.equal((await prisma.issueComment.findUniqueOrThrow({ where: { id: ownerComment.id } })).authorId, ownerId);
    });

    await t.test("concurrent creations get distinct sequential IDs and default fields", async () => {
      const results = await Promise.all(Array.from({ length: 5 }, (_, i) =>
        request("/issues", { method: "POST", cookie: owner, body: { title: "Concurrent " + i, projectId: project.id } })
      ));
      for (const result of results) {
        assert.equal(result.status, 201, JSON.stringify(result.body));
        assert.equal(result.body.data.status, "To Do");
        assert.equal(result.body.data.priority, "Medium");
      }
      assert.deepEqual(results.map((r) => r.body.data.id).sort(),
        [2, 3, 4, 5, 6].map((n) => key + "-" + n));
    });

    await t.test("invitations require owner/admin, are private to the recipient, and can be declined", async () => {
      const path = `/projects/${project.id}/team`;
      const invite = { email: emailList[1], role: "VIEWER" };
      assert.equal((await request(path, { cookie: other })).status, 403);
      assert.equal((await request(path, { method: "POST", cookie: other, body: invite })).status, 403);
      assert.equal((await request(path, { method: "POST", cookie: owner, body: { ...invite, role: "ADMIN" } })).status, 400);
      assert.equal((await request(path, { method: "POST", cookie: owner, body: { ...invite, email: emailList[0] } })).status, 409);
      assert.equal((await request(path, { method: "POST", cookie: owner, body: invite })).status, 201);
      assert.equal((await request(path, { method: "POST", cookie: owner, body: invite })).status, 409);
      assert.equal((await request("/invitations", { cookie: owner })).body.data.length, 0);
      assert.equal((await request("/invitations", { cookie: other })).body.data[0].projectId, project.id);
      assert.equal((await request(`/invitations/${project.id}`, { method: "PATCH", cookie: owner, body: { accept: true } })).status, 404);
      assert.equal((await request(`/projects/${project.id}`, { cookie: other })).status, 404);
      assert.equal((await request(`/issues/${first.recordId}`, { method: "PATCH", cookie: owner, body: { assigneeId: otherId } })).status, 400);
      assert.equal((await request(`/invitations/${project.id}`, { method: "PATCH", cookie: other, body: { accept: false } })).status, 200);
      assert.equal((await request("/invitations", { cookie: other })).body.data.length, 0);
      assert.equal((await request(path, { method: "POST", cookie: owner, body: invite })).status, 201);
    });

    await t.test("accepted viewer can read but cannot modify or assign issues", async () => {
      assert.equal((await request(`/invitations/${project.id}`, { method: "PATCH", cookie: other, body: { accept: true } })).status, 200);
      assert.equal((await request(`/invitations/${project.id}`, { method: "PATCH", cookie: other, body: { accept: true } })).status, 404);
      const p = await request(`/projects/${project.id}`, { cookie: other });
      assert.equal(p.body.data.accessRole, "VIEWER");
      assert.equal(p.body.data.canManageIssues, false);
      const issue = await request(`/issues/${first.recordId}`, { cookie: other });
      assert.equal(issue.status, 200);
      assert.equal(issue.body.data.canManage, false);
      assert.equal((await request(`/issues/${first.recordId}`, { method: "PATCH", cookie: other, body: { status: "TODO" } })).status, 403);
      assert.equal((await request(`/issues/${first.recordId}`, { method: "PATCH", cookie: owner, body: { assigneeId: otherId } })).status, 400);
      const comments = await request(`/issues/${first.recordId}/comments`, { cookie: other });
      assert.equal(comments.status, 200);
      assert.equal(comments.body.data.canComment, false);
      assert.equal(comments.body.data.items[0].canEdit, false);
      assert.equal((await request(`/issues/${first.recordId}/comments`, { method: "POST", cookie: other, body: { body: "No" } })).status, 403);
      assert.equal((await request(`/issues/${first.recordId}/activity`, { cookie: other })).status, 200);
      const team = await request(`/projects/${project.id}/team`, { cookie: other });
      assert.equal(team.status, 200);
      assert.ok(team.body.data.members.every(m => m.email === null));
    });

    await t.test("contributor can edit issues and be assigned, but cannot administer the team or project", async () => {
      const member = `/projects/${project.id}/team/${otherId}`;
      assert.equal((await request(member, { method: "PATCH", cookie: owner, body: { role: "CONTRIBUTOR" } })).status, 200);
      const p = await request(`/projects/${project.id}`, { cookie: other });
      assert.equal(p.body.data.canManageIssues, true);
      assert.equal(p.body.data.canManage, false);
      assert.equal((await request(member, { method: "PATCH", cookie: other, body: { role: "VIEWER" } })).status, 403);
      assert.equal((await request(`/projects/${project.id}`, { method: "PATCH", cookie: other, body: { name: "No" } })).status, 403);
      const update = await request(`/issues/${first.recordId}`, { method: "PATCH", cookie: other, body: { status: "IN_PROGRESS", assigneeId: otherId } });
      assert.equal(update.status, 200);
      assert.equal(update.body.data.assigneeId, otherId);
      assert.equal((await prisma.issue.findUniqueOrThrow({ where: { id: first.recordId } })).assigneeId, otherId);
      const created = await request("/issues", { method: "POST", cookie: other, body: { projectId: project.id, title: "Contributor issue" } });
      assert.equal(created.status, 201);
      assert.equal((await request(`/issues/${created.body.data.recordId}`, { method: "DELETE", cookie: other })).status, 200);
      // The removed issue number is intentionally not reused; later assertion accounts for it.
    });

    await t.test("comment authors may edit/delete; owners can moderate without impersonation", async () => {
      const path = `/issues/${first.recordId}/comments`;
      const created = await request(path, { method: "POST", cookie: other, body: { body: "Contributor update" } });
      assert.equal(created.status, 201);
      const comment = created.body.data;
      const target = path + "/" + comment.id;
      assert.equal((await request(path + "/" + ownerComment.id, { method: "PATCH", cookie: other, body: { body: "Impersonation" } })).status, 403);
      assert.equal((await request(path + "/" + ownerComment.id, { method: "DELETE", cookie: other })).status, 403);
      assert.equal((await request(target, { method: "PATCH", cookie: owner, body: { body: "Impersonation" } })).status, 403);
      const edit = await request(target, { method: "PATCH", cookie: other, body: { body: "Revised update" } });
      assert.equal(edit.status, 200);
      assert.equal(edit.body.data.body, "Revised update");
      assert.equal((await request(target, { method: "DELETE", cookie: owner })).status, 200);
      assert.equal(await prisma.issueComment.findUnique({ where: { id: comment.id } }), null);
      const events = (await request(`/issues/${first.recordId}/activity`, { cookie: other })).body.data.items;
      for (const kind of ["COMMENT_ADDED", "COMMENT_EDITED", "COMMENT_DELETED"]) assert.ok(events.some(e => e.kind === kind));
      assert.ok(events.every(e => !Object.hasOwn(e, "body")));
      assert.equal((await request(path + "/" + ownerComment.id, { method: "PATCH", cookie: owner, body: { body: "Owner revised" } })).status, 200);
    });

    await t.test("comment/history pagination is bounded and cursors cannot cross issues", async () => {
      const path = `/issues/${first.recordId}/comments`;
      for (let i = 0; i < 31; i++) {
        assert.equal((await request(path, { method: "POST", cookie: owner, body: { body: "Page comment " + i } })).status, 201);
      }
      const page = (await request(path, { cookie: owner })).body.data;
      assert.equal(page.items.length, 30);
      assert.ok(page.nextCursor);
      const next = (await request(path + "?before=" + page.nextCursor, { cookie: owner })).body.data;
      assert.equal(next.items.length, 2);
      assert.equal(next.nextCursor, null);
      assert.equal(new Set([...page.items, ...next.items].map(c => c.id)).size, 32);
      const history = `/issues/${first.recordId}/activity`;
      const events = (await request(history, { cookie: owner })).body.data;
      assert.equal(events.items.length, 30);
      assert.ok(events.nextCursor);
      const more = (await request(history + "?before=" + events.nextCursor, { cookie: owner })).body.data;
      assert.ok(more.items.length > 0);
      assert.equal(new Set([...events.items, ...more.items].map(e => e.id)).size, events.items.length + more.items.length);
      const another = await prisma.issue.findFirst({ where: { projectId: project.id, id: { not: first.recordId } } });
      assert.equal((await request(`/issues/${another.id}/comments?before=${page.nextCursor}`, { cookie: owner })).status, 400);
      assert.equal((await request(`/issues/${another.id}/comments/${ownerComment.id}`, { method: "DELETE", cookie: owner })).status, 404);
    });

    await t.test("downgrade and removal clear assignments and revoke write/read access", async () => {
      const member = `/projects/${project.id}/team/${otherId}`;
      const issue = `/issues/${first.recordId}`;
      assert.equal((await request(member, { method: "PATCH", cookie: admin, body: { role: "VIEWER" } })).status, 200);
      assert.equal((await request(issue, { cookie: owner })).body.data.assigneeId, null);
      assert.equal((await request(issue, { method: "PATCH", cookie: other, body: { status: "TODO" } })).status, 403);
      assert.equal((await request(member, { method: "PATCH", cookie: owner, body: { role: "CONTRIBUTOR" } })).status, 200);
      assert.equal((await request(issue, { method: "PATCH", cookie: owner, body: { assigneeId: otherId } })).status, 200);
      assert.equal((await request(member, { method: "DELETE", cookie: owner })).status, 200);
      assert.equal((await request(issue, { cookie: owner })).body.data.assigneeId, null);
      assert.equal((await request(issue, { cookie: other })).status, 404);
      assert.equal((await request(issue, { method: "PATCH", cookie: other, body: { status: "TODO" } })).status, 403);
      assert.equal((await request(issue + "/comments", { cookie: other })).status, 404);
      assert.equal((await request(issue + "/activity", { cookie: other })).status, 404);
      assert.ok(await prisma.issueActivity.count({ where: { issueId: first.recordId, kind: "ASSIGNEE_CHANGED", toValue: null } }) >= 3);
    });

    await t.test("admin can edit and delete other users' issues", async () => {
      assert.equal((await request(`/issues/${first.recordId}`, { method: "PATCH", cookie: admin, body: { status: "IN_REVIEW" } })).status, 200);
      assert.equal((await request(`/issues/${first.recordId}`, { method: "DELETE", cookie: admin })).status, 200);
      assert.equal((await request(`/issues/${first.recordId}`, { cookie: owner })).status, 404);
      assert.equal(await prisma.issueComment.count({ where: { issueId: first.recordId } }), 0);
      assert.equal(await prisma.issueActivity.count({ where: { issueId: first.recordId } }), 0);
    });

    await t.test("deleted number is not reused; project with issues cannot be deleted", async () => {
      const result = await request("/issues", { method: "POST", cookie: owner, body: { title: "After deletion", projectId: project.id } });
      assert.equal(result.status, 201);
      assert.equal(result.body.data.id, key + "-8");
      assert.equal((await request(`/projects/${project.id}`, { method: "DELETE", cookie: owner })).status, 409);
      const removed = await request(`/issues/${result.body.data.recordId}`, { method: "DELETE", cookie: owner });
      assert.equal(removed.status, 200);
      assert.equal((await request(`/issues/${result.body.data.recordId}`, { method: "DELETE", cookie: owner })).status, 404);
    });

    await t.test("seeded projects are admin-managed and allocator respects existing seed numbers", async () => {
      // Separate fixture models a migrated legacy project with existing numbered issues.
      const legacy = await prisma.project.create({ data: { name: "Legacy", key: "L" + key.slice(1), nextIssueNumber: 105 } });
      ids.push(legacy.id);
      await prisma.issue.create({ data: { identifier: legacy.key + "-104", title: "Old issue", projectId: legacy.id } });
      assert.equal((await request("/issues", { method: "POST", cookie: owner, body: { title: "New", projectId: legacy.id } })).status, 403);
      const result = await request("/issues", { method: "POST", cookie: admin, body: { title: "New", projectId: legacy.id } });
      assert.equal(result.status, 201);
      assert.equal(result.body.data.id, legacy.key + "-105");
    });
  } finally {
    try {
      if (ids.length) {
        await prisma.issue.deleteMany({ where: { projectId: { in: ids } } });
        await prisma.project.deleteMany({ where: { id: { in: ids } } });
      }
      await prisma.user.deleteMany({ where: { email: { in: emailList } } });
    } finally {
      await new Promise((resolve) => server.close(resolve));
      await prisma.$disconnect();
    }
  }
});

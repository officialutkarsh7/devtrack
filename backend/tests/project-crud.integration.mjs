// Run only against a dedicated, migrated devtrack_test database.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import test from "node:test";

test("project CRUD and authorization", async (t) => {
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
  const key = "T" + prefix.slice(0, 8).toUpperCase();
  const emailList = ["owner", "member", "admin"].map((name) => `${name}-${prefix}@example.com`);
  const password = randomBytes(22).toString("hex");
  let projectId;
  let legacyProjectId;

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
      return {
        status: response.status,
        body: await response.json(),
        cookie: response.headers.get("set-cookie")?.split(";")[0],
      };
    }

    async function account(email, admin = false) {
      const registration = await request("/auth/register", {
        method: "POST", body: { name: "CRUD test user", email, password },
      });
      assert.equal(registration.status, 201);
      if (admin) await prisma.user.update({ where: { email }, data: { role: "ADMIN" } });
      const login = await request("/auth/login", { method: "POST", body: { email, password } });
      assert.equal(login.status, 200);
      assert.ok(login.cookie?.startsWith("devtrack_session="));
      return { cookie: login.cookie, id: registration.body.data.id };
    }

    const owner = await account(emailList[0]);
    const member = await account(emailList[1]);
    const admin = await account(emailList[2], true);

    await t.test("unauthenticated access is rejected", async () => {
      assert.equal((await request("/projects")).status, 401);
      assert.equal((await request("/projects", { method: "POST", body: { name: "Nope", key } })).status, 401);
    });

    await t.test("invalid, injected and untrusted-origin input is rejected", async () => {
      for (const body of [{ name: "X", key }, { name: "Valid", key: "!" }, { name: "Valid", key, color: "red" }, { name: "Valid", key, ownerId: member.id }]) {
        assert.equal((await request("/projects", { method: "POST", cookie: owner.cookie, body })).status, 400);
      }
      assert.equal((await request("/projects", { method: "POST", cookie: owner.cookie, body: { name: "Valid", key }, requestOrigin: "http://untrusted.example" })).status, 403);
    });

    await t.test("member creates a persistent project", async () => {
      const result = await request("/projects", { method: "POST", cookie: owner.cookie, body: { name: "Initial", key: key.toLowerCase(), description: "Test description", color: "#6ee7b7" } });
      assert.equal(result.status, 201, JSON.stringify(result.body));
      projectId = result.body.data.id;
      assert.equal(result.body.data.key, key);
      assert.equal(result.body.data.canManage, true);
      assert.equal((await prisma.project.findUniqueOrThrow({ where: { id: projectId } })).ownerId, owner.id);
      assert.equal(Object.hasOwn(result.body.data, "ownerId"), false);
    });

    await t.test("duplicate key is a conflict", async () => {
      assert.equal((await request("/projects", { method: "POST", cookie: member.cookie, body: { name: "Duplicate", key } })).status, 409);
    });

    await t.test("list and detail return stable IDs and correct management flags", async () => {
      const list = await request("/projects", { cookie: owner.cookie });
      assert.equal(list.status, 200);
      assert.equal(list.body.data.find((p) => p.id === projectId)?.canManage, true);
      const detail = await request(`/projects/${projectId}`, { cookie: member.cookie });
      assert.equal(detail.status, 404);
      const others = await request("/projects", { cookie: member.cookie });
      assert.ok(!others.body.data.some(p => p.id === projectId));
      assert.equal((await request("/projects/nonexistent", { cookie: owner.cookie })).status, 404);
    });

    await t.test("other members cannot update or delete the project", async () => {
      assert.equal((await request(`/projects/${projectId}`, { method: "PATCH", cookie: member.cookie, body: { name: "Forbidden" } })).status, 403);
      assert.equal((await request(`/projects/${projectId}`, { method: "DELETE", cookie: member.cookie })).status, 403);
    });

    await t.test("owner can update editable fields but not key or ownership", async () => {
      for (const body of [{ key: "NEW" }, {}, { ownerId: member.id }]) {
        assert.equal((await request(`/projects/${projectId}`, { method: "PATCH", cookie: owner.cookie, body })).status, 400);
      }
      const updated = await request(`/projects/${projectId}`, { method: "PATCH", cookie: owner.cookie, body: { name: "Updated", color: "#123abc", description: null } });
      assert.equal(updated.status, 200);
      assert.equal(updated.body.data.name, "Updated");
      assert.equal(updated.body.data.key, key);
      assert.equal(updated.body.data.description, null);
    });

    await t.test("admin can update other projects, including legacy seed projects", async () => {
      const updated = await request(`/projects/${projectId}`, { method: "PATCH", cookie: admin.cookie, body: { name: "Admin updated" } });
      assert.equal(updated.status, 200);
      const legacy = await prisma.project.create({ data: { name: "Legacy test", key: "L" + key.slice(1) } });
      legacyProjectId = legacy.id;
      assert.equal((await request(`/projects/${legacy.id}`, { method: "PATCH", cookie: member.cookie, body: { name: "No" } })).status, 403);
      assert.equal((await request(`/projects/${legacy.id}`, { method: "PATCH", cookie: admin.cookie, body: { name: "Legacy updated" } })).status, 200);
      assert.equal((await request(`/projects/${legacy.id}`, { method: "DELETE", cookie: admin.cookie })).status, 200);
    });

    await t.test("issue association remains stable and deletion is blocked while issues exist", async () => {
      await prisma.issue.create({ data: { identifier: key + "-1", title: "Blocking issue", projectId } });
      const issues = await request("/issues", { cookie: owner.cookie });
      assert.equal(issues.status, 200);
      const issue = issues.body.data.find((item) => item.projectId === projectId);
      assert.equal(issue?.project, "Admin updated");
      assert.equal((await request(`/projects/${projectId}`, { method: "DELETE", cookie: admin.cookie })).status, 409);
      assert.ok(await prisma.project.findUnique({ where: { id: projectId } }));
      await prisma.issue.deleteMany({ where: { projectId } });
    });

    await t.test("owner deletes an empty project; subsequent reads return 404", async () => {
      assert.equal((await request(`/projects/${projectId}`, { method: "DELETE", cookie: owner.cookie })).status, 200);
      assert.equal((await request(`/projects/${projectId}`, { cookie: owner.cookie })).status, 404);
      assert.equal((await request(`/projects/${projectId}`, { method: "DELETE", cookie: owner.cookie })).status, 404);
    });
  } finally {
    try {
      const ids = [projectId, legacyProjectId].filter(Boolean);
      if (ids.length) {
        await prisma.issue.deleteMany({ where: { projectId: { in: ids } } });
        await prisma.project.deleteMany({ where: { id: { in: ids } } });
      }
      await prisma.user.deleteMany({ where: { email: { in: emailList } } });
    } finally {
      server.close();
      await prisma.$disconnect();
    }
  }
});

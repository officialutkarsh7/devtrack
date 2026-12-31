import type { Prisma } from "../generated/prisma/client.js";

export type Actor = { id: string; role: "ADMIN" | "MEMBER" };
export const accessFields = {
  ownerId: true,
  members: { select: { userId: true, role: true, status: true } },
} as const;
type AccessRecord = Prisma.ProjectGetPayload<{ select: typeof accessFields }>;

export function projectRole(project: AccessRecord, actor: Actor) {
  if (actor.role === "ADMIN") return "ADMIN" as const;
  if (project.ownerId === actor.id) return "OWNER" as const;
  return project.members.find(m => m.userId === actor.id && m.status === "ACTIVE")?.role
    ?? (project.ownerId === null ? "DEMO" as const : null);
}
export function readableProjects(actor: Actor): Prisma.ProjectWhereInput {
  return actor.role === "ADMIN" ? {} : { OR: [
    { ownerId: null }, { ownerId: actor.id },
    { members: { some: { userId: actor.id, status: "ACTIVE" } } },
  ] };
}
export function mayWriteIssues(project: AccessRecord, actor: Actor) {
  const role = projectRole(project, actor);
  return role === "ADMIN" || role === "OWNER" || role === "CONTRIBUTOR";
}
export function mayManageTeam(project: AccessRecord, actor: Actor) {
  const role = projectRole(project, actor);
  return role === "ADMIN" || role === "OWNER";
}
// Serialize team mutations and issue writes per project, so revocation and
// assignment validation cannot race each other.
export async function lockProject(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "Project" WHERE "id" = ${id} FOR UPDATE`;
}

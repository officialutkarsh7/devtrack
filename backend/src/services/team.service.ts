import prisma from "../lib/prisma.js";
import { recordActivities } from "./activity.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { accessFields, lockProject, mayManageTeam, projectRole, type Actor } from "./access.service.js";

export class TeamError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}
type TeamRole = "CONTRIBUTOR" | "VIEWER";
const userSelect = { id: true, name: true, email: true } as const;
const teamSelect = {
  id: true, ...accessFields, owner: { select: userSelect },
} as const;
async function lockedManager(tx: Prisma.TransactionClient, id: string, actor: Actor) {
  await lockProject(tx, id);
  const project = await tx.project.findUnique({ where: { id }, select: teamSelect });
  if (!project || !mayManageTeam(project, actor)) throw new TeamError(403, "Only owner or admin can manage the team");
  return project;
}
export async function getTeam(id: string, actor: Actor) {
  const project = await prisma.project.findUnique({ where: { id }, select: {
    id: true, ownerId: true, owner: { select: userSelect },
    members: { select: { userId: true, role: true, status: true, user: { select: userSelect } }, orderBy: { createdAt: "asc" } },
  } });
  if (!project) throw new TeamError(404, "Project not found");
  const role = projectRole(project, actor);
  if (!role || role === "DEMO") throw new TeamError(403, "Team access required");
  const manage = mayManageTeam(project, actor);
  return {
    canManage: manage,
    members: [
      ...(project.owner ? [{ userId: project.owner.id, name: project.owner.name, email: manage ? project.owner.email : null, role: "OWNER", status: "ACTIVE" }] : []),
      ...project.members.filter(m => manage || m.status === "ACTIVE").map(m => ({
        userId: m.userId, name: m.user.name, email: manage ? m.user.email : null, role: m.role, status: m.status,
      })),
    ],
  };
}
export async function inviteMember(id: string, email: string, role: TeamRole, actor: Actor) {
  await prisma.$transaction(async tx => {
    const project = await lockedManager(tx, id, actor);
    const user = await tx.user.findUnique({ where: { email }, select: { id: true } });
    if (!user) throw new TeamError(404, "No registered account with that email");
    if (user.id === project.ownerId) throw new TeamError(409, "The owner already belongs to this project");
    if (await tx.projectMember.findUnique({ where: { projectId_userId: { projectId: id, userId: user.id } } })) {
      throw new TeamError(409, "User is already a member or has a pending invitation");
    }
    await tx.projectMember.create({ data: { projectId: id, userId: user.id, role } });
  });
}
export async function listInvitations(actor: Actor) {
  return prisma.projectMember.findMany({ where: { userId: actor.id, status: "INVITED" },
    select: { projectId: true, role: true, project: { select: { name: true, key: true, owner: { select: { name: true } } } } },
    orderBy: { createdAt: "asc" },
  });
}
export async function respondInvitation(id: string, accept: boolean, actor: Actor) {
  await prisma.$transaction(async tx => {
    await lockProject(tx, id);
    const where = { projectId: id, userId: actor.id, status: "INVITED" as const };
    const result = accept
      ? await tx.projectMember.updateMany({ where, data: { status: "ACTIVE" } })
      : await tx.projectMember.deleteMany({ where });
    if (!result.count) throw new TeamError(404, "Pending invitation not found");
  });
}
export async function changeMember(id: string, userId: string, role: TeamRole | null, actor: Actor) {
  await prisma.$transaction(async tx => {
    await lockedManager(tx, id, actor);
    const where = { projectId: id, userId };
    const result = role === null ? await tx.projectMember.deleteMany({ where }) :
      await tx.projectMember.updateMany({ where, data: { role } });
    if (!result.count) throw new TeamError(404, "Team member not found");
    // A revoked or read-only member must not remain assigned to issues.
    if (role !== "CONTRIBUTOR") {
      const assigned = await tx.issue.findMany({ where: { projectId: id, assigneeId: userId }, select: { id: true, assignedUser: { select: { name: true } } } });
      await tx.issue.updateMany({ where: { projectId: id, assigneeId: userId }, data: { assigneeId: null, assignee: null } });
      await recordActivities(tx, actor, assigned.map(issue => ({ issueId: issue.id, kind: "ASSIGNEE_CHANGED", fromValue: issue.assignedUser?.name ?? null, toValue: null })));
    }
  });
}

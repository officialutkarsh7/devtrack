import prisma from "../lib/prisma.js";
import type { CreateIssueInput, UpdateIssueInput } from "../validation/issue.schema.js";
import { recordActivities, type ActivityEvent } from "./activity.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { accessFields, lockProject, mayWriteIssues, readableProjects, type Actor } from "./access.service.js";

const statusLabels = { TODO: "To Do", IN_PROGRESS: "In Progress", IN_REVIEW: "In Review", DONE: "Done" };
const priorityLabels = { LOW: "Low", MEDIUM: "Medium", HIGH: "High", CRITICAL: "Critical" };
const issueInclude = {
  project: { select: { id: true, name: true, key: true, ...accessFields } },
  assignedUser: { select: { id: true, name: true } },
} as const;
type IssueRecord = Prisma.IssueGetPayload<{ include: typeof issueInclude }>;

export class IssueError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}
function issueView(issue: IssueRecord, actor: Actor) {
  return {
    id: issue.identifier, recordId: issue.id, title: issue.title, description: issue.description,
    project: issue.project.name, projectId: issue.projectId,
    status: statusLabels[issue.status], priority: priorityLabels[issue.priority],
    assignee: issue.assignedUser?.name ?? issue.assignee,
    assigneeId: issue.assigneeId,
    dueDate: issue.dueDate?.toISOString().slice(0, 10) ?? null,
    canManage: mayWriteIssues(issue.project, actor),
  };
}
function dateValue(value: string | null | undefined) {
  return value ? new Date(value + "T00:00:00.000Z") : null;
}
async function writableProject(tx: Prisma.TransactionClient, id: string, actor: Actor) {
  await lockProject(tx, id);
  const project = await tx.project.findUnique({ where: { id }, select: { id: true, ...accessFields } });
  if (!project) throw new IssueError(404, "Project not found");
  if (!mayWriteIssues(project, actor)) throw new IssueError(403, "Project issue write access required");
  return project;
}
function validateAssignee(project: Prisma.ProjectGetPayload<{ select: typeof accessFields }>, id: string | null | undefined) {
  if (id && project.ownerId !== id && !project.members.some(m => m.userId === id && m.status === "ACTIVE" && m.role === "CONTRIBUTOR")) {
    throw new IssueError(400, "Assignee must be the project owner or an active contributor");
  }
}
export async function getIssues(actor: Actor) {
  const issues = await prisma.issue.findMany({
    where: { project: readableProjects(actor) }, include: issueInclude,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return issues.map(issue => issueView(issue, actor));
}
export async function readIssue(id: string, actor: Actor) {
  const issue = await prisma.issue.findFirst({ where: { id, project: readableProjects(actor) }, include: issueInclude });
  if (!issue) throw new IssueError(404, "Issue not found");
  return issueView(issue, actor);
}
export async function insertIssue(input: CreateIssueInput, actor: Actor) {
  return prisma.$transaction(async tx => {
    const project = await writableProject(tx, input.projectId, actor);
    validateAssignee(project, input.assigneeId);
    const allocation = await tx.project.update({
      where: { id: project.id }, data: { nextIssueNumber: { increment: 1 } },
      select: { key: true, nextIssueNumber: true },
    });
    const issue = await tx.issue.create({ data: {
      identifier: allocation.key + "-" + (allocation.nextIssueNumber - 1),
      title: input.title, description: input.description || null, status: input.status,
      priority: input.priority, assigneeId: input.assigneeId ?? null,
      dueDate: dateValue(input.dueDate), projectId: project.id,
    }, include: issueInclude });
    await recordActivities(tx, actor, [{ issueId: issue.id, kind: "ISSUE_CREATED" }]);
    return issueView(issue, actor);
  });
}
export async function editIssue(id: string, input: UpdateIssueInput, actor: Actor) {
  return prisma.$transaction(async tx => {
    const current = await tx.issue.findUnique({ where: { id }, select: { projectId: true } });
    if (!current) throw new IssueError(404, "Issue not found");
    const project = await writableProject(tx, current.projectId, actor);
    validateAssignee(project, input.assigneeId);
    // Re-read after the project lock so history reflects the actual previous state.
    const before = await tx.issue.findUniqueOrThrow({ where: { id }, include: issueInclude });
    const issue = await tx.issue.update({ where: { id }, data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description || null } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.priority !== undefined ? { priority: input.priority } : {}),
      ...(input.assigneeId !== undefined ? { assigneeId: input.assigneeId, assignee: null } : {}),
      ...(input.dueDate !== undefined ? { dueDate: dateValue(input.dueDate) } : {}),
    }, include: issueInclude });
    const events: ActivityEvent[] = [];
    if (before.status !== issue.status) events.push({ issueId: id, kind: "STATUS_CHANGED", fromValue: statusLabels[before.status], toValue: statusLabels[issue.status] });
    if (before.priority !== issue.priority) events.push({ issueId: id, kind: "PRIORITY_CHANGED", fromValue: priorityLabels[before.priority], toValue: priorityLabels[issue.priority] });
    if (before.assigneeId !== issue.assigneeId || before.assignee !== issue.assignee) {
      events.push({ issueId: id, kind: "ASSIGNEE_CHANGED", fromValue: before.assignedUser?.name ?? before.assignee, toValue: issue.assignedUser?.name ?? issue.assignee });
    }
    await recordActivities(tx, actor, events);
    return issueView(issue, actor);
  });
}
export async function removeIssue(id: string, actor: Actor) {
  await prisma.$transaction(async tx => {
    const current = await tx.issue.findUnique({ where: { id }, select: { projectId: true } });
    if (!current) throw new IssueError(404, "Issue not found");
    await writableProject(tx, current.projectId, actor);
    await tx.issue.delete({ where: { id } });
  });
}

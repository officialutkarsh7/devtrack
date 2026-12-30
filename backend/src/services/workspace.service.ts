import prisma from "../lib/prisma.js";
import type { CreateIssueInput, UpdateIssueInput } from "../validation/issue.schema.js";
import type { Prisma } from "../generated/prisma/client.js";

type Actor = { id: string; role: "ADMIN" | "MEMBER" };
const statusLabels = {
  TODO: "To Do",
  IN_PROGRESS: "In Progress",
  IN_REVIEW: "In Review",
  DONE: "Done",
};
const priorityLabels = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  CRITICAL: "Critical",
};
const issueInclude = {
  project: { select: { id: true, name: true, key: true, ownerId: true } },
} as const;
type IssueRecord = Prisma.IssueGetPayload<{ include: typeof issueInclude }>;

export class IssueError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

function canManage(ownerId: string | null, actor: Actor) {
  return actor.role === "ADMIN" || ownerId === actor.id;
}

function assertManager(ownerId: string | null, actor: Actor) {
  if (!canManage(ownerId, actor)) {
    throw new IssueError(403, "Only the project owner or an admin can manage its issues");
  }
}

function issueView(issue: IssueRecord, actor: Actor) {
  return {
    id: issue.identifier,
    recordId: issue.id,
    title: issue.title,
    description: issue.description,
    project: issue.project.name,
    projectId: issue.projectId,
    status: statusLabels[issue.status],
    priority: priorityLabels[issue.priority],
    assignee: issue.assignee,
    dueDate: issue.dueDate?.toISOString().slice(0, 10) ?? null,
    canManage: canManage(issue.project.ownerId, actor),
  };
}

async function findIssue(id: string) {
  const issue = await prisma.issue.findUnique({ where: { id }, include: issueInclude });
  if (!issue) throw new IssueError(404, "Issue not found");
  return issue;
}

function dateValue(value: string | null | undefined) {
  return value ? new Date(value + "T00:00:00.000Z") : null;
}

export async function getIssues(actor: Actor) {
  const issues = await prisma.issue.findMany({
    include: issueInclude,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return issues.map((issue) => issueView(issue, actor));
}

export async function readIssue(id: string, actor: Actor) {
  return issueView(await findIssue(id), actor);
}

export async function insertIssue(input: CreateIssueInput, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const project = await tx.project.findUnique({
      where: { id: input.projectId },
      select: { id: true, ownerId: true },
    });
    if (!project) throw new IssueError(404, "Project not found");
    assertManager(project.ownerId, actor);

    // The atomic increment locks the project row; concurrent creations get unique numbers.
    // Authorization is also enforced at the write, not only by the preceding lookup.
    const allocation = await tx.project.update({
      where: { id: project.id, ...(actor.role === "ADMIN" ? {} : { ownerId: actor.id }) },
      data: { nextIssueNumber: { increment: 1 } },
      select: { key: true, nextIssueNumber: true },
    });

    const issue = await tx.issue.create({
      data: {
        identifier: allocation.key + "-" + (allocation.nextIssueNumber - 1),
        title: input.title,
        description: input.description || null,
        status: input.status,
        priority: input.priority,
        assignee: input.assignee || null,
        dueDate: dateValue(input.dueDate),
        projectId: project.id,
      },
      include: issueInclude,
    });
    return issueView(issue, actor);
  });
}

export async function editIssue(id: string, input: UpdateIssueInput, actor: Actor) {
  const current = await findIssue(id);
  assertManager(current.project.ownerId, actor);
  const issue = await prisma.issue.update({
    where: { id, ...(actor.role === "ADMIN" ? {} : { project: { is: { ownerId: actor.id } } }) },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description || null } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.priority !== undefined ? { priority: input.priority } : {}),
      ...(input.assignee !== undefined ? { assignee: input.assignee || null } : {}),
      ...(input.dueDate !== undefined ? { dueDate: dateValue(input.dueDate) } : {}),
    },
    include: issueInclude,
  });
  return issueView(issue, actor);
}

export async function removeIssue(id: string, actor: Actor) {
  const current = await findIssue(id);
  assertManager(current.project.ownerId, actor);
  await prisma.issue.delete({
    where: { id, ...(actor.role === "ADMIN" ? {} : { project: { is: { ownerId: actor.id } } }) },
  });
}

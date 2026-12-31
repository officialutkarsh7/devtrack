import prisma from "../lib/prisma.js";
import type { CreateProjectInput, UpdateProjectInput } from "../validation/project.schema.js";

import { accessFields, projectRole, readableProjects, mayWriteIssues, type Actor } from "./access.service.js";
import type { Prisma } from "../generated/prisma/client.js";

const projectFields = {
  id: true,
  name: true,
  key: true,
  color: true,
  description: true,
  ...accessFields,
} as const;

type ProjectRecord = Prisma.ProjectGetPayload<{ select: typeof projectFields }>;

export class ProjectError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

function mayManage(project: ProjectRecord, actor: Actor) {
  return actor.role === "ADMIN" || project.ownerId === actor.id;
}

function toProjectView(project: ProjectRecord, actor: Actor) {
  const { id, name, key, color, description } = project;
  return { id, name, key, color, description, canManage: mayManage(project, actor), canManageIssues: mayWriteIssues(project, actor), accessRole: projectRole(project, actor) };
}

async function findProject(id: string) {
  const project = await prisma.project.findUnique({
    where: { id },
    select: projectFields,
  });
  if (!project) throw new ProjectError(404, "Project not found");
  return project;
}

async function requireProjectManager(id: string, actor: Actor) {
  const project = await findProject(id);
  if (!mayManage(project, actor)) {
    throw new ProjectError(403, "Only the project owner or an admin can manage this project");
  }
}

export async function listProjectRecords(actor: Actor) {
  const projects = await prisma.project.findMany({
    where: readableProjects(actor),
    select: projectFields,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return projects.map((project) => toProjectView(project, actor));
}

export async function readProject(id: string, actor: Actor) {
  const project = await findProject(id);
  if (!projectRole(project, actor)) throw new ProjectError(404, "Project not found");
  return toProjectView(project, actor);
}

export async function insertProject(input: CreateProjectInput, actor: Actor) {
  const project = await prisma.project.create({
    data: {
      name: input.name,
      key: input.key,
      description: input.description || null,
      color: input.color ?? "#6ee7b7",
      ownerId: actor.id,
    },
    select: projectFields,
  });
  return toProjectView(project, actor);
}

export async function editProject(id: string, input: UpdateProjectInput, actor: Actor) {
  await requireProjectManager(id, actor);
  const project = await prisma.project.update({
    where: { id, ...(actor.role === "ADMIN" ? {} : { ownerId: actor.id }) },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description || null } : {}),
      ...(input.color !== undefined ? { color: input.color } : {}),
    },
    select: projectFields,
  });
  return toProjectView(project, actor);
}

export async function removeProject(id: string, actor: Actor) {
  await requireProjectManager(id, actor);
  // The existing RESTRICT foreign key is authoritative, including concurrent issue creation.
  if (await prisma.issue.count({ where: { projectId: id } }) > 0) {
    throw new ProjectError(409, "Move or remove this project's issues before deleting it");
  }
  await prisma.project.delete({
    where: { id, ...(actor.role === "ADMIN" ? {} : { ownerId: actor.id }) },
  });
}

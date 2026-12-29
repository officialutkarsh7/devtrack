import prisma from "../lib/prisma.js";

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

export const getProjects = async () => {
  return prisma.project.findMany({
    select: {
      name: true,
      key: true,
      color: true,
    },
    orderBy: { createdAt: "asc" },
  });
};

export const getIssues = async () => {
  const issues = await prisma.issue.findMany({
    include: { project: true },
    orderBy: { createdAt: "asc" },
  });

  return issues.map((issue) => ({
    id: issue.identifier,
    title: issue.title,
    project: issue.project.name,
    status: statusLabels[issue.status],
    priority: priorityLabels[issue.priority],
    assignee: issue.assignee ?? "Unassigned",
  }));
};
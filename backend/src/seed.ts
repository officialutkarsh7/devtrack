import prisma from "./lib/prisma.js";

async function main() {
  const projects = [
    { name: "Website Redesign", key: "WEB", color: "#6ee7b7" },
    { name: "API Development", key: "API", color: "#93c5fd" },
    { name: "Quality Assurance", key: "QA", color: "#c4b5fd" },
  ];

  for (const project of projects) {
    await prisma.project.upsert({
      where: { key: project.key },
      update: {},
      create: project,
    });
  }

  const issues = [
    { identifier: "WEB-101", title: "Redesign navigation", key: "WEB", status: "IN_PROGRESS", priority: "HIGH", assignee: "Utkarsh" },
    { identifier: "API-102", title: "Create authentication API", key: "API", status: "TODO", priority: "HIGH", assignee: "Utkarsh" },
    { identifier: "QA-103", title: "Test responsive layout", key: "QA", status: "DONE", priority: "MEDIUM", assignee: "Team" },
    { identifier: "WEB-104", title: "Fix mobile menu", key: "WEB", status: "DONE", priority: "MEDIUM", assignee: "Team" },
    { identifier: "API-105", title: "Validate request payload", key: "API", status: "IN_REVIEW", priority: "HIGH", assignee: "Utkarsh" },
    { identifier: "QA-106", title: "Cross-browser testing", key: "QA", status: "TODO", priority: "LOW", assignee: "Team" },
  ] as const;

  for (const { key, ...issue } of issues) {
    const project = await prisma.project.findUniqueOrThrow({
      where: { key },
    });

    await prisma.$transaction(async (tx) => {
      const nextNumber = Number(issue.identifier.split("-").at(-1)) + 1;
      // Keep the allocator ahead of seeded identifiers, even on a fresh database.
      await tx.project.updateMany({
        where: { id: project.id, nextIssueNumber: { lt: nextNumber } },
        data: { nextIssueNumber: nextNumber },
      });
      await tx.issue.upsert({
        where: { identifier: issue.identifier },
        update: {},
        create: { ...issue, projectId: project.id },
      });
    });
  }

  console.log("DevTrack database seeded successfully");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

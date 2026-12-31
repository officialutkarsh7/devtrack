import prisma from "../lib/prisma.js";
import type { Prisma, IssueComment } from "../generated/prisma/client.js";
import { accessFields, lockProject, mayManageTeam, mayWriteIssues, readableProjects, type Actor } from "./access.service.js";
import { recordActivities } from "./activity.service.js";
import { IssueError } from "./workspace.service.js";

const contextSelect = { id: true, projectId: true, project: { select: accessFields } } as const;
type Context = Prisma.IssueGetPayload<{ select: typeof contextSelect }>;
const PAGE_SIZE = 30;

function commentView(comment: IssueComment, context: Context, actor: Actor) {
  return {
    id: comment.id, authorName: comment.authorName, body: comment.body,
    createdAt: comment.createdAt, updatedAt: comment.updatedAt,
    canEdit: mayWriteIssues(context.project, actor) && comment.authorId === actor.id,
    canDelete: mayWriteIssues(context.project, actor) && (comment.authorId === actor.id || mayManageTeam(context.project, actor)),
  };
}
async function readableContext(tx: Prisma.TransactionClient, issueId: string, actor: Actor): Promise<Context> {
  const issue = await tx.issue.findFirst({ where: { id: issueId, project: readableProjects(actor) }, select: contextSelect });
  if (!issue) throw new IssueError(404, "Issue not found");
  return issue;
}
async function writeContext(tx: Prisma.TransactionClient, issueId: string, actor: Actor) {
  const first = await readableContext(tx, issueId, actor);
  await lockProject(tx, first.projectId);
  const context = await readableContext(tx, issueId, actor);
  if (!mayWriteIssues(context.project, actor)) throw new IssueError(403, "Issue discussion write access required");
  return context;
}
// Use a cursor scoped to the issue, with a stable timestamp/id order.
function olderThan(cursor: { id: string; createdAt: Date } | null) {
  return cursor ? { OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }] } : {};
}
export async function listComments(issueId: string, before: string | undefined, actor: Actor) {
  return prisma.$transaction(async tx => {
    const context = await readableContext(tx, issueId, actor);
    const cursor = before ? await tx.issueComment.findFirst({ where: { id: before, issueId }, select: { id: true, createdAt: true } }) : null;
    if (before && !cursor) throw new IssueError(400, "Invalid comment cursor; refresh the discussion");
    const rows = await tx.issueComment.findMany({
      where: { issueId, issue: { project: readableProjects(actor) }, ...olderThan(cursor) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: PAGE_SIZE + 1,
    });
    const page = rows.slice(0, PAGE_SIZE);
    return { items: page.map(comment => commentView(comment, context, actor)), nextCursor: rows.length > PAGE_SIZE ? page.at(-1)!.id : null, canComment: mayWriteIssues(context.project, actor) };
  }, { isolationLevel: "RepeatableRead" });
}
export async function listActivities(issueId: string, before: string | undefined, actor: Actor) {
  return prisma.$transaction(async tx => {
    await readableContext(tx, issueId, actor);
    const cursor = before ? await tx.issueActivity.findFirst({ where: { id: before, issueId }, select: { id: true, createdAt: true } }) : null;
    if (before && !cursor) throw new IssueError(400, "Invalid activity cursor; refresh the history");
    const rows = await tx.issueActivity.findMany({
      where: { issueId, issue: { project: readableProjects(actor) }, ...olderThan(cursor) },
      select: { id: true, actorName: true, kind: true, fromValue: true, toValue: true, createdAt: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: PAGE_SIZE + 1,
    });
    const page = rows.slice(0, PAGE_SIZE);
    return { items: page, nextCursor: rows.length > PAGE_SIZE ? page.at(-1)!.id : null };
  }, { isolationLevel: "RepeatableRead" });
}
export async function createComment(issueId: string, body: string, actor: Actor) {
  return prisma.$transaction(async tx => {
    const context = await writeContext(tx, issueId, actor);
    const user = await tx.user.findUniqueOrThrow({ where: { id: actor.id }, select: { name: true } });
    const comment = await tx.issueComment.create({ data: { issueId, authorId: actor.id, authorName: user.name, body } });
    await recordActivities(tx, actor, [{ issueId, kind: "COMMENT_ADDED" }]);
    return commentView(comment, context, actor);
  });
}
export async function updateComment(issueId: string, commentId: string, body: string, actor: Actor) {
  return prisma.$transaction(async tx => {
    const context = await writeContext(tx, issueId, actor);
    const comment = await tx.issueComment.findFirst({ where: { id: commentId, issueId } });
    if (!comment) throw new IssueError(404, "Comment not found");
    if (comment.authorId !== actor.id) throw new IssueError(403, "Only the comment author can edit it");
    if (comment.body === body) return commentView(comment, context, actor);
    const saved = await tx.issueComment.update({ where: { id: commentId }, data: { body } });
    await recordActivities(tx, actor, [{ issueId, kind: "COMMENT_EDITED" }]);
    return commentView(saved, context, actor);
  });
}
export async function deleteComment(issueId: string, commentId: string, actor: Actor) {
  await prisma.$transaction(async tx => {
    const context = await writeContext(tx, issueId, actor);
    const comment = await tx.issueComment.findFirst({ where: { id: commentId, issueId } });
    if (!comment) throw new IssueError(404, "Comment not found");
    if (comment.authorId !== actor.id && !mayManageTeam(context.project, actor)) throw new IssueError(403, "Only the author or project manager can delete this comment");
    await tx.issueComment.delete({ where: { id: commentId } });
    await recordActivities(tx, actor, [{ issueId, kind: "COMMENT_DELETED" }]);
  });
}

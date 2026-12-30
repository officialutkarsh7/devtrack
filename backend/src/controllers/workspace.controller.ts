import type { RequestHandler, Response, NextFunction } from "express";
import { getIssues, readIssue, insertIssue, editIssue, removeIssue, IssueError } from "../services/workspace.service.js";
import { createIssueSchema, updateIssueSchema } from "../validation/issue.schema.js";

function handleError(error: unknown, res: Response, next: NextFunction) {
  if (error instanceof IssueError) {
    res.status(error.status).json({ success: false, message: error.message });
    return;
  }
  const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
  if (code === "P2025" || code === "P2003") {
    res.status(404).json({ success: false, message: "Issue or project not found or no longer accessible" });
    return;
  }
  if (code === "P2002") {
    res.status(409).json({ success: false, message: "Issue identifier conflict; contact the workspace administrator" });
    return;
  }
  next(error);
}

function issueId(value: unknown): string {
  if (typeof value !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(value)) {
    throw new IssueError(400, "Invalid issue ID");
  }
  return value;
}

export const listIssues: RequestHandler = async (_req, res, next) => {
  try {
    res.json({ success: true, data: await getIssues(res.locals.user) });
  } catch (error) {
    handleError(error, res, next);
  }
};

export const getIssue: RequestHandler = async (req, res, next) => {
  try {
    res.json({ success: true, data: await readIssue(issueId(req.params.id), res.locals.user) });
  } catch (error) {
    handleError(error, res, next);
  }
};

export const createIssue: RequestHandler = async (req, res, next) => {
  try {
    const result = createIssueSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ success: false, message: result.error.issues[0]?.message || "Invalid issue details" });
      return;
    }
    const data = await insertIssue(result.data, res.locals.user);
    res.status(201).json({ success: true, message: "Issue created", data });
  } catch (error) {
    handleError(error, res, next);
  }
};

export const updateIssue: RequestHandler = async (req, res, next) => {
  try {
    const result = updateIssueSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ success: false, message: result.error.issues[0]?.message || "Invalid issue details" });
      return;
    }
    const data = await editIssue(issueId(req.params.id), result.data, res.locals.user);
    res.json({ success: true, message: "Issue updated", data });
  } catch (error) {
    handleError(error, res, next);
  }
};

export const deleteIssue: RequestHandler = async (req, res, next) => {
  try {
    await removeIssue(issueId(req.params.id), res.locals.user);
    res.json({ success: true, message: "Issue deleted" });
  } catch (error) {
    handleError(error, res, next);
  }
};

import type { RequestHandler, Response, NextFunction } from "express";
import {
  listProjectRecords,
  readProject,
  insertProject,
  editProject,
  removeProject,
  ProjectError,
} from "../services/project.service.js";
import { createProjectSchema, updateProjectSchema } from "../validation/project.schema.js";

function handleError(error: unknown, res: Response, next: NextFunction) {
  if (error instanceof ProjectError) {
    res.status(error.status).json({ success: false, message: error.message });
    return;
  }

  const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
  if (code === "P2002") {
    res.status(409).json({ success: false, message: "Project key already exists" });
    return;
  }
  if (code === "P2003") {
    res.status(409).json({ success: false, message: "Project has related records and cannot be changed or deleted" });
    return;
  }
  if (code === "P2025") {
    res.status(404).json({ success: false, message: "Project not found or no longer accessible" });
    return;
  }

  next(error);
}

function projectId(value: unknown): string {
  if (typeof value !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(value)) {
    throw new ProjectError(400, "Invalid project ID");
  }
  return value;
}

export const listProjects: RequestHandler = async (_req, res, next) => {
  try {
    res.json({ success: true, data: await listProjectRecords(res.locals.user) });
  } catch (error) {
    handleError(error, res, next);
  }
};

export const getProject: RequestHandler = async (req, res, next) => {
  try {
    res.json({ success: true, data: await readProject(projectId(req.params.id), res.locals.user) });
  } catch (error) {
    handleError(error, res, next);
  }
};

export const createProject: RequestHandler = async (req, res, next) => {
  try {
    const result = createProjectSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ success: false, message: result.error.issues[0]?.message || "Invalid project details" });
      return;
    }
    const data = await insertProject(result.data, res.locals.user);
    res.status(201).json({ success: true, message: "Project created", data });
  } catch (error) {
    handleError(error, res, next);
  }
};

export const updateProject: RequestHandler = async (req, res, next) => {
  try {
    const id = projectId(req.params.id);
    const result = updateProjectSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ success: false, message: result.error.issues[0]?.message || "Invalid project details" });
      return;
    }
    const data = await editProject(id, result.data, res.locals.user);
    res.json({ success: true, message: "Project updated", data });
  } catch (error) {
    handleError(error, res, next);
  }
};

export const deleteProject: RequestHandler = async (req, res, next) => {
  try {
    await removeProject(projectId(req.params.id), res.locals.user);
    res.json({ success: true, message: "Project deleted" });
  } catch (error) {
    handleError(error, res, next);
  }
};

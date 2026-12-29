import type { Request, Response, NextFunction } from "express";
import { getProjects, getIssues } from "../services/workspace.service.js";

export const listProjects = async (
  _req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const projects = await getProjects();

    res.status(200).json({
      success: true,
      data: projects,
    });
  } catch (error) {
    next(error);
  }
};

export const listIssues = async (
  _req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const issues = await getIssues();

    res.status(200).json({
      success: true,
      data: issues,
    });
  } catch (error) {
    next(error);
  }
};
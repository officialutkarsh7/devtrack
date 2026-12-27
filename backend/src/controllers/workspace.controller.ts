import { Request, Response } from "express";
import { getProjects, getIssues } from "../services/workspace.service";

export const listProjects = (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    data: getProjects(),
  });
};

export const listIssues = (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    data: getIssues(),
  });
};
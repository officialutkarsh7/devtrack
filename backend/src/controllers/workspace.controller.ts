import type { Request, Response, NextFunction } from "express";
import { getIssues } from "../services/workspace.service.js";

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

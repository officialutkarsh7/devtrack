import { Router } from "express";
import { rateLimit } from "express-rate-limit";

import {
  listIssues,
  getIssue,
  createIssue,
  updateIssue,
  deleteIssue,
} from "../controllers/workspace.controller.js";

import {
  register,
  login,
  getMe,
  logout,
} from "../controllers/auth.controller.js";

import {
  requireAuth,
  requireAdmin,
} from "../middleware/auth.middleware.js";

import {
  listProjects,
  getProject,
  createProject,
  updateProject,
  deleteProject,
} from "../controllers/project.controller.js";

import prisma from "../lib/prisma.js";

import teamRouter from "./team.routes.js";
import discussionRouter from "./discussion.routes.js";
const router = Router();
router.use(teamRouter);
router.use(discussionRouter);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many attempts. Try again later.",
  },
});

router.get("/health", (_req, res) => {
  res.json({
    status: "success",
    message: "DevTrack API is running",
  });
});

// Authentication routes
router.post("/auth/register", authLimiter, register);
router.post("/auth/login", authLimiter, login);
router.get("/auth/me", requireAuth, getMe);
router.post("/auth/logout", requireAuth, logout);

// Protected workspace routes
router.get("/projects", requireAuth, listProjects);
router.get("/projects/:id", requireAuth, getProject);
router.post("/projects", requireAuth, createProject);
router.patch("/projects/:id", requireAuth, updateProject);
router.delete("/projects/:id", requireAuth, deleteProject);
router.get("/issues", requireAuth, listIssues);
router.get("/issues/:id", requireAuth, getIssue);
router.post("/issues", requireAuth, createIssue);
router.patch("/issues/:id", requireAuth, updateIssue);
router.delete("/issues/:id", requireAuth, deleteIssue);

// Admin-only route
router.get("/admin/users", requireAuth, requireAdmin, async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
      },
    });

    res.json({ success: true, data: users });
  } catch (error) {
    next(error);
  }
});

export default router;

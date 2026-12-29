import { Router } from "express";
import {
  listProjects,
  listIssues,
} from "../controllers/workspace.controller.js";

const router = Router();

router.get("/health", (_req, res) => {
  res.json({
    status: "success",
    message: "DevTrack API is running",
  });
});

router.get("/projects", listProjects);
router.get("/issues", listIssues);

export default router;
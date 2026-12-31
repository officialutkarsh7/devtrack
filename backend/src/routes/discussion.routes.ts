import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.middleware.js";
import { IssueError } from "../services/workspace.service.js";
import { listComments, listActivities, createComment, updateComment, deleteComment } from "../services/discussion.service.js";

const router = Router();
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
const bodySchema = z.object({ body: z.string().trim().min(1).max(2000) }).strict();
const querySchema = z.object({ before: id.optional() }).strict();
function handle(fn: RequestHandler): RequestHandler {
  return async (req, res, next) => {
    try { await fn(req, res, next); }
    catch (error) {
      if (error instanceof IssueError || error instanceof z.ZodError) {
        res.status(error instanceof IssueError ? error.status : 400).json({ success: false, message: error instanceof IssueError ? error.message : "Invalid discussion request" });
      } else next(error);
    }
  };
}
router.get("/issues/:id/comments", requireAuth, handle(async (req, res) => {
  res.json({ success: true, data: await listComments(id.parse(req.params.id), querySchema.parse(req.query).before, res.locals.user) });
}));
router.get("/issues/:id/activity", requireAuth, handle(async (req, res) => {
  res.json({ success: true, data: await listActivities(id.parse(req.params.id), querySchema.parse(req.query).before, res.locals.user) });
}));
router.post("/issues/:id/comments", requireAuth, handle(async (req, res) => {
  res.status(201).json({ success: true, data: await createComment(id.parse(req.params.id), bodySchema.parse(req.body).body, res.locals.user) });
}));
router.patch("/issues/:id/comments/:commentId", requireAuth, handle(async (req, res) => {
  res.json({ success: true, data: await updateComment(id.parse(req.params.id), id.parse(req.params.commentId), bodySchema.parse(req.body).body, res.locals.user) });
}));
router.delete("/issues/:id/comments/:commentId", requireAuth, handle(async (req, res) => {
  await deleteComment(id.parse(req.params.id), id.parse(req.params.commentId), res.locals.user);
  res.json({ success: true, message: "Comment deleted" });
}));
export default router;

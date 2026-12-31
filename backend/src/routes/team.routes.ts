import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.middleware.js";
import { getTeam, inviteMember, listInvitations, respondInvitation, changeMember, TeamError } from "../services/team.service.js";

const router = Router();
const roleSchema = z.enum(["CONTRIBUTOR", "VIEWER"]);
const idSchema = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
function handle(fn: RequestHandler): RequestHandler {
  return async (req, res, next) => {
    try { await fn(req, res, next); }
    catch (err) {
      if (err instanceof TeamError || err instanceof z.ZodError) {
        res.status(err instanceof TeamError ? err.status : 400).json({ success: false, message: err instanceof TeamError ? err.message : "Invalid team request" });
      } else next(err);
    }
  };
}
router.get("/projects/:id/team", requireAuth, handle(async (req, res) => {
  res.json({ success: true, data: await getTeam(idSchema.parse(req.params.id), res.locals.user) });
}));
router.post("/projects/:id/team", requireAuth, handle(async (req, res) => {
  const body = z.object({ email: z.string().trim().email().max(254).toLowerCase(), role: roleSchema }).strict().parse(req.body);
  await inviteMember(idSchema.parse(req.params.id), body.email, body.role, res.locals.user);
  res.status(201).json({ success: true, message: "Invitation created" });
}));
router.patch("/projects/:id/team/:userId", requireAuth, handle(async (req, res) => {
  const body = z.object({ role: roleSchema }).strict().parse(req.body);
  await changeMember(idSchema.parse(req.params.id), idSchema.parse(req.params.userId), body.role, res.locals.user);
  res.json({ success: true, message: "Role updated" });
}));
router.delete("/projects/:id/team/:userId", requireAuth, handle(async (req, res) => {
  await changeMember(idSchema.parse(req.params.id), idSchema.parse(req.params.userId), null, res.locals.user);
  res.json({ success: true, message: "Member removed" });
}));
router.get("/invitations", requireAuth, handle(async (_req, res) => {
  res.json({ success: true, data: await listInvitations(res.locals.user) });
}));
router.patch("/invitations/:id", requireAuth, handle(async (req, res) => {
  const body = z.object({ accept: z.boolean() }).strict().parse(req.body);
  await respondInvitation(idSchema.parse(req.params.id), body.accept, res.locals.user);
  res.json({ success: true, message: body.accept ? "Invitation accepted" : "Invitation declined" });
}));
export default router;

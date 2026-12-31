import { z } from "zod";

const fields = {
  title: z.string().trim().min(2).max(150),
  description: z.string().trim().max(2000).nullable(),
  status: z.enum(["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"]),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
  assigneeId: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/).nullable(),
  dueDate: z.iso.date().nullable(),
};

export const createIssueSchema = z.object({
  projectId: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
  title: fields.title,
  description: fields.description.optional(),
  status: fields.status.default("TODO"),
  priority: fields.priority.default("MEDIUM"),
  assigneeId: fields.assigneeId.optional(),
  dueDate: fields.dueDate.optional(),
}).strict();

export const updateIssueSchema = z.object(fields).partial().strict()
  .refine((data) => Object.keys(data).length > 0, "At least one editable field is required");

export type CreateIssueInput = z.infer<typeof createIssueSchema>;
export type UpdateIssueInput = z.infer<typeof updateIssueSchema>;

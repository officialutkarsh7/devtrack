import { z } from "zod";

const name = z.string().trim().min(2).max(100);
const description = z.string().trim().max(500);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a six-digit hex color");
const key = z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9]{1,9}$/, "Use 2–10 letters or digits, starting with a letter");

export const createProjectSchema = z.object({
  name,
  key,
  description: description.optional(),
  color: color.optional(),
}).strict();

export const updateProjectSchema = z.object({
  name: name.optional(),
  description: description.nullable().optional(),
  color: color.optional(),
}).strict().refine((data) => Object.keys(data).length > 0, "At least one editable field is required");

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

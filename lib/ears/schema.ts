/** Ears On line shapes shared by the AI, pregen files and the browser. */
import { z } from "zod";

export const EarsLineSchema = z.object({
  line: z.string(),
  priority: z.enum(["normal", "high"]),
});
export type EarsLine = z.infer<typeof EarsLineSchema>;

export const EarsFileSchema = z.object({
  generatedBy: z.enum(["ai", "fallback"]),
  model: z.string().nullable(),
  createdAt: z.string(),
  language: z.enum(["en", "hi"]),
  lines: z.record(z.string(), EarsLineSchema),
});

/** Shapes shared by the recap API, pregen file and the browser (no server code here). */
import { z } from "zod";

export const RecapAiSchema = z.object({
  headline: z.string(),
  lines: z.array(z.string()),
  scoreNow: z.string(),
});
export type RecapAi = z.infer<typeof RecapAiSchema>;

export const RecapsFileSchema = z.object({
  generatedBy: z.enum(["ai", "fallback"]),
  model: z.string().nullable(),
  createdAt: z.string(),
  /** Key: `${missedBallIds.join(",")}|${language}`. Fallback files hold no entries. */
  recaps: z.record(z.string(), RecapAiSchema),
});

export const recapKey = (ids: readonly string[], lang: string) => `${ids.join(",")}|${lang}`;

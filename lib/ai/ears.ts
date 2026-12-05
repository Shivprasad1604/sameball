/**
 * Ears On line (spec §8.4), fast model, one delivery at a time. Used by
 * `npm run pregen`; every line is fact-checked, else the template is used.
 */
import { knownNames, match } from "@/lib/data";
import type { Delivery } from "@/lib/data/schemas";
import { callStructured, type AiCallMeta } from "./llm";
import { factGuard, numbersIn } from "./guard";
import { EarsLineSchema, type EarsLine } from "@/lib/ears/schema";
import { isHighPriority, type EarsLang } from "@/lib/ears/template";

export const EARS_SYSTEM = `You are a calm, clear audio describer for blind and low-vision cricket fans.
Describe this one delivery for listening: bowler to batter, line and length, the shot and where the ball went, the result, then the score.
Use ONLY the data provided. Plain spoken language, no emojis, no symbols. Write numbers as digits (a speech engine reads them aloud).
Short detail: max 20 words. Return JSON: { line, priority: "normal"|"high" } (high for wickets, sixes, reviews, last over).`;

export async function generateEarsLine(
  b: Delivery,
  lang: EarsLang,
): Promise<{ line: EarsLine | null; meta: AiCallMeta }> {
  const input = {
    language: lang === "hi" ? "Hindi (Devanagari script)" : "English",
    detail: "short",
    battingTeam: match.battingTeam === "IND" ? "India" : "Australia",
    delivery: {
      id: b.id,
      bowler: b.bowler,
      striker: b.striker,
      line: b.delivery.line,
      length: b.delivery.length,
      shot: b.shot,
      runs: b.runs,
      extras: b.extras,
      wicket: b.wicket,
      review: b.review ? { outcome: b.review.outcome } : null,
      tags: b.tags,
      commentary: b.commentary,
    },
    scoreAfter: `${b.scoreAfter.runs}/${b.scoreAfter.wickets}`,
    result: b.tags.includes("result") ? match.result.text : null,
  };
  const { data, meta } = await callStructured({
    feature: "ears",
    tier: "fast",
    system: EARS_SYSTEM,
    user: JSON.stringify(input),
    schema: EarsLineSchema,
    maxTokens: 300,
  });
  if (!data) return { line: null, meta };
  const g = factGuard(data.line, {
    numbers: numbersIn(input),
    ballIds: [b.id],
    names: knownNames,
  });
  const tooLong = data.line.split(/\s+/).length > 30;
  meta.guard = g.ok && !tooLong ? "pass" : "fail";
  if (meta.guard === "fail") {
    meta.fallback = true;
    meta.error = tooLong ? "too long" : g.problems.slice(0, 2).join("; ");
    return { line: null, meta };
  }
  // Priority comes from the data, not the model.
  return { line: { line: data.line, priority: isHighPriority(b) ? "high" : "normal" }, meta };
}

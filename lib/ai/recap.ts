/**
 * Ad Gap Recap AI (spec §8.3): one fast-model call per recap turns the missed
 * deliveries into a short catch-up in the fan's language. Cached by
 * (missedBallIds, language) so every fan with the same gap shares one call.
 * Every sentence passes the fact guard; on any failure the template stays.
 */
import { z } from "zod";
import { balls, ballById, knownNames } from "@/lib/data";
import type { Delivery } from "@/lib/data/schemas";
import { callStructured, fallbackMeta, type AiCallMeta } from "./llm";
import { factGuard, numbersIn } from "./guard";
import { hashInputs, LruCache } from "./cache";
import { ballRuns } from "@/lib/recap/build";
import { RecapAiSchema, type RecapAi } from "@/lib/recap/schema";

export const RECAP_SYSTEM = `Write a catch-up for a fan who missed these deliveries during an ad break. Use ONLY the deliveries given.
Return JSON: { headline (max 8 words, fun), lines: [one short line per key delivery, most important first, max 4], scoreNow }.
Write in the requested language. No predictions. Don't mention anything not in the input.
Write every number as digits. Keep it kind: never mock a player or a fan.`;

export const LANGUAGE_NAMES: Record<string, string> = {
  en: "English",
  hi: "Hindi (Devanagari script)",
  mr: "Marathi",
  ta: "Tamil",
  te: "Telugu",
  bn: "Bengali",
};

export const RecapRequestSchema = z.object({
  missedBallIds: z.array(z.string().max(8)).min(1).max(36),
  playhead: z.number().min(-200).max(10_000),
  language: z.enum(["en", "hi", "mr", "ta", "te", "bn"]),
  reactions: z.array(z.string().max(280)).max(2).default([]),
});
export type RecapRequest = z.infer<typeof RecapRequestSchema>;

export { RecapAiSchema, type RecapAi };

function deliveryForPrompt(b: Delivery) {
  return {
    id: b.id,
    bowler: b.bowler,
    striker: b.striker,
    runs: ballRuns(b),
    extras: b.extras?.type ?? null,
    wicket: b.wicket ?? null,
    review: b.review ? { by: b.review.by, outcome: b.review.outcome } : null,
    tags: b.tags,
    commentary: b.commentary,
    scoreAfter: `${b.scoreAfter.runs}/${b.scoreAfter.wickets}`,
  };
}

/** Missed deliveries the fan has actually reached (never past the playhead). */
export function resolveMissed(ids: readonly string[], playhead: number): Delivery[] {
  return ids
    .map((id) => ballById.get(id))
    .filter((b): b is Delivery => !!b && b.t <= playhead)
    .sort((a, b) => a.t - b.t);
}

export function scoreAt(playhead: number) {
  const b = balls.filter((x) => x.t <= playhead).pop();
  return b ? `${b.scoreAfter.runs}/${b.scoreAfter.wickets}` : null;
}

/** Fact-check an AI recap against its own input. */
export function guardRecap(ai: RecapAi, missed: readonly Delivery[], playhead: number) {
  const input = missed.map(deliveryForPrompt);
  const numbers = numbersIn(input);
  // Derived facts the recap may state: over totals, wicket counts, how many balls, milestones.
  const byOver = new Map<number, Delivery[]>();
  for (const b of missed) byOver.set(b.over, [...(byOver.get(b.over) ?? []), b]);
  for (const [over, list] of byOver) {
    numbers.add(over + 1);
    numbers.add(list.reduce((s, b) => s + ballRuns(b), 0));
    numbers.add(list.filter((b) => b.wicket).length);
  }
  numbers.add(missed.length);
  numbers.add(missed.filter((b) => b.wicket).length);
  numbers.add(missed.reduce((s, b) => s + ballRuns(b), 0));
  if (missed.some((b) => b.tags.includes("milestone"))) numbers.add(50);
  const now = scoreAt(playhead);
  if (now) numbersIn(now, numbers);
  const ctx = {
    numbers,
    ballIds: missed.map((b) => b.id),
    names: knownNames,
    ballT: new Map(balls.map((b) => [b.id, b.t])),
    playhead,
  };
  const problems: string[] = [];
  for (const text of [ai.headline, ...ai.lines]) problems.push(...factGuard(text, ctx).problems);
  if (ai.headline.split(/\s+/).length > 10) problems.push("headline too long");
  if (ai.lines.length === 0 || ai.lines.length > 4) problems.push("wrong number of lines");
  return { ok: problems.length === 0, problems };
}

const cache = new LruCache<RecapAi>(500);
export const clearRecapCache = () => cache.clear();

export async function generateRecap(
  req: RecapRequest,
): Promise<{ recap: RecapAi | null; calls: AiCallMeta[] }> {
  const missed = resolveMissed(req.missedBallIds, req.playhead);
  if (!missed.length) return { recap: null, calls: [fallbackMeta("recap", "nothing missed")] };
  const key = hashInputs({ v: 1, ids: missed.map((b) => b.id), lang: req.language });
  const hit = cache.get(key);
  if (hit) {
    return {
      recap: hit,
      calls: [
        { ...fallbackMeta("recap", "", true), model: "cache", fallback: false, error: undefined },
      ],
    };
  }
  const { data, meta } = await callStructured({
    feature: "recap",
    tier: "fast",
    system: RECAP_SYSTEM,
    user: JSON.stringify({
      language: LANGUAGE_NAMES[req.language],
      missedDeliveries: missed.map(deliveryForPrompt),
      reactions: req.reactions,
      scoreNow: scoreAt(req.playhead),
    }),
    schema: RecapAiSchema,
    maxTokens: 600,
  });
  if (!data) return { recap: null, calls: [meta] };
  const g = guardRecap(data, missed, req.playhead);
  meta.guard = g.ok ? "pass" : "fail";
  if (!g.ok) {
    meta.fallback = true;
    meta.error = `guard: ${g.problems.slice(0, 2).join("; ")}`;
    return { recap: null, calls: [meta] };
  }
  cache.set(key, data);
  return { recap: data, calls: [meta] };
}

/**
 * Stadium Mode, AI part (server-only): a plain-language DRS explanation.
 * The model only writes the one-line explanation; the verdict and evidence
 * steps come from the data. The line goes through the fact guard (numbers,
 * names and ball ids must come from the delivery) and must agree with the
 * data's outcome words, otherwise the template is used.
 */
import { z } from "zod";
import { ballById, knownNames } from "@/lib/data";
import { callStructured, fallbackMeta, type AiCallMeta } from "./llm";
import { factGuard, numbersIn } from "./guard";
import { LruCache } from "./cache";
import { DrsAiSchema, drsCardFromData, type DrsCard } from "@/lib/stadium/drs";

export const DrsRequestSchema = z.object({ ballId: z.string().regex(/^\d{1,2}\.\d$/) });

export const DRS_SYSTEM = `You explain DRS (cricket's Decision Review System) results to a fan at the ground who has no commentary or replays.
You get one delivery with its review evidence. Write plainExplanation: one friendly sentence, max 30 words, saying what the ball-tracking showed and why the decision stands or changes. If "umpires_call" appears, explain that it was too close to overturn. Use only facts in the input. Use digits for numbers. No predictions, no other players.`;

const cache = new LruCache<{ card: DrsCard; meta: AiCallMeta }>(50);

export async function explainDrs(
  ballId: string,
): Promise<{ card: DrsCard; meta: AiCallMeta } | null> {
  const d = ballById.get(ballId);
  if (!d?.review) return null;
  const hit = cache.get(ballId);
  if (hit) return { card: hit.card, meta: { ...hit.meta, cacheHit: true } };

  const card = drsCardFromData(d);
  if (!d.review.evidence) return { card, meta: fallbackMeta("drs", "no evidence") };

  const { data, meta } = await callStructured({
    feature: "drs",
    tier: "fast",
    system: DRS_SYSTEM,
    user: JSON.stringify({
      ball: d.id,
      bowler: d.bowler,
      batter: d.wicket?.batter ?? d.striker,
      delivery: d.delivery,
      review: d.review,
    }),
    schema: DrsAiSchema,
    maxTokens: 300,
  });
  if (data) {
    const text = data.plainExplanation.trim();
    const g = factGuard(text, {
      numbers: numbersIn(d),
      ballIds: [d.id],
      names: knownNames,
    });
    // The sentence must not contradict the data's verdict.
    const saysNotOut = /\bnot out\b/i.test(text);
    const saysOut = /\bout\b/i.test(text) && !saysNotOut;
    const consistent = card.verdictLine.startsWith("OUT") ? !saysNotOut : !saysOut;
    meta.guard = g.ok ? "pass" : "fail";
    if (g.ok && consistent && text.split(/\s+/).length <= 40) {
      card.explanation = text;
      card.source = "ai";
    } else {
      meta.fallback = true;
      meta.error = g.ok ? "contradicted the data" : "fact guard failed";
    }
  }
  const out = { card, meta };
  cache.set(ballId, out);
  return out;
}

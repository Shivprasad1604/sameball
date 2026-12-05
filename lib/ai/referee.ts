/**
 * Banter Referee, AI path (server-only). The fast model judges a stat claim
 * against the demo stats file and writes one short explanation.
 * Safety:
 *  - the explanation goes through the fact guard (numbers and names must come
 *    from the stats file or the claim);
 *  - when the rule-based check is certain (TRUE / FALSE / MISLEADING) and the
 *    model disagrees, the rule-based verdict wins: arithmetic is not a vibe.
 * Any failure returns the rule-based verdict.
 */
import { z } from "zod";
import { playerStats, knownNames } from "@/lib/data";
import { callStructured, type AiCallMeta } from "./llm";
import { factGuard, numbersIn } from "./guard";
import { LruCache, hashInputs } from "./cache";
import { VERDICTS, STAT_KEYS, verifyClaim, type Verdict } from "@/lib/referee/verify";

export const RefereeRequestSchema = z.object({ claim: z.string().min(3).max(200) });

const RefereeAiSchema = z.object({
  verdict: z.enum(VERDICTS),
  playerId: z.string().nullable(),
  stat: z.enum(STAT_KEYS).nullable(),
  explanation: z.string(),
});

export const REFEREE_SYSTEM = `You are the Banter Referee in a cricket watch-along chat. A fan made a claim about a player's record. Judge it ONLY against the stats JSON you are given (a demo dataset, not real careers).
Verdicts:
- TRUE: the stats support the claim.
- FALSE: the stats contradict it.
- MISLEADING: the number is real but describes a different stat, or the claim cherry-picks.
- UNVERIFIABLE: the stats file has nothing to check it against (opinions included).
"above / over / more than" mean the actual value must be at least the number; "under / below" mean at most.
explanation: one short, friendly, neutral sentence (max 20 words) that states the actual stat. Use digits. Only use numbers and names that appear in the stats JSON or the claim. Never mention anything else.
playerId and stat: the stats keys you used, or null.`;

const cache = new LruCache<{ verdict: Verdict; meta: AiCallMeta }>(200);

export async function refereeClaim(claim: string): Promise<{ verdict: Verdict; meta: AiCallMeta }> {
  const key = hashInputs(claim.trim().toLowerCase());
  const hit = cache.get(key);
  if (hit) return { verdict: hit.verdict, meta: { ...hit.meta, cacheHit: true } };

  const rules = verifyClaim(claim);
  const { data, meta } = await callStructured({
    feature: "referee",
    tier: "fast",
    system: REFEREE_SYSTEM,
    user: JSON.stringify({ claim, stats: playerStats.players }),
    schema: RefereeAiSchema,
    maxTokens: 400,
  });
  let verdict: Verdict = rules;
  if (data) {
    const g = factGuard(data.explanation, {
      numbers: numbersIn([playerStats.players, claim]),
      ballIds: [],
      names: knownNames,
    });
    meta.guard = g.ok ? "pass" : "fail";
    const rulesCertain = rules.verdict !== "UNVERIFIABLE";
    if (g.ok && (!rulesCertain || data.verdict === rules.verdict)) {
      verdict = { ...data, source: "ai" };
    } else {
      meta.fallback = true;
      meta.error = g.ok ? "disagreed with stats check" : "fact guard failed";
    }
  }
  const out = { verdict, meta };
  cache.set(key, out);
  return out;
}

/**
 * AI anchoring (spec §8.1): which delivery is each chat message about, and
 * would reading it spoil that delivery? Fast model, batches of up to 10.
 *
 * Safety layers around the model:
 *  - the model only sees deliveries the author could have seen;
 *  - an anchor outside that list is downgraded to "unsure" (held safely);
 *  - claim rewrites go through the fact guard (else the original wording is used);
 *  - a safety net: if the rule-based classifier is confident it is a spoiler,
 *    it stays a spoiler even when the model disagrees (we hold rather than leak).
 */
import { z } from "zod";
import { balls, knownNames } from "@/lib/data";
import type { Delivery } from "@/lib/data/schemas";
import type { Annotation } from "@/lib/timeline/types";
import { HOT_TAGS } from "@/lib/timeline/engine";
import { fallbackAnnotate, detectClaim, type FallbackBall } from "./fallback/anchor";
import { filterProfanity } from "@/lib/profanity";
import { callStructured, fallbackMeta, type AiCallMeta } from "./llm";
import { factGuard, numbersIn } from "./guard";
import { hashInputs, LruCache } from "./cache";

export const ANCHOR_SYSTEM = `You read live cricket chat messages and decide which delivery each one is about.
You get the recent deliveries the author had seen when they wrote it. Return JSON only.
- anchorBallId: id of the delivery it reacts to, or null for general banter, predictions about the future, or unrelated talk.
- isSpoiler: true if reading it would reveal or strongly hint at what happened on a delivery (wicket, boundary, six, drop, review result, milestone, match result). Emojis, slang, Hindi/Hinglish and indirect hints count ("🦆", "gaya", "RIP", "chalo ghar", "it's over").
- Predictions about the future are not spoilers.
- confidence: 0 to 1.
- emotion: joy | despair | anger | tension | humour | neutral
- team: IND | AUS | none
- intensity: 0 to 1
- claim: if it states a checkable factual claim about a player's or team's record, rewrite it as one short neutral sentence; otherwise null. Opinions are not claims.
- toxic: true if it is abusive or a personal attack.
Never invent deliveries that are not in the list.
Each message lists the delivery ids its author could see ("seen"); only choose an anchor from that message's own list. Return one result per message, with the same id.`;

// ---------------------------------------------------------------- request / response
export const AnchorInputMessage = z.object({
  id: z.string().min(1).max(64),
  text: z.string().max(500),
  authorDelay: z.number().min(0).max(300),
  writtenAt: z.number().min(0).max(10_000),
});
export type AnchorInputMessage = z.infer<typeof AnchorInputMessage>;
export const AnchorRequestSchema = z.object({
  messages: z.array(AnchorInputMessage).min(1).max(10),
});

// No numeric bounds in the model schema (structured outputs ignore them); we clamp instead.
const AnchorItem = z.object({
  id: z.string(),
  anchorBallId: z.string().nullable(),
  isSpoiler: z.boolean(),
  confidence: z.number(),
  emotion: z.enum(["joy", "despair", "anger", "tension", "humour", "neutral"]),
  team: z.enum(["IND", "AUS", "none"]),
  intensity: z.number(),
  claim: z.string().nullable(),
  toxic: z.boolean(),
});
export const AnchorResponseSchema = z.object({ results: z.array(AnchorItem) });
export type AnchorItem = z.infer<typeof AnchorItem>;

// ---------------------------------------------------------------- context building
const RECENT = 6;
const fbBalls: FallbackBall[] = balls.map((b) => ({
  id: b.id,
  t: b.t,
  tags: b.tags,
  wicketKind: b.wicket?.kind ?? null,
}));

/** Deliveries the author could have seen when writing (never trust device clocks). */
export function seenBalls(m: Pick<AnchorInputMessage, "writtenAt" | "authorDelay">): Delivery[] {
  const P = m.writtenAt - m.authorDelay;
  return balls.filter((b) => b.t <= P);
}

/** Last 6 seen deliveries plus earlier big moments (for "that LBW earlier"). */
export function contextBalls(m: Pick<AnchorInputMessage, "writtenAt" | "authorDelay">): Delivery[] {
  const seen = seenBalls(m);
  const recent = seen.slice(-RECENT);
  const hot = seen
    .slice(0, -RECENT)
    .filter((b) => b.tags.some((t) => HOT_TAGS.includes(t)))
    .slice(-6);
  return [...hot, ...recent];
}

export function compactBall(b: Delivery) {
  return {
    id: b.id,
    bowler: b.bowler,
    batters: [b.striker, b.nonStriker],
    commentary: b.commentary,
    tags: b.tags,
    wicket: b.wicket ? `${b.wicket.kind}: ${b.wicket.batter}` : null,
    review: b.review ? `${b.review.by} side review, ${b.review.outcome}` : null,
    scoreAfter: `${b.scoreAfter.runs}/${b.scoreAfter.wickets}`,
  };
}

export function buildAnchorPrompt(msgs: readonly AnchorInputMessage[]): string {
  const deliveries = new Map<string, Delivery>();
  const items = msgs.map((m) => {
    const ctx = contextBalls(m);
    ctx.forEach((b) => deliveries.set(b.id, b));
    // Ids only: no author names or personal data leave the server.
    return { id: m.id, text: m.text, seen: ctx.map((b) => b.id) };
  });
  const sorted = [...deliveries.values()].sort((a, b) => a.t - b.t).map(compactBall);
  return JSON.stringify({ deliveries: sorted, messages: items });
}

// ---------------------------------------------------------------- post-checks
const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0.5);

export function postCheck(
  item: AnchorItem,
  m: AnchorInputMessage,
): { annotation: Annotation; guardOk: boolean } {
  const ctx = contextBalls(m);
  const allowed = new Set(ctx.map((b) => b.id));
  let anchorBallId = item.anchorBallId;
  let confidence = clamp01(item.confidence);
  if (anchorBallId !== null && !allowed.has(anchorBallId)) {
    // Invented or unseeable delivery → treat as unsure; the engine holds it safely.
    anchorBallId = ctx[ctx.length - 1]?.id ?? null;
    confidence = Math.min(confidence, 0.4);
  }
  let claim = item.claim?.trim() || null;
  let guardOk = true;
  if (claim) {
    const g = factGuard(claim, {
      numbers: numbersIn(m.text),
      ballIds: allowed,
      names: knownNames,
      hinglish: true,
    });
    if (!g.ok) {
      guardOk = false;
      claim = detectClaim(m.text);
    }
  }
  return {
    guardOk,
    annotation: {
      anchorBallId,
      isSpoiler: item.isSpoiler,
      confidence,
      emotion: item.emotion,
      team: item.team,
      intensity: clamp01(item.intensity),
      claim,
      // The word list is always on: a toxic message must never slip through.
      toxic: item.toxic || filterProfanity(m.text).abusive,
      source: "ai",
    },
  };
}

/** Safety net: a confident rule-based spoiler stays a spoiler. */
export function withSafetyNet(ai: Annotation, m: AnchorInputMessage): Annotation {
  if (ai.isSpoiler) return ai;
  const fb = fallbackAnnotate(m, fbBalls);
  if (fb.isSpoiler && fb.confidence >= 0.6) {
    return {
      ...ai,
      isSpoiler: true,
      anchorBallId: ai.anchorBallId ?? fb.anchorBallId,
      confidence: Math.min(ai.confidence, fb.confidence),
    };
  }
  return ai;
}

export function fallbackFor(m: AnchorInputMessage): Annotation {
  return fallbackAnnotate(m, fbBalls);
}

// ---------------------------------------------------------------- batch
const cache = new LruCache<Annotation>(2000);
export const clearAnchorCache = () => cache.clear();

const cacheKey = (m: AnchorInputMessage) => {
  const seen = seenBalls(m);
  return hashInputs({ v: 1, text: m.text, seen: seen[seen.length - 1]?.id ?? null });
};

export interface AnchorBatchResult {
  results: Record<string, Annotation>;
  calls: AiCallMeta[];
}

export async function anchorBatch(
  msgs: readonly AnchorInputMessage[],
  opts: { safetyNet?: boolean } = {},
): Promise<AnchorBatchResult> {
  const safetyNet = opts.safetyNet ?? true;
  const finish = (a: Annotation, m: AnchorInputMessage) =>
    safetyNet && a.source === "ai" ? withSafetyNet(a, m) : a;
  const results: Record<string, Annotation> = {};
  const calls: AiCallMeta[] = [];
  const todo: AnchorInputMessage[] = [];
  for (const m of msgs) {
    const hit = cache.get(cacheKey(m));
    if (hit) results[m.id] = finish(hit, m);
    else todo.push(m);
  }
  if (msgs.length > todo.length) {
    const meta = fallbackMeta("anchor", "", true);
    calls.push({ ...meta, model: "cache", fallback: false, error: undefined });
  }
  if (!todo.length) return { results, calls };

  const { data, meta } = await callStructured({
    feature: "anchor",
    tier: "fast",
    system: ANCHOR_SYSTEM,
    user: buildAnchorPrompt(todo),
    schema: AnchorResponseSchema,
    maxTokens: 300 * todo.length + 200,
  });
  const byId = new Map((data?.results ?? []).map((r) => [r.id, r]));
  let guardFailed = false;
  let missing = 0;
  for (const m of todo) {
    const item = byId.get(m.id);
    if (!item) {
      if (data) missing++;
      results[m.id] = fallbackFor(m);
      continue;
    }
    const { annotation, guardOk } = postCheck(item, m);
    if (!guardOk) guardFailed = true;
    cache.set(cacheKey(m), annotation);
    results[m.id] = finish(annotation, m);
  }
  if (data) meta.guard = guardFailed ? "fail" : "pass";
  if (missing) meta.error = `${missing} result(s) missing → fallback`;
  calls.push(meta);
  return { results, calls };
}

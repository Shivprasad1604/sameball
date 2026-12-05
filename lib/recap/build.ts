/**
 * Ad Gap Recap builder (spec §3.2). Pure: given the balls a fan missed during a
 * replace ad, the room's annotated chat and the fan's playhead, build the card.
 *
 *  - 0 missed  → no card (a tiny "Nothing missed 😌" toast)
 *  - 1–6       → one line per ball, most important first
 *  - > 6       → over-level summary + key moments only
 *  - up to 2 best reactions anchored to missed balls (never toxic or profane)
 *  - never anything after the playhead
 */
import type { Delivery } from "@/lib/data/schemas";
import type { ChatMessage } from "@/lib/timeline/types";
import { filterProfanity } from "@/lib/profanity";

export type RecapLang = "en" | "hi";

export interface RecapLine {
  ballId: string;
  text: string;
  /** Wickets, sixes, fours, drops, reviews, milestones and the result are highlighted. */
  highlight: boolean;
  importance: number;
}

export interface OverSummary {
  over: number;
  runs: number;
  wickets: number;
  text: string;
}

export interface RecapReaction {
  id: string;
  authorId: string;
  text: string;
}

export interface Recap {
  kind: "replace";
  missedBallIds: string[];
  headline: string;
  lines: RecapLine[];
  overs: OverSummary[];
  reactions: RecapReaction[];
  scoreNow: string;
  source: "template" | "ai";
}

const IMPORTANCE: Record<string, number> = {
  result: 100,
  wicket: 90,
  review: 80,
  dropped_catch: 70,
  milestone: 65,
  six: 60,
  boundary: 50,
  extra: 20,
  single: 10,
  dot: 5,
};
export const KEY_MOMENT = 50;

export function importanceOf(b: Delivery): number {
  return Math.max(0, ...b.tags.map((t) => IMPORTANCE[t] ?? 0));
}

export const ballRuns = (b: Delivery) => b.runs + (b.extras?.runs ?? 0);

const surname = (name: string) => name.split(/\s+/).slice(-1)[0];

/** One plain line for one delivery, built only from the structured data. */
export function templateLine(b: Delivery, lang: RecapLang = "en"): string {
  const hi = lang === "hi";
  const bat = surname(b.striker);
  const bowl = surname(b.bowler);
  const parts: string[] = [];
  if (b.wicket) {
    const out = surname(b.wicket.batter);
    const how =
      b.wicket.kind === "lbw"
        ? `lbw b ${bowl}`
        : b.wicket.kind === "caught"
          ? `c ${b.wicket.fielder ? surname(b.wicket.fielder) : "?"} b ${bowl}`
          : b.wicket.kind === "runout"
            ? hi
              ? "रन आउट"
              : "run out"
            : `${b.wicket.kind} b ${bowl}`;
    parts.push(hi ? `आउट! ${out} ${how}` : `OUT! ${out} ${how}`);
    if (b.review) parts.push(hi ? "रिव्यू भी गया" : `review ${b.review.outcome}`);
  }
  if (b.tags.includes("dropped_catch"))
    parts.push(hi ? `कैच छूटा! ${bat} बचे` : `DROPPED! ${bat} survives`);
  if (b.tags.includes("six")) parts.push(hi ? `छक्का! ${bat}` : `SIX! ${bat} off ${bowl}`);
  else if (b.tags.includes("boundary")) parts.push(hi ? `चौका! ${bat}` : `FOUR! ${bat}`);
  if (b.extras?.type === "wide") parts.push(hi ? "वाइड" : "wide");
  if (!parts.length || (b.runs > 0 && !b.tags.includes("six") && !b.tags.includes("boundary"))) {
    const r = b.runs;
    if (r === 0 && !b.extras && !b.wicket) parts.push(hi ? "डॉट बॉल" : "dot ball");
    else if (r > 0) parts.push(hi ? `${r} रन` : `${r} run${r === 1 ? "" : "s"}`);
  }
  if (b.tags.includes("milestone")) parts.push(hi ? `${bat} का अर्धशतक!` : `fifty for ${bat}!`);
  if (b.tags.includes("result")) parts.push(hi ? "मैच खत्म!" : "that's the match!");
  return `${b.id}: ${parts.join(", ")}`;
}

function overSummary(over: number, list: Delivery[], lang: RecapLang): OverSummary {
  const runs = list.reduce((s, b) => s + ballRuns(b), 0);
  const wickets = list.filter((b) => b.wicket).length;
  const n = over + 1; // "Over 18" = deliveries 17.x
  const text =
    lang === "hi"
      ? `ओवर ${n}: ${runs} रन${wickets ? `, ${wickets} विकेट` : ""}`
      : `Over ${n}: ${runs} run${runs === 1 ? "" : "s"}${wickets ? `, ${wickets} wicket${wickets === 1 ? "" : "s"}` : ""}`;
  return { over: n, runs, wickets, text };
}

export function templateHeadline(missed: Delivery[], lang: RecapLang = "en"): string {
  const hi = lang === "hi";
  const w = missed.filter((b) => b.wicket).length;
  if (missed.some((b) => b.tags.includes("result")))
    return hi ? "मैच का अंत हो गया! 😱" : "The match ended! 😱";
  if (w > 1) return hi ? `${w} विकेट गिरे! 😱` : `${w} wickets while you were away! 😱`;
  if (w === 1) return hi ? "एक विकेट गिरा! 😬" : "A wicket while you were away 😬";
  if (missed.some((b) => b.tags.includes("six") || b.tags.includes("boundary")))
    return hi ? "बाउंड्री छूट गई! 🔥" : "You missed some fireworks 🔥";
  return hi ? "कुछ खास नहीं हुआ 😌" : "Quiet spell, nothing wild 😌";
}

/** Up to 2 reactions anchored to missed balls: intense or funny, never toxic or profane. */
export function pickReactions(
  missedIds: ReadonlySet<string>,
  messages: readonly Pick<ChatMessage, "id" | "authorId" | "text" | "annotation" | "isOwn">[],
  max = 2,
): RecapReaction[] {
  return messages
    .filter((m) => {
      const a = m.annotation;
      if (!a || !a.anchorBallId || !missedIds.has(a.anchorBallId) || m.isOwn) return false;
      if (a.toxic) return false;
      const p = filterProfanity(m.text);
      return (
        !p.abusive && p.text === m.text && m.text.trim().length > 0 && !/https?:\/\//i.test(m.text)
      );
    })
    .map((m) => ({
      m,
      score: m.annotation!.intensity + (m.annotation!.emotion === "humour" ? 0.3 : 0),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map(({ m }) => ({ id: m.id, authorId: m.authorId, text: m.text.slice(0, 140) }));
}

export interface BuildRecapInput {
  missed: readonly Delivery[];
  /** All match deliveries (for the score at the playhead). */
  allBalls: readonly Delivery[];
  messages: Parameters<typeof pickReactions>[1];
  playhead: number;
  lang?: RecapLang;
}

/** Returns null when nothing was missed (show the "Nothing missed" toast instead). */
export function buildRecap(i: BuildRecapInput): Recap | null {
  const lang = i.lang ?? "en";
  // Never anything past the fan's playhead.
  const missed = [...i.missed].filter((b) => b.t <= i.playhead).sort((a, b) => a.t - b.t);
  if (!missed.length) return null;
  const ids = missed.map((b) => b.id);

  const ranked = missed
    .map((b, idx) => ({ b, idx, imp: importanceOf(b) }))
    .sort((x, y) => y.imp - x.imp || x.idx - y.idx);
  const long = missed.length > 6;
  const chosen = long ? ranked.filter((r) => r.imp >= KEY_MOMENT) : ranked;
  const lines: RecapLine[] = chosen.map(({ b, imp }) => ({
    ballId: b.id,
    text: templateLine(b, lang),
    highlight: imp >= KEY_MOMENT,
    importance: imp,
  }));

  const overs: OverSummary[] = [];
  if (long) {
    const byOver = new Map<number, Delivery[]>();
    for (const b of missed) byOver.set(b.over, [...(byOver.get(b.over) ?? []), b]);
    for (const [over, list] of byOver) overs.push(overSummary(over, list, lang));
  }

  const atPlayhead =
    [...i.allBalls].filter((b) => b.t <= i.playhead).pop() ?? missed[missed.length - 1];
  const s = atPlayhead.scoreAfter;
  return {
    kind: "replace",
    missedBallIds: ids,
    headline: templateHeadline(missed, lang),
    lines,
    overs,
    reactions: pickReactions(new Set(ids), i.messages, 1),
    scoreNow: `${s.runs}/${s.wickets} (${atPlayhead.id})`,
    source: "template",
  };
}

/** Merge ids from a recap that was interrupted by another ad. */
export function mergeMissed(
  a: readonly string[],
  b: readonly string[],
  order: readonly Delivery[],
) {
  const set = new Set([...a, ...b]);
  return order.filter((d) => set.has(d.id)).map((d) => d.id);
}

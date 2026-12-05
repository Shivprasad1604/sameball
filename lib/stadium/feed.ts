/**
 * Stadium Mode feed (pure, client-safe): what a fan at the ground should see
 * at playhead P. Stadium fans have delay 0, so P is ground time. Everything
 * is derived from the structured match data; nothing past P is ever returned.
 */
import { balls, match } from "@/lib/data";
import type { Delivery } from "@/lib/data/schemas";

export interface Nudge {
  key: string;
  t: number;
  kind: "field" | "bowling";
  text: string;
}

export interface StoppageNow {
  kind: string;
  text: string;
  /** Seconds until play should resume; null when not known. */
  resumeIn: number | null;
}

export type ReviewState =
  | { phase: "pending"; ball: Delivery; text: string; resumeIn: number }
  | { phase: "decided"; ball: Delivery };

/** How long a decided review card stays pinned, in match seconds. */
export const REVIEW_PIN_SEC = 90;
const NUDGE_SEC = 45;

export interface StadiumFeed {
  nudges: Nudge[];
  stoppage: StoppageNow | null;
  review: ReviewState | null;
  /** Every decided review so far, newest first (for the "past reviews" list). */
  pastReviews: Delivery[];
}

const NUDGES: Nudge[] = [
  ...match.fieldChanges.map((f) => ({
    key: `f-${f.t}`,
    t: f.t,
    kind: "field" as const,
    text: f.text,
  })),
  ...match.bowlingChanges.map((b) => ({
    key: `b-${b.t}`,
    t: b.t,
    kind: "bowling" as const,
    text: b.text,
  })),
].sort((a, b) => a.t - b.t);

const REVIEWED = balls.filter((b) => b.review);

/** When the review of this ball is decided: end of its review stoppage, else the ball itself. */
export function reviewDecidedAt(b: Delivery): number {
  const s = match.stoppages.find((x) => x.kind === "review" && x.t >= b.t && x.t - b.t < 30);
  return s ? s.t + dur(s) : b.t;
}

/** Stoppages with no known duration show for a minute, without a countdown. */
const UNKNOWN_STOP_SEC = 60;
const dur = (s: { durationSec: number | null }) => s.durationSec ?? UNKNOWN_STOP_SEC;

export function stadiumFeed(P: number): StadiumFeed {
  const nudges = NUDGES.filter((n) => n.t <= P && P - n.t < NUDGE_SEC).reverse();

  const s = match.stoppages.find((x) => x.t <= P && P < x.t + dur(x));
  const stoppage = s
    ? {
        kind: s.kind,
        text: s.text,
        resumeIn: s.durationSec === null ? null : Math.ceil(s.t + s.durationSec - P),
      }
    : null;

  let review: ReviewState | null = null;
  for (const b of REVIEWED) {
    if (b.t > P) continue;
    const decided = reviewDecidedAt(b);
    if (P < decided) {
      review = {
        phase: "pending",
        ball: b,
        text: s?.kind === "review" ? s.text : "The third umpire is checking.",
        resumeIn: Math.ceil(decided - P),
      };
    } else if (P - decided < REVIEW_PIN_SEC) {
      review = { phase: "decided", ball: b };
    }
  }
  const pastReviews = REVIEWED.filter((b) => reviewDecidedAt(b) <= P).reverse();
  return { nudges, stoppage, review, pastReviews };
}

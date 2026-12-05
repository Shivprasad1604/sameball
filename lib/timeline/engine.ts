/**
 * The timeline engine: decides, for one viewer, which chat messages may be shown.
 *
 * Release rules (see DECISIONS.md):
 *  1. Anchored to ball b with confidence ≥ 0.6 → release when P ≥ b.t + REVEAL_GAP.
 *  2. General (no anchor) and not a spoiler → release immediately.
 *  3. Otherwise (low-confidence spoiler, invalid anchor) → gate on the latest ball the
 *     author could have seen; if none, on the next ball after the author's playhead.
 *  4. When unsure, hold (e.g. annotation still pending).
 *  5. The viewer's own messages are shown immediately.
 *  6. Messages already shown are never hidden again (callers keep a released set).
 *  8. Peek mode releases everything; spoilers get a 👀 tag in the UI.
 *  +  Hot window (our addition, see DECISIONS.md): anything an author writes within
 *     HOT_WINDOW seconds of seeing a high-impact ball is held until the viewer has
 *     seen that ball too. This is a safety net for classifier misses ("क्या शॉट है 🔥").
 * Pure functions only: no React, no clocks.
 */
import type { ChatMessage, Gate, ViewerView } from "./types";

export const REVEAL_GAP = 1.5;
export const CONFIDENCE_THRESHOLD = 0.6;
/** Seconds of the author's own time after a high-impact ball during which we hold everything. */
export const HOT_WINDOW = 25;

export interface BallRef {
  id: string;
  t: number;
  /** High-impact ball (wicket, six, four, drop, milestone, review, result). */
  hot?: boolean;
}

export const HOT_TAGS = [
  "wicket",
  "six",
  "boundary",
  "dropped_catch",
  "milestone",
  "review",
  "result",
];

/** Index balls once for fast lookups during a tick. */
export class BallIndex {
  readonly sorted: readonly BallRef[];
  private readonly byId: Map<string, BallRef>;
  constructor(balls: readonly BallRef[]) {
    this.sorted = [...balls].sort((a, b) => a.t - b.t);
    this.byId = new Map(this.sorted.map((b) => [b.id, b]));
  }
  get(id: string): BallRef | undefined {
    return this.byId.get(id);
  }
  /** Latest ball with t ≤ time. */
  latestAtOrBefore(time: number): BallRef | undefined {
    let found: BallRef | undefined;
    for (const b of this.sorted) {
      if (b.t <= time) found = b;
      else break;
    }
    return found;
  }
  /** First ball with t > time. */
  firstAfter(time: number): BallRef | undefined {
    return this.sorted.find((b) => b.t > time);
  }
  /** Latest high-impact ball with t ≤ time. */
  latestHotAtOrBefore(time: number): BallRef | undefined {
    let found: BallRef | undefined;
    for (const b of this.sorted) {
      if (b.t > time) break;
      if (b.hot) found = b;
    }
    return found;
  }
}

/** Work out when a message may be released. */
export function resolveGate(msg: ChatMessage, index: BallIndex): Gate {
  if (msg.isOwn) return { kind: "immediate" };
  const a = msg.annotation;
  if (!a) return { kind: "hold" };
  return applyHotWindow(baseGate(msg, index), msg, index);
}

function baseGate(msg: ChatMessage, index: BallIndex): Gate {
  const a = msg.annotation!;
  const authorPlayhead = msg.writtenAt - msg.authorDelay;

  if (a.anchorBallId !== null && a.confidence >= CONFIDENCE_THRESHOLD) {
    const b = index.get(a.anchorBallId);
    // The author must have been able to see the ball; otherwise the anchor is wrong.
    if (b && b.t <= authorPlayhead) {
      return { kind: "ball", ballId: b.id, ballT: b.t, reason: "anchored" };
    }
  }

  if (a.anchorBallId === null && !a.isSpoiler) return { kind: "immediate" };

  // Unsure: gate on the latest ball the author could have seen.
  const latest = index.latestAtOrBefore(authorPlayhead);
  if (latest) return { kind: "ball", ballId: latest.id, ballT: latest.t, reason: "author-latest" };
  const next = index.firstAfter(authorPlayhead);
  if (next) return { kind: "ball", ballId: next.id, ballT: next.t, reason: "next-ball" };
  return { kind: "hold" };
}

/** Never release earlier than a high-impact ball the author had just seen. */
function applyHotWindow(gate: Gate, msg: ChatMessage, index: BallIndex): Gate {
  if (gate.kind === "hold") return gate;
  const authorPlayhead = msg.writtenAt - msg.authorDelay;
  const hot = index.latestHotAtOrBefore(authorPlayhead);
  if (!hot || authorPlayhead - hot.t > HOT_WINDOW) return gate;
  if (gate.kind === "ball" && gate.ballT >= hot.t) return gate;
  return { kind: "ball", ballId: hot.id, ballT: hot.t, reason: "hot-window" };
}

/** Is this gate open for the viewer right now? */
export function isGateOpen(gate: Gate, view: ViewerView): boolean {
  if (view.peek) return true;
  switch (gate.kind) {
    case "immediate":
      return true;
    case "hold":
      return false;
    case "ball":
      if (view.replaceAdStart !== null && gate.ballT >= view.replaceAdStart) return false;
      return view.P >= gate.ballT + REVEAL_GAP;
  }
}

export interface TickResult {
  /** Newly released messages, in ball order then writing order. */
  released: ChatMessage[];
  /** Ids still held for this viewer. */
  held: string[];
}

/**
 * One pass of the release rules. `alreadyReleased` is never shrunk: shown
 * messages stay shown even if the delay grows (rule 6).
 */
export function computeRelease(
  messages: readonly ChatMessage[],
  index: BallIndex,
  view: ViewerView,
  alreadyReleased: ReadonlySet<string>,
): TickResult {
  const released: { msg: ChatMessage; order: number }[] = [];
  const held: string[] = [];
  for (const msg of messages) {
    if (alreadyReleased.has(msg.id)) continue;
    const gate = resolveGate(msg, index);
    if (isGateOpen(gate, view)) {
      released.push({ msg, order: gate.kind === "ball" ? gate.ballT : -1 });
    } else {
      held.push(msg.id);
    }
  }
  released.sort((a, b) => a.order - b.order || a.msg.writtenAt - b.msg.writtenAt);
  return { released: released.map((r) => r.msg), held };
}

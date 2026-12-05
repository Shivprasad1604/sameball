/**
 * Derives what a fan should see (score, batters, required rate…) from the
 * deliveries visible at *their* playhead. Pure functions, facts only from data.
 */
import type { Delivery, Match } from "@/lib/data/schemas";

export interface BatterLine {
  name: string;
  runs: number;
  balls: number;
  onStrike: boolean;
}

export interface Situation {
  runs: number;
  wickets: number;
  /** Legal balls bowled in the innings. */
  legalBalls: number;
  oversText: string;
  target: number;
  need: number;
  ballsLeft: number;
  requiredRate: number | null;
  batters: BatterLine[];
  bowler: string | null;
  lastBall: Delivery | null;
  /** The last up-to-6 balls for the "this over" strip. */
  recent: Delivery[];
  isLastOver: boolean;
  won: boolean;
}

export const shortName = (full: string) => full.split(" ").slice(-1)[0];

export function oversText(legalBalls: number): string {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

export function deriveSituation(match: Match, visible: readonly Delivery[]): Situation {
  const startLegal = match.start.overs * 6;
  let legal = startLegal;
  const bat = new Map<string, { runs: number; balls: number }>(
    Object.entries(match.start.batters).map(([n, s]) => [n, { ...s }]),
  );
  const out = new Set<string>();
  for (const d of visible) {
    const striker = bat.get(d.striker) ?? { runs: 0, balls: 0 };
    striker.runs += d.runs;
    if (d.extras?.type !== "wide") striker.balls += 1;
    bat.set(d.striker, striker);
    if (!bat.has(d.nonStriker)) bat.set(d.nonStriker, { runs: 0, balls: 0 });
    if (d.legal) legal += 1;
    if (d.wicket) out.add(d.wicket.batter);
  }
  const last = visible[visible.length - 1] ?? null;
  const runs = last ? last.scoreAfter.runs : match.start.runs;
  const wickets = last ? last.scoreAfter.wickets : match.start.wickets;
  const ballsLeft = Math.max(0, match.totalOvers * 6 - legal);
  const need = Math.max(0, match.target - runs);

  // Who is at the crease now: the last ball's pair minus anyone out, plus the incoming batter.
  let crease: string[] = last ? [last.striker, last.nonStriker] : Object.keys(match.start.batters);
  crease = crease.filter((n) => !out.has(n));
  const batters: BatterLine[] = crease.map((name) => ({
    name,
    ...(bat.get(name) ?? { runs: 0, balls: 0 }),
    onStrike: false,
  }));
  return {
    runs,
    wickets,
    legalBalls: legal,
    oversText: oversText(legal),
    target: match.target,
    need,
    ballsLeft,
    requiredRate: ballsLeft > 0 ? Math.round((need / ballsLeft) * 6 * 100) / 100 : null,
    batters,
    bowler: last?.bowler ?? null,
    lastBall: last,
    recent: visible.slice(-6),
    isLastOver: legal >= (match.totalOvers - 1) * 6 && need > 0,
    won: need === 0,
  };
}

/** Short label for a ball chip: W, 4, 6, •, 1, 2, Wd… */
export function ballGlyph(d: Delivery): string {
  if (d.wicket) return "W";
  if (d.extras?.type === "wide") return "Wd";
  if (d.extras?.type === "noball") return "Nb";
  if (d.runs === 0) return "•";
  return String(d.runs);
}

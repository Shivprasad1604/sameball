/**
 * Banter Referee, rule-based path (client-safe). Checks a stat claim from the
 * chat against the demo stats file. Used as the fallback when AI is off or
 * fails, and as the sanity check for the AI's verdict.
 */
import { z } from "zod";
import { playerStats } from "@/lib/data";
import type { PlayerStats } from "@/lib/data/schemas";

export const VERDICTS = ["TRUE", "FALSE", "MISLEADING", "UNVERIFIABLE"] as const;
export type VerdictKind = (typeof VERDICTS)[number];

export const STAT_KEYS = [
  "matches",
  "runs",
  "strikeRate",
  "chaseStrikeRate",
  "avgVsPace",
  "avgVsSpin",
  "fiftiesInChases",
  "wickets",
  "deathOverEconomy",
  "catchesDroppedThisSeason",
  "lbwDismissalsThisYear",
] as const;
export type StatKey = (typeof STAT_KEYS)[number];

export const STAT_LABEL: Record<StatKey, string> = {
  matches: "T20I matches",
  runs: "T20I runs",
  strikeRate: "strike rate",
  chaseStrikeRate: "strike rate in chases",
  avgVsPace: "average vs pace",
  avgVsSpin: "average vs spin",
  fiftiesInChases: "fifties in chases",
  wickets: "T20I wickets",
  deathOverEconomy: "death-over economy",
  catchesDroppedThisSeason: "catches dropped this season",
  lbwDismissalsThisYear: "LBW dismissals this year",
};

export const VerdictSchema = z.object({
  verdict: z.enum(VERDICTS),
  playerId: z.string().nullable(),
  stat: z.enum(STAT_KEYS).nullable(),
  /** One short sentence, shown under the badge. */
  explanation: z.string(),
  source: z.enum(["ai", "rules"]),
});
export type Verdict = z.infer<typeof VerdictSchema>;

const players = Object.values(playerStats.players) as PlayerStats[];

export function findPlayer(text: string): PlayerStats | null {
  const n = ` ${text.toLowerCase().replace(/[^a-z0-9\s]/g, " ")} `;
  for (const p of players) {
    if ([p.name.toLowerCase(), ...p.aliases].some((a) => n.includes(` ${a} `))) return p;
  }
  return null;
}

export function findStat(text: string): StatKey | null {
  const n = text.toLowerCase();
  const chase = /\bchas(e|es|ing)\b/.test(n);
  if (/strike ?rate|\bsr\b/.test(n)) return chase ? "chaseStrikeRate" : "strikeRate";
  if (/\b(fift(y|ies)|50s)\b/.test(n)) return "fiftiesInChases";
  if (/\baverag(e|es|ing)\b|\bavg\b/.test(n)) {
    if (/\bspin/.test(n)) return "avgVsSpin";
    if (/\b(pace|seam|fast|quick)/.test(n)) return "avgVsPace";
    return null;
  }
  if (/econom/.test(n)) return "deathOverEconomy";
  if (/\blbw\b/.test(n)) return "lbwDismissalsThisYear";
  if (/\bdrop(ped|s)?\b/.test(n)) return "catchesDroppedThisSeason";
  if (/\bwickets?\b|\bwkts?\b/.test(n)) return "wickets";
  if (/\bruns\b/.test(n)) return "runs";
  if (/\bmatches\b|\bgames\b|\bt20is\b|\bplayed\b/.test(n)) return "matches";
  return null;
}

type Cmp = "gt" | "lt" | "eq";
function comparator(text: string): Cmp {
  let n = text.toLowerCase();
  // "death-over economy" / "last over" name a phase of play, not a comparison.
  n = n.replace(/\b(death|last|final|powerplay)[\s-]overs?\b/g, " ");
  if (/\b(above|over|more than|at least|beyond)\b|>/.test(n)) return "gt";
  if (/\b(under|below|less than|fewer than|at most)\b|</.test(n)) return "lt";
  return "eq";
}

/** First plain number in the claim (ignores ball ids like 16.3 only when it is the stat itself). */
const WORD_NUMS: Record<string, number> = {
  zero: 0,
  none: 0,
  never: 0,
  one: 1,
  once: 1,
  two: 2,
  twice: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};
function claimedNumber(text: string): number | null {
  const m = text.replace(/,/g, "").match(/\d+(?:\.\d+)?/);
  if (m) return Number(m[0]);
  // "a six" is a shot, not a number: only count "six" before a noun like "times".
  const w = text
    .toLowerCase()
    .match(
      /\b(zero|one|once|two|twice|three|four|five|six|seven|eight|nine|ten)\b(?!\s+(over|hit|ball)s?\b)/,
    );
  if (!w || (/\b(a|the)\s+six\b/i.test(text) && w[1] === "six")) return null;
  return WORD_NUMS[w[1]];
}

/** Small counts must match exactly; rates and averages get 2.5% slack for rounding. */
const close = (a: number, b: number) =>
  Number.isInteger(b) && Math.abs(b) < 40
    ? a === b
    : Math.abs(a - b) <= Math.max(0.5, Math.abs(b) * 0.025);

function holds(actual: number, claimed: number, cmp: Cmp) {
  if (cmp === "gt") return actual >= claimed;
  if (cmp === "lt") return actual <= claimed;
  return close(actual, claimed);
}

const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

export function verifyClaim(text: string): Verdict {
  const p = findPlayer(text);
  const stat = findStat(text);
  const claimed = claimedNumber(text);
  const base = { playerId: p?.id ?? null, stat, source: "rules" as const };
  if (!p || !stat) {
    return {
      ...base,
      verdict: "UNVERIFIABLE",
      explanation: "No matching player stat in the demo stats file.",
    };
  }
  const actual = p[stat];
  if (actual === null) {
    return {
      ...base,
      verdict: "UNVERIFIABLE",
      explanation: `${p.name} has no ${STAT_LABEL[stat]} in the stats file.`,
    };
  }
  const fact = `${p.name}, ${STAT_LABEL[stat]}: ${fmt(actual)}.`;
  if (claimed === null) {
    return { ...base, verdict: "UNVERIFIABLE", explanation: `No number to check. ${fact}` };
  }
  if (holds(actual, claimed, comparator(text))) {
    return { ...base, verdict: "TRUE", explanation: fact };
  }
  // The number is real, but belongs to a different stat of the same player.
  const other = STAT_KEYS.find(
    (k) => k !== stat && p[k] !== null && close(p[k] as number, claimed),
  );
  if (other) {
    return {
      ...base,
      verdict: "MISLEADING",
      explanation: `${fmt(claimed)} is ${p.name}'s ${STAT_LABEL[other]}, not ${STAT_LABEL[stat]}. ${fact}`,
    };
  }
  return { ...base, verdict: "FALSE", explanation: fact };
}

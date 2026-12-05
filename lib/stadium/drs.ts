/**
 * DRS explainer, rule-based part (client-safe). Turns the structured
 * `review.evidence` of a delivery into plain-language steps. The AI only
 * rewrites the one-line explanation (lib/ai/stadium.ts); the steps, icons and
 * verdict always come straight from the data.
 */
import type { Delivery, Review } from "@/lib/data/schemas";
import { z } from "zod";

export interface DrsStep {
  label: string;
  result: string;
  icon: "✅" | "❌" | "⚠️";
}

export interface DrsCard {
  ballId: string;
  verdictLine: string;
  steps: DrsStep[];
  umpiresCallNote: string | null;
  explanation: string;
  source: "ai" | "data";
}

export const DrsAiSchema = z.object({ plainExplanation: z.string() });

const UC_NOTE =
  "Umpire's call: the ball-tracking was too close to overturn, so the on-field decision stands.";

type Evidence = NonNullable<Review["evidence"]>;

export function drsSteps(e: Evidence): DrsStep[] {
  const steps: DrsStep[] = [];
  steps.push(
    e.pitching === "in_line"
      ? { label: "Pitched", result: "in line", icon: "✅" }
      : e.pitching === "outside_leg"
        ? { label: "Pitched", result: "outside leg: can't be LBW", icon: "❌" }
        : { label: "Pitched", result: "outside off", icon: "✅" },
  );
  steps.push(
    e.impact === "in_line"
      ? { label: "Impact", result: "in line", icon: "✅" }
      : e.impact === "umpires_call"
        ? { label: "Impact", result: "umpire's call", icon: "⚠️" }
        : { label: "Impact", result: "outside the line", icon: "❌" },
  );
  steps.push(
    e.wickets === "hitting"
      ? { label: "Wickets", result: "hitting the stumps", icon: "✅" }
      : e.wickets === "umpires_call"
        ? { label: "Wickets", result: "clipping: umpire's call", icon: "⚠️" }
        : { label: "Wickets", result: "missing the stumps", icon: "❌" },
  );
  if (e.ultraedge !== "n/a") {
    steps.push(
      e.ultraedge === "no_spike"
        ? { label: "UltraEdge", result: "no bat involved", icon: "✅" }
        : { label: "UltraEdge", result: "spike: bat first", icon: "❌" },
    );
  }
  return steps;
}

export function verdictLine(d: Delivery): string {
  const r = d.review!;
  const out = r.outcome === "upheld" ? r.originalDecision === "out" : r.originalDecision !== "out";
  const who = d.wicket?.batter ?? d.striker;
  return `${out ? "OUT" : "NOT OUT"}: ${r.outcome === "upheld" ? "the on-field call stays" : "decision overturned"} · ${who}`;
}

/** Template explanation from the data; also the fallback when AI is off or fails the guard. */
export function templateExplanation(d: Delivery): string {
  const r = d.review!;
  const e = r.evidence;
  if (!e) return "Ball-tracking details not available yet.";
  const who = d.wicket?.batter ?? d.striker;
  const uc = e.impact === "umpires_call" || e.wickets === "umpires_call";
  if (r.outcome === "upheld" && uc) {
    return `It was only just clipping the stumps, too close to overturn, so ${who} stays ${r.originalDecision === "out" ? "out" : "not out"}.`;
  }
  if (r.outcome === "upheld") {
    return `The replays backed the umpire: ${who} is ${r.originalDecision === "out" ? "out" : "not out"}.`;
  }
  return `The replays showed the umpire got it wrong, so the decision is reversed.`;
}

export function drsCardFromData(d: Delivery): DrsCard {
  const e = d.review!.evidence;
  return {
    ballId: d.id,
    verdictLine: verdictLine(d),
    steps: e ? drsSteps(e) : [],
    umpiresCallNote:
      e && (e.impact === "umpires_call" || e.wickets === "umpires_call") ? UC_NOTE : null,
    explanation: templateExplanation(d),
    source: "data",
  };
}

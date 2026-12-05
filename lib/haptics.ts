/**
 * Haptics (Vibration API). Patterns from the spec: dot none, 1-2 runs one
 * short tap, four two taps, six three taps, wicket one long buzz, review
 * short-long, result a celebration. Silently does nothing where the API is
 * missing (iOS Safari, desktop).
 */
import type { Delivery } from "@/lib/data/schemas";

export type HapticKind = "runs" | "four" | "six" | "wicket" | "review" | "result";

export const HAPTIC_PATTERNS: Record<HapticKind, number[]> = {
  runs: [60],
  four: [60, 90, 60],
  six: [60, 90, 60, 90, 60],
  wicket: [600],
  review: [80, 120, 400],
  result: [100, 60, 100, 60, 100, 60, 400],
};

export const HAPTIC_LEGEND: { kind: HapticKind; label: string; feel: string }[] = [
  { kind: "runs", label: "1 or 2 runs", feel: "one short tap" },
  { kind: "four", label: "Four", feel: "two taps" },
  { kind: "six", label: "Six", feel: "three taps" },
  { kind: "wicket", label: "Wicket", feel: "one long buzz" },
  { kind: "review", label: "Review", feel: "short then long" },
  { kind: "result", label: "Result", feel: "celebration" },
];

/** The strongest event on a ball wins; dots get nothing. */
export function hapticFor(b: Delivery): HapticKind | null {
  const t = b.tags;
  if (t.includes("result")) return "result";
  if (t.includes("wicket")) return "wicket";
  if (t.includes("review")) return "review";
  if (t.includes("six") || b.runs === 6) return "six";
  if (b.runs === 4) return "four";
  if (b.runs > 0 || (b.extras?.runs ?? 0) > 0) return "runs";
  return null;
}

export const canVibrate = () =>
  typeof navigator !== "undefined" && typeof navigator.vibrate === "function";

export function buzz(kind: HapticKind): boolean {
  if (!canVibrate()) return false;
  return navigator.vibrate(HAPTIC_PATTERNS[kind]);
}

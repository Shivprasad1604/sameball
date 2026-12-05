/**
 * StreamSimulator: turns ground time T + a fan's delay + the ad breaks on the
 * fan's stream into the fan's playhead P (the moment of the match they see).
 *
 * Ad breaks are stored in *content* time (playhead time):
 *  - replace: the ad replaces live video. P keeps moving; balls in [start, end) are missed.
 *  - pause:   the stream freezes at `start` for `durationSec` seconds of real time and
 *             resumes where it left off. Nothing is missed but the delay grows.
 *
 * Everything here is a pure function of its inputs.
 */
import type { AdKind } from "@/lib/data/schemas";

export interface ViewerAd {
  id: string;
  kind: AdKind;
  /** Content time (playhead) at which the ad started. */
  startT: number;
  /** Length in seconds. `null` while a manual ad is still running. */
  durationSec: number | null;
  source: "schedule" | "manual" | "director";
  /** A pause ad whose extra delay was replaced by a later re-sync. */
  absorbed?: boolean;
  /** A manual ad the app ended after 90s because the fan forgot "I'm back". */
  autoEnded?: boolean;
}

export interface StreamState {
  /** Fan playhead P. */
  P: number;
  /** Effective delay T − P (base delay plus any pause ads). */
  delay: number;
  /** The ad currently on screen, if any. */
  activeAd: ViewerAd | null;
}

const adEnd = (ad: ViewerAd) => (ad.durationSec === null ? Infinity : ad.startT + ad.durationSec);

export function computeStream(T: number, baseDelay: number, ads: readonly ViewerAd[]): StreamState {
  let shift = 0;
  const pauses = ads
    .filter((a) => a.kind === "pause" && !a.absorbed)
    .sort((a, b) => a.startT - b.startT);

  for (const ad of pauses) {
    const content = T - baseDelay - shift;
    if (content < ad.startT) break;
    const dur = ad.durationSec ?? Infinity;
    if (content < ad.startT + dur) {
      // Frozen on the ad.
      return { P: ad.startT, delay: T - ad.startT, activeAd: ad };
    }
    shift += dur;
  }

  const P = T - baseDelay - shift;
  const activeAd = ads.find((a) => a.kind === "replace" && a.startT <= P && P < adEnd(a)) ?? null;
  return { P, delay: T - P, activeAd };
}

/** Ball ids whose broadcast moment fell inside a replace ad: [start, end). */
export function missedBallIds(
  ad: ViewerAd,
  balls: readonly { id: string; t: number }[],
  upToP: number,
): string[] {
  if (ad.kind !== "replace") return [];
  const end = Math.min(adEnd(ad), upToP);
  return balls.filter((b) => b.t >= ad.startT && b.t < end).map((b) => b.id);
}

/**
 * Is ball `t` on this fan's screen yet? During a replace ad, balls from the
 * ad's start onwards stay hidden until the ad ends (the recap shows them).
 */
export function isBallVisible(t: number, s: Pick<StreamState, "P" | "activeAd">): boolean {
  if (t > s.P) return false;
  if (s.activeAd && s.activeAd.kind === "replace" && t >= s.activeAd.startT) return false;
  return true;
}

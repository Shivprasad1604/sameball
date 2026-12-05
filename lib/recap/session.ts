/**
 * What the recap card shows, driven by a viewer's ad-start / ad-end events.
 * Pure reducer (tested), used by the room's recap controller.
 *
 *  - replace ad ends → recap of the missed balls (or a "Nothing missed 😌" toast)
 *  - pause ad ends   → "Your stream is now Ns further behind" card
 *  - another ad starts while a recap is open → the card closes and its balls
 *    are carried over; the next recap merges them in
 */
import type { ViewerEvent } from "@/lib/store/viewer";

export type RecapCardState =
  | { type: "replace"; missedBallIds: string[]; autoEnded: boolean }
  | { type: "pause"; extraDelaySec: number; carriedBallIds: string[] };

export interface RecapSession {
  card: RecapCardState | null;
  /** Balls from a recap that another ad interrupted. */
  carry: string[];
  /** Total extra delay from pause ads since the last pause card. */
  extraDelay: number;
}

export const initialRecapSession: RecapSession = { card: null, carry: [], extraDelay: 0 };

export interface RecapOutcome {
  session: RecapSession;
  /** Show this short toast instead of (or as well as) a card. */
  toast?: string;
}

const union = (a: string[], b: string[], order: (ids: string[]) => string[]) =>
  order([...new Set([...a, ...b])]);

export function recapReducer(
  s: RecapSession,
  e: Pick<ViewerEvent, "kind" | "ad">,
  order: (ids: string[]) => string[] = (x) => x,
): RecapOutcome {
  if (e.kind === "ad-start") {
    if (s.card?.type === "replace") {
      return { session: { ...s, card: null, carry: union(s.carry, s.card.missedBallIds, order) } };
    }
    if (s.card?.type === "pause") {
      return {
        session: { ...s, card: null, carry: union(s.carry, s.card.carriedBallIds, order) },
      };
    }
    return { session: s };
  }
  if (e.kind !== "ad-end" || !e.ad) return { session: s };

  if (e.ad.kind === "pause") {
    const extra = s.extraDelay + (e.ad.durationSec ?? 0);
    return {
      session: {
        card: { type: "pause", extraDelaySec: Math.round(extra), carriedBallIds: s.carry },
        carry: [],
        extraDelay: 0,
      },
    };
  }
  const ids = union(s.carry, e.ad.missed, order);
  if (!ids.length) {
    return {
      session: { ...s, card: null, carry: [] },
      toast: e.ad.autoEnded
        ? "Back from the ad? We ended it after 90s. Nothing missed 😌"
        : "Nothing missed 😌",
    };
  }
  return {
    session: {
      card: { type: "replace", missedBallIds: ids, autoEnded: !!e.ad.autoEnded },
      carry: [],
      extraDelay: 0,
    },
  };
}

export function dismissRecap(s: RecapSession): RecapSession {
  return { ...s, card: null, carry: [] };
}

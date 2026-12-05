/**
 * Turns a batch of newly released messages into what the UI animates:
 * at most `max` messages pop in; the rest collapse into "+N more reactions to 16.3".
 */
import type { ChatMessage } from "./types";

export const MAX_STAGGERED = 8;

export interface RevealPlan {
  animate: ChatMessage[];
  collapsed: { ballId: string | null; count: number; ids: string[] }[];
}

export function planReveal(released: readonly ChatMessage[], max = MAX_STAGGERED): RevealPlan {
  const animate = released.slice(0, max);
  const rest = released.slice(max);
  const groups = new Map<string, { ballId: string | null; count: number; ids: string[] }>();
  for (const m of rest) {
    const ballId = m.annotation?.anchorBallId ?? null;
    const key = ballId ?? "general";
    const g = groups.get(key) ?? { ballId, count: 0, ids: [] };
    g.count += 1;
    g.ids.push(m.id);
    groups.set(key, g);
  }
  return { animate, collapsed: [...groups.values()] };
}

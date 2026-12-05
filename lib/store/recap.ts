"use client";
/** The room's Ad Gap Recap state (main viewer). */
import { create } from "zustand";
import {
  dismissRecap,
  initialRecapSession,
  recapReducer,
  type RecapSession,
} from "@/lib/recap/session";
import type { RecapAi } from "@/lib/recap/schema";
import type { ViewerEvent } from "@/lib/store/viewer";

interface RecapStore {
  session: RecapSession;
  /** Bumps on every new card, so the card restarts its timer and AI request. */
  cardSeq: number;
  ai: RecapAi | null;
  aiState: "idle" | "loading" | "done";
  apply: (
    e: Pick<ViewerEvent, "kind" | "ad">,
    order?: (ids: string[]) => string[],
  ) => string | undefined;
  setAi: (ai: RecapAi | null, state: RecapStore["aiState"]) => void;
  dismiss: () => void;
  reset: () => void;
}

export const useRecap = create<RecapStore>((set, get) => ({
  session: initialRecapSession,
  cardSeq: 0,
  ai: null,
  aiState: "idle",
  apply: (e, order) => {
    const before = get().session.card;
    const { session, toast } = recapReducer(get().session, e, order);
    const isNew = session.card !== null && session.card !== before;
    set({
      session,
      ...(isNew ? { cardSeq: get().cardSeq + 1, ai: null, aiState: "idle" as const } : {}),
    });
    return toast;
  },
  setAi: (ai, aiState) => set({ ai, aiState }),
  dismiss: () => set({ session: dismissRecap(get().session), ai: null, aiState: "idle" }),
  reset: () => set({ session: initialRecapSession, ai: null, aiState: "idle" }),
}));

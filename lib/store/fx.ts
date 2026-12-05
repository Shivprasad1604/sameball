/** Short-lived visual effects + Gilli's mood, driven by viewer events. */
import { create } from "zustand";
import type { GilliMood } from "@/components/mascot/Gilli";

export type FxKind = "wicket" | "six" | "four" | "drop" | "win";

interface FxStore {
  mood: GilliMood;
  moodUntil: number;
  /** Increments per effect so components can replay animations. */
  seq: Record<FxKind, number>;
  fire: (k: FxKind) => void;
  setMood: (m: GilliMood, ms?: number) => void;
}

const moodFor: Record<FxKind, GilliMood> = {
  wicket: "shocked",
  six: "party",
  four: "party",
  drop: "crying",
  win: "party",
};

export const useFx = create<FxStore>((set, get) => ({
  mood: "idle",
  moodUntil: 0,
  seq: { wicket: 0, six: 0, four: 0, drop: 0, win: 0 },
  fire: (k) => {
    const s = get();
    set({ seq: { ...s.seq, [k]: s.seq[k] + 1 } });
    s.setMood(moodFor[k], k === "win" ? 60_000 : 3500);
  },
  setMood: (mood, ms = 3500) => set({ mood, moodUntil: Date.now() + ms }),
}));

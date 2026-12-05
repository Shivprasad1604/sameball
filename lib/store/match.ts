/** Global match clock state (ground time T). */
import { create } from "zustand";
import { advance, jumpTo, type ClockSpeed } from "@/lib/sim/clock";
import { ballById, match } from "@/lib/data";

/** The demo runs long enough for the slowest stream (90s + ads) to see the finish. */
export const END_T = match.result.t + 150;

interface MatchStore {
  T: number;
  speed: ClockSpeed;
  playing: boolean;
  /** Bumped on every jump/reset so viewers can rebuild their state. */
  epoch: number;
  advance: (realDt: number) => void;
  setPlaying: (p: boolean) => void;
  setSpeed: (s: ClockSpeed) => void;
  jumpToBall: (ballId: string, lead?: number) => void;
  jumpToT: (T: number) => void;
  reset: () => void;
}

export const useMatch = create<MatchStore>((set, get) => ({
  T: 0,
  speed: 1,
  playing: false,
  epoch: 0,
  advance: (realDt) => {
    const s = get();
    const next = advance(s, realDt, END_T);
    if (next.T !== s.T) set({ T: next.T, playing: next.T < END_T ? s.playing : false });
  },
  setPlaying: (playing) => set({ playing }),
  setSpeed: (speed) => set({ speed }),
  jumpToBall: (ballId, lead) => {
    const b = ballById.get(ballId);
    if (!b) return;
    set((s) => ({ T: jumpTo(s, b.t, lead).T, epoch: s.epoch + 1 }));
  },
  jumpToT: (T) => set((s) => ({ T: Math.max(0, Math.min(END_T, T)), epoch: s.epoch + 1 })),
  reset: () => set((s) => ({ T: 0, playing: false, speed: 1, epoch: s.epoch + 1 })),
}));

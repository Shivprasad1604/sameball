/**
 * MatchClock: the ground-time clock T (seconds since the demo started).
 * It never reads the wall clock itself; the tick loop feeds it real elapsed
 * seconds, which keeps it deterministic and easy to test.
 */
export type ClockSpeed = 1 | 2 | 4;

export interface ClockState {
  T: number;
  speed: ClockSpeed;
  playing: boolean;
}

/** Seconds of ground time before a ball that jumpTo lands on. */
export const JUMP_LEAD = 6;

export function createClock(initial: Partial<ClockState> = {}): ClockState {
  return { T: 0, speed: 1, playing: false, ...initial };
}

/** Advance by `realDtSec` seconds of real time. Returns a new state. */
export function advance(state: ClockState, realDtSec: number, maxT = Infinity): ClockState {
  if (!state.playing || realDtSec <= 0) return state;
  return { ...state, T: Math.min(maxT, state.T + realDtSec * state.speed) };
}

/** Put T a few seconds before the given ball's ground time. */
export function jumpTo(state: ClockState, ballT: number, lead = JUMP_LEAD): ClockState {
  return { ...state, T: Math.max(0, ballT - lead) };
}

"use client";
/** React hooks over the runtime and stores. */
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useShallow } from "zustand/react/shallow";
import { balls, match } from "@/lib/data";
import { deriveSituation, type Situation } from "@/lib/match/derive";
import {
  mainViewer,
  type ViewerState,
  type ViewerStore,
  type ViewerEvent,
} from "@/lib/store/viewer";
import { startScheduler, viewerBus, ensureMainViewer } from "./runtime";
import type { GilliMood } from "@/components/mascot/Gilli";
import { useFx } from "@/lib/store/fx";
import { useMatch } from "@/lib/store/match";

/** Mount once per page: runs the shared tick loop while mounted. */
export function useRuntime() {
  useEffect(() => startScheduler(), []);
}

/** True after hydration (persisted settings are only known on the client). */
export function useMounted() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

export function useViewer<T>(selector: (s: ViewerState) => T, store: ViewerStore = mainViewer): T {
  return store(useShallow(selector));
}

/** Score, batters, required rate… at this viewer's playhead. */
export function useSituation(store: ViewerStore = mainViewer): Situation {
  const idx = store((s) => s.visibleIdx);
  return useMemo(() => deriveSituation(match, balls.slice(0, idx + 1)), [idx]);
}

export function useViewerEvents(fn: (e: ViewerEvent) => void, viewerId = "main") {
  useEffect(() => {
    if (viewerId === "main") ensureMainViewer();
    const bus = viewerBus(viewerId);
    return bus?.on(fn);
  }, [fn, viewerId]);
}

/** Gilli's mood from recent effects and the match state. */
export function useGilliMood(store: ViewerStore = mainViewer): GilliMood {
  const fxMood = useFx((s) => s.mood);
  const until = useFx((s) => s.moodUntil);
  const vault = store((s) => s.vault.length);
  const inAd = store((s) => s.activeAd !== null);
  const sit = useSituation(store);
  const P = store((s) => s.P);
  const [now, setNow] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  if (now && now < until) return fxMood;
  if (sit.won) return "party";
  if (inAd) return "nervous";
  const inTimeout = match.stoppages.some(
    (s) => s.kind === "strategic_timeout" && P >= s.t && P < s.t + (s.durationSec ?? 0),
  );
  if (inTimeout) return "sleepy";
  if (sit.isLastOver) return "nervous";
  if (vault > 0) return "guarding";
  return "idle";
}

export function useClock() {
  return useMatch(useShallow((s) => ({ T: s.T, playing: s.playing, speed: s.speed })));
}

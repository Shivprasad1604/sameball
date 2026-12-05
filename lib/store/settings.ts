/**
 * The viewer's own settings (persisted in localStorage; no personal data).
 */
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { PlatformProfile } from "@/lib/data/schemas";

export type ViewerMode = "screen" | "stadium" | "ears";
export type Team = "IND" | "AUS" | "neutral";
export type Language = "en" | "hi" | "mr" | "ta" | "te" | "bn";
export type DetailLevel = "short" | "full";

export const PLATFORM_ESTIMATE: Record<Exclude<PlatformProfile, "stadium" | "ears">, number> & {
  unsure: number;
} = { tv: 5, cable: 8, streaming: 40, unsure: 30 };

export const MIN_DELAY = 0;
export const MAX_DELAY = 120;
export const clampDelay = (d: number) => Math.round(Math.min(MAX_DELAY, Math.max(MIN_DELAY, d)));

export interface Settings {
  onboarded: boolean;
  mode: ViewerMode;
  visualPulse: boolean;
  team: Team;
  language: Language;
  platform: PlatformProfile;
  /** Measured (or estimated) delay in seconds. */
  baseDelay: number;
  synced: boolean;
  /** Ears On: also listening to TV/radio (then the delay is measured). */
  earsWithTv: boolean;
  peek: boolean;
  alertsOn: boolean;
  hapticsOn: boolean;
  speechRate: number;
  speechVoice: string | null;
  detail: DetailLevel;
  screenReaderOnly: boolean;
  dataSaver: boolean;
  reducedMotion: boolean;
  /** The fan said chat feels early/late: pulse the re-sync pill. */
  resyncNudge: boolean;
  set: (patch: Partial<Omit<Settings, "set" | "reset">>) => void;
  reset: () => void;
}

const defaults: Omit<Settings, "set" | "reset"> = {
  onboarded: false,
  mode: "screen",
  visualPulse: false,
  team: "IND",
  language: "en",
  platform: "streaming",
  baseDelay: PLATFORM_ESTIMATE.streaming,
  synced: false,
  earsWithTv: false,
  peek: false,
  alertsOn: true,
  hapticsOn: true,
  speechRate: 1,
  speechVoice: null,
  detail: "full",
  screenReaderOnly: false,
  dataSaver: false,
  reducedMotion: false,
  resyncNudge: false,
};

export const useSettings = create<Settings>()(
  persist(
    (set) => ({
      ...defaults,
      set: (patch) => set(patch),
      reset: () => set(defaults),
    }),
    { name: "sameball-settings", version: 1 },
  ),
);

/** Effective delay for a mode: stadium fans and app-only listeners are live. */
export function delayForMode(s: Pick<Settings, "mode" | "baseDelay" | "earsWithTv">): number {
  if (s.mode === "stadium") return 0;
  if (s.mode === "ears" && !s.earsWithTv) return 0;
  return s.baseDelay;
}

/**
 * Per-viewer timeline state. The room page has one viewer ("main"); the
 * /demo page runs a second, naive one ("naive") to show the problem.
 */
import { create, type StoreApi, type UseBoundStore } from "zustand";
import type { ViewerAd } from "@/lib/sim/stream";

export interface ViewerEvent {
  seq: number;
  kind: "ball" | "ad-start" | "ad-end" | "resync" | "catch-up";
  ballId?: string;
  /** Silent events come from catch-up passes: no animation flood. */
  silent?: boolean;
  /** For ad-start / ad-end: what kind of ad, and (on end) the balls it hid. */
  ad?: {
    kind: "replace" | "pause";
    durationSec: number | null;
    missed: string[];
    /** The fan forgot "I'm back": we ended it after 90s. */
    autoEnded?: boolean;
  };
}

export interface ReleasedEntry {
  id: string;
  /** It was held at least once, so it gets the "unlocked" shimmer + ball chip. */
  unlocked: boolean;
  /** Visible to this viewer early because peek mode was on. */
  peeked: boolean;
  /** Seconds this message was seen before the viewer's own screen showed its ball (naive viewer). */
  earlyBy?: number;
  /** Part of a big batch: collapsed into "+N more reactions to <ball>" (key = batch:ball). */
  group?: string;
  /** Ball the message is about, for the chip and the group label. */
  ballId?: string | null;
}

export interface ViewerState {
  id: string;
  /** naive = plain watch-along chat with no sync (the "problem" phone). */
  naive: boolean;
  baseDelay: number;
  ads: ViewerAd[];
  P: number;
  delay: number;
  activeAd: ViewerAd | null;
  /** Index into `balls` of the latest ball visible to this viewer (−1: none). */
  visibleIdx: number;
  released: ReleasedEntry[];
  /** Ids currently held (vault). Never rendered as content: only counted. */
  vault: string[];
  /** Missed balls from replace ads that ended (for recap + stats). */
  missedBallIds: string[];
  lastEvent: ViewerEvent | null;
  stats: { held: number; spoiled: number; missed: number; recapped: number };
}

export type ViewerStore = UseBoundStore<StoreApi<ViewerState>>;

export function createViewerStore(id: string, naive = false, baseDelay = 40): ViewerStore {
  return create<ViewerState>(() => ({
    id,
    naive,
    baseDelay,
    ads: [],
    P: -baseDelay,
    delay: baseDelay,
    activeAd: null,
    visibleIdx: -1,
    released: [],
    vault: [],
    missedBallIds: [],
    lastEvent: null,
    stats: { held: 0, spoiled: 0, missed: 0, recapped: 0 },
  }));
}

/** The viewer the room/stadium/ears pages render. */
export const mainViewer = createViewerStore("main");

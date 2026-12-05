/** Shared types for the per-fan timeline. */

export type Emotion = "joy" | "despair" | "anger" | "tension" | "humour" | "neutral";

/** What AI (or the fallback classifier) says about one chat message. */
export interface Annotation {
  anchorBallId: string | null;
  isSpoiler: boolean;
  confidence: number;
  emotion: Emotion;
  team: "IND" | "AUS" | "none";
  intensity: number;
  claim: string | null;
  toxic: boolean;
  source: "ai" | "fallback";
}

export interface ChatMessage {
  id: string;
  authorId: string;
  text: string;
  /** Ground time when it was written (from the match clock, never the device clock). */
  writtenAt: number;
  /** Author's delay when they wrote it. */
  authorDelay: number;
  /** Written by the viewer themself. */
  isOwn?: boolean;
  /** null until anchoring finishes: such messages are held (when unsure, hold). */
  annotation: Annotation | null;
}

/** When a message may be shown to a viewer. */
export type Gate =
  | { kind: "immediate" }
  | {
      kind: "ball";
      ballId: string;
      ballT: number;
      reason: "anchored" | "author-latest" | "next-ball" | "hot-window";
    }
  | { kind: "hold" };

/** Everything the engine needs to know about one viewer at this tick. */
export interface ViewerView {
  P: number;
  /** Content time a replace ad started, if the viewer is in one right now. */
  replaceAdStart: number | null;
  peek: boolean;
}

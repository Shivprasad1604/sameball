import type { Annotation, ChatMessage } from "@/lib/timeline/types";

export const ann = (over: Partial<Annotation> = {}): Annotation => ({
  anchorBallId: null,
  isSpoiler: false,
  confidence: 0.9,
  emotion: "neutral",
  team: "none",
  intensity: 0.5,
  claim: null,
  toxic: false,
  source: "fallback",
  ...over,
});

export const msg = (over: Partial<ChatMessage> = {}): ChatMessage => ({
  id: "m1",
  authorId: "a",
  text: "hello",
  writtenAt: 100,
  authorDelay: 0,
  annotation: ann(),
  ...over,
});

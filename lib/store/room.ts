/**
 * The shared chat room: every message that exists so far (bots and the viewer),
 * with its annotation once anchoring has finished. Viewers decide separately
 * what they may see (lib/store/viewer.ts).
 */
import { create } from "zustand";
import type { Annotation, ChatMessage } from "@/lib/timeline/types";

export interface RoomMessage extends ChatMessage {
  /** Fan who wrote it is at the ground. */
  atGround?: boolean;
  /** Offline outbox state for the viewer's own messages (Stadium). */
  pending?: boolean;
}

interface RoomStore {
  messages: RoomMessage[];
  /** Index of the next scripted message to emit. */
  cursor: number;
  /** Ids seen, for idempotency (double sends, replays). */
  ids: Set<string>;
  add: (msgs: RoomMessage[]) => void;
  annotate: (results: Record<string, Annotation>) => void;
  setPending: (id: string, pending: boolean) => void;
  setCursor: (c: number) => void;
  replaceAll: (msgs: RoomMessage[], cursor: number) => void;
}

export const useRoom = create<RoomStore>((set, get) => ({
  messages: [],
  cursor: 0,
  ids: new Set(),
  add: (msgs) => {
    const ids = get().ids;
    const fresh = msgs.filter((m) => !ids.has(m.id));
    if (!fresh.length) return;
    fresh.forEach((m) => ids.add(m.id));
    set((s) => ({ messages: [...s.messages, ...fresh] }));
  },
  annotate: (results) =>
    set((s) => ({
      messages: s.messages.map((m) =>
        results[m.id] && !m.annotation ? { ...m, annotation: results[m.id] } : m,
      ),
    })),
  setPending: (id, pending) =>
    set((s) => ({ messages: s.messages.map((m) => (m.id === id ? { ...m, pending } : m)) })),
  setCursor: (cursor) => set({ cursor }),
  replaceAll: (msgs, cursor) =>
    set({ messages: msgs, cursor, ids: new Set(msgs.map((m) => m.id)) }),
}));

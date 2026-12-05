"use client";
/** Debug Drawer state: AI call log and event log (ring buffers). */
import { create } from "zustand";
import type { AiCallMeta } from "@/lib/ai/llm";
import type { DebugEvent } from "@/lib/runtime/runtime";

const MAX_CALLS = 100;
const MAX_EVENTS = 200;

interface DebugStore {
  open: boolean;
  calls: AiCallMeta[];
  events: DebugEvent[];
  setOpen: (open: boolean) => void;
  addCalls: (c: AiCallMeta[]) => void;
  addEvent: (e: DebugEvent) => void;
  clear: () => void;
}

export const useDebug = create<DebugStore>((set) => ({
  open: false,
  calls: [],
  events: [],
  setOpen: (open) => set({ open }),
  addCalls: (c) => set((s) => ({ calls: [...c.reverse(), ...s.calls].slice(0, MAX_CALLS) })),
  addEvent: (e) => set((s) => ({ events: [e, ...s.events].slice(0, MAX_EVENTS) })),
  clear: () => set({ calls: [], events: [] }),
}));

"use client";
/** Client view of the server's AI mode (from /api/health). */
import { create } from "zustand";

interface AiStore {
  mode: "live" | "fallback" | "unknown";
  fastModel: string | null;
  smartModel: string | null;
  load: () => Promise<void>;
}

let loading: Promise<void> | null = null;

export const useAi = create<AiStore>((set) => ({
  mode: "unknown",
  fastModel: null,
  smartModel: null,
  load: () => {
    loading ??= fetch("/api/health")
      .then((r) => r.json())
      .then((h) => set({ mode: h.mode, fastModel: h.fastModel, smartModel: h.smartModel }))
      .catch(() => set({ mode: "fallback" }));
    return loading;
  },
}));

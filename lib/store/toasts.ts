import { create } from "zustand";

export interface Toast {
  id: number;
  text: string;
  tone: "lime" | "pink" | "yellow" | "blue" | "plain";
  /** Wickets are announced assertively to screen readers. */
  urgent?: boolean;
}

interface ToastStore {
  toasts: Toast[];
  push: (t: Omit<Toast, "id">, ms?: number) => void;
  dismiss: (id: number) => void;
}

let next = 1;

export const useToasts = create<ToastStore>((set, get) => ({
  toasts: [],
  push: (t, ms = 3500) => {
    const id = next++;
    set({ toasts: [...get().toasts.slice(-2), { ...t, id }] });
    setTimeout(() => get().dismiss(id), ms);
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));

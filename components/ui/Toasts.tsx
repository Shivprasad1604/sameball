"use client";
import { AnimatePresence, motion } from "motion/react";
import { useToasts } from "@/lib/store/toasts";

const tone = {
  lime: "bg-lime text-ink",
  pink: "bg-pink text-ink",
  yellow: "bg-yellow text-ink",
  blue: "bg-blue text-white",
  plain: "bg-surface-2 text-text",
};

export function Toasts() {
  const toasts = useToasts((s) => s.toasts);
  const dismiss = useToasts((s) => s.dismiss);
  const urgent = toasts.filter((t) => t.urgent);
  const polite = toasts.filter((t) => !t.urgent);
  return (
    <>
      <div className="sr-only" aria-live="assertive">
        {urgent.map((t) => t.text).join(". ")}
      </div>
      <div className="sr-only" aria-live="polite">
        {polite.map((t) => t.text).join(". ")}
      </div>
      <div className="pointer-events-none fixed inset-x-0 top-16 z-40 flex flex-col items-center gap-2 px-4">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.button
              key={t.id}
              layout
              initial={{ y: -20, opacity: 0, rotate: -2 }}
              animate={{ y: 0, opacity: 1, rotate: 0 }}
              exit={{ y: -20, opacity: 0 }}
              onClick={() => dismiss(t.id)}
              aria-hidden="true"
              tabIndex={-1}
              className={`pointer-events-auto rounded-xl border-2 border-black px-4 py-2 font-bold shadow-[3px_3px_0_#000] ${tone[t.tone]}`}
            >
              {t.text}
            </motion.button>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}

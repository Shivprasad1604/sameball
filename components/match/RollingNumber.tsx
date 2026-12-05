"use client";
/** Digits that roll like a slot machine when they change (fade only with reduced motion). */
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

export function RollingNumber({
  value,
  className = "",
}: {
  value: string | number;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const chars = String(value).split("");
  return (
    <span className={`inline-flex tabular ${className}`} aria-label={String(value)}>
      {chars.map((c, i) => (
        <span key={i} className="relative inline-block overflow-hidden" aria-hidden="true">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={c}
              className="inline-block"
              initial={reduced ? { opacity: 0 } : { y: "100%", opacity: 0 }}
              animate={reduced ? { opacity: 1 } : { y: 0, opacity: 1 }}
              exit={reduced ? { opacity: 0 } : { y: "-100%", opacity: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 22 }}
            >
              {c}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  );
}

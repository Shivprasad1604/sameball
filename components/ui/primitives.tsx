"use client";
/** Small sticker-style UI primitives. */
import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

type Tone = "lime" | "pink" | "blue" | "yellow" | "plain";

const toneClass: Record<Tone, string> = {
  lime: "bg-lime text-ink",
  pink: "bg-pink text-ink",
  blue: "bg-blue text-white",
  yellow: "bg-yellow text-ink",
  plain: "bg-surface-2 text-text",
};

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; size?: "sm" | "md" | "lg" }
>(function Button({ tone = "plain", size = "md", className = "", ...props }, ref) {
  const sizes = { sm: "min-h-9 px-3 text-sm", md: "min-h-11 px-4", lg: "min-h-14 px-6 text-lg" };
  return (
    <button
      ref={ref}
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-xl border-2 border-black font-semibold shadow-[3px_3px_0_#000] transition-transform active:translate-x-[2px] active:translate-y-[2px] active:shadow-[1px_1px_0_#000] disabled:opacity-50 ${toneClass[tone]} ${sizes[size]} ${className}`}
    />
  );
});

export function Pill({
  children,
  tone = "plain",
  className = "",
  ...rest
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const interactive = !!rest.onClick;
  const Cmp = interactive ? "button" : "span";
  return (
    <Cmp
      {...(interactive ? rest : {})}
      className={`inline-flex min-h-8 items-center gap-1 rounded-full border-2 border-black px-3 text-xs font-bold whitespace-nowrap ${toneClass[tone]} ${className}`}
    >
      {children}
    </Cmp>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <label htmlFor={id} className="min-w-0 flex-1">
        <span className="block font-semibold">{label}</span>
        {description && <span className="block text-sm text-muted">{description}</span>}
      </label>
      <button
        id={id}
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-8 w-14 shrink-0 rounded-full border-2 border-black transition-colors ${checked ? "bg-lime" : "bg-surface-2"}`}
      >
        <span
          className={`absolute top-0.5 h-6 w-6 rounded-full border-2 border-black bg-white transition-all ${checked ? "left-7" : "left-0.5"}`}
        />
        <span className="sr-only">{checked ? "On" : "Off"}</span>
      </button>
    </div>
  );
}

export function Card({
  children,
  className = "",
  tilt = 0,
  as: As = "div",
}: {
  children: ReactNode;
  className?: string;
  tilt?: number;
  as?: "div" | "section" | "article" | "li";
}) {
  return (
    <As
      className={`sticker ${className}`}
      style={tilt ? { transform: `rotate(${tilt}deg)` } : undefined}
    >
      {children}
    </As>
  );
}

/** Bottom sheet with focus trap-lite, Escape to close, and a labelled dialog. */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            ref={ref}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="sticker max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-b-none p-5 sm:rounded-b-[18px]"
            initial={reduced ? { opacity: 0 } : { y: 60, opacity: 0 }}
            animate={reduced ? { opacity: 1 } : { y: 0, opacity: 1 }}
            exit={reduced ? { opacity: 0 } : { y: 60, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <h2 id={titleId} className="font-display text-2xl font-extrabold">
                {title}
              </h2>
              <button
                onClick={onClose}
                aria-label="Close"
                className="grid h-10 w-10 place-items-center rounded-full border-2 border-black bg-surface-2 text-lg"
              >
                ✕
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** "Simulated match · demo data" label required on every match screen. */
export function DemoLabel({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border border-white/20 bg-black/40 px-2 py-0.5 text-[11px] font-medium text-muted ${className}`}
    >
      Simulated match · demo data
    </span>
  );
}

"use client";
/**
 * Strip of the balls this fan has seen (never ahead of their screen), plus
 * empty slots for the rest of the current over. Tap a ball for details.
 */
import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { balls } from "@/lib/data";
import { ballGlyph } from "@/lib/match/derive";
import { useViewer } from "@/lib/runtime/hooks";
import { mainViewer, type ViewerStore } from "@/lib/store/viewer";
import type { Delivery } from "@/lib/data/schemas";

function chipTone(d: Delivery) {
  if (d.wicket) return "bg-pink text-ink";
  if (d.runs === 6) return "bg-yellow text-ink";
  if (d.runs === 4) return "bg-lime text-ink";
  if (!d.legal) return "bg-blue/70 text-white";
  if (d.runs === 0) return "bg-surface-2 text-muted";
  return "bg-blue text-white";
}

export function BallChip({
  d,
  current,
  onSelect,
}: {
  d: Delivery;
  current?: boolean;
  onSelect?: (d: Delivery) => void;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.button
      layout={!reduced}
      initial={reduced ? false : { scale: 0.4, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      onClick={() => onSelect?.(d)}
      aria-label={`Ball ${d.id}: ${d.commentary}`}
      className={`relative grid h-10 min-w-10 shrink-0 place-items-center rounded-full border-2 border-black px-1 font-mono text-sm font-bold ${chipTone(d)} ${current ? "ring-2 ring-lime ring-offset-2 ring-offset-ink" : ""}`}
    >
      {ballGlyph(d)}
      {current && !reduced && (
        <span
          className="absolute inset-0 animate-ping rounded-full border-2 border-lime opacity-40"
          aria-hidden="true"
        />
      )}
      {d.tags.includes("dropped_catch") && (
        <motion.span
          initial={reduced ? false : { scale: 3, rotate: -30, opacity: 0 }}
          animate={{ scale: 1, rotate: -12, opacity: 1 }}
          className="absolute -top-3 -right-2 text-lg"
          aria-hidden="true"
        >
          🤡
        </motion.span>
      )}
    </motion.button>
  );
}

export function BallTimeline({
  store = mainViewer,
  onSelect,
}: {
  store?: ViewerStore;
  onSelect?: (d: Delivery) => void;
}) {
  const idx = useViewer((s) => s.visibleIdx, store);
  const seen = balls.slice(0, idx + 1);
  const ref = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<Delivery | null>(null);
  useEffect(() => {
    ref.current?.scrollTo({ left: ref.current.scrollWidth, behavior: "smooth" });
  }, [idx]);

  // Empty slots for the rest of the current over (legal balls only; not a spoiler).
  const last = seen[seen.length - 1];
  const legalInOver = last ? seen.filter((b) => b.over === last.over && b.legal).length : 0;
  const slots = last && legalInOver < 6 ? 6 - legalInOver : last ? 0 : 6;

  const pick = (d: Delivery) => {
    setSelected((s) => (s?.id === d.id ? null : d));
    onSelect?.(d);
  };

  return (
    <section aria-label="Balls you have seen" className="sticker p-2">
      <div ref={ref} className="flex items-center gap-2 overflow-x-auto px-1 pt-3 pb-1">
        {seen.length === 0 && <span className="px-2 text-sm text-muted">Over 15 starts soon…</span>}
        {seen.map((d, i) => (
          <div key={d.id} className="flex items-center gap-2">
            {i > 0 && d.over !== seen[i - 1].over && (
              <span className="h-8 w-px bg-white/20" aria-hidden="true" />
            )}
            <BallChip d={d} current={i === seen.length - 1} onSelect={pick} />
          </div>
        ))}
        {Array.from({ length: slots }).map((_, i) => (
          <span
            key={`slot-${i}`}
            className="h-10 w-10 shrink-0 rounded-full border-2 border-dashed border-white/20"
            aria-hidden="true"
          />
        ))}
      </div>
      {selected && (
        <p className="mt-2 rounded-lg bg-surface-2 p-2 text-sm" role="status">
          <span className="font-mono font-bold text-lime">{selected.id}</span> {selected.commentary}
        </p>
      )}
    </section>
  );
}

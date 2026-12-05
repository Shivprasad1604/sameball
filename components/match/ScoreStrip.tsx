"use client";
/** Score at the viewer's playhead. Never ahead of their own screen. */
import { useSituation } from "@/lib/runtime/hooks";
import { shortName } from "@/lib/match/derive";
import { RollingNumber } from "./RollingNumber";
import { useFx } from "@/lib/store/fx";
import type { ViewerStore } from "@/lib/store/viewer";
import { mainViewer } from "@/lib/store/viewer";

export function ScoreStrip({
  store = mainViewer,
  compact = false,
}: {
  store?: ViewerStore;
  compact?: boolean;
}) {
  const s = useSituation(store);
  const wicketSeq = useFx((f) => f.seq.wicket);
  return (
    <section
      aria-label="Score at your screen's moment"
      className={`sticker relative overflow-hidden p-3 ${s.isLastOver ? "heartbeat" : ""}`}
    >
      {s.isLastOver && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 shadow-[inset_0_0_60px_rgba(255,60,60,0.35)]"
        />
      )}
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold tracking-wide text-orange uppercase">
            India · chasing {s.target}
          </p>
          <p
            key={wicketSeq}
            className={`font-display leading-none font-extrabold ${compact ? "text-4xl" : "text-5xl sm:text-6xl"} ${wicketSeq ? "shake" : ""}`}
          >
            <RollingNumber value={s.runs} />
            <span className="text-muted">/</span>
            <RollingNumber value={s.wickets} />
          </p>
        </div>
        <div className="text-right">
          <p className="font-mono text-lg tabular">
            <span className="sr-only">Overs </span>
            {s.oversText} <span className="text-sm text-muted">/ 20 ov</span>
          </p>
          {s.won ? (
            <p className="font-display text-xl font-extrabold text-lime">INDIA WIN 🏆</p>
          ) : (
            <p className="font-semibold">
              Need <span className="text-yellow">{s.need}</span> off{" "}
              <span className="text-yellow">{s.ballsLeft}</span>
            </p>
          )}
          {s.requiredRate !== null && !s.won && (
            <p className="text-xs text-muted">RRR {s.requiredRate.toFixed(2)}</p>
          )}
        </div>
      </div>
      {!compact && (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 border-t border-white/10 pt-2 text-sm">
          {s.batters.map((b) => (
            <span key={b.name}>
              🏏 {shortName(b.name)}{" "}
              <span className="font-mono tabular">
                {b.runs}* ({b.balls})
              </span>
            </span>
          ))}
          {s.batters.length < 2 && !s.won && (
            <span className="text-muted">New batter walking in…</span>
          )}
          {s.bowler && <span className="text-muted">⚾ {shortName(s.bowler)}</span>}
        </div>
      )}
    </section>
  );
}

"use client";
/**
 * The "Simulated broadcast": what this fan's own screen is showing right now,
 * i.e. the match at their playhead P. Shows ads (with countdown) on their stream.
 */
import { useMemo } from "react";
import { Gilli } from "@/components/mascot/Gilli";
import { balls, match } from "@/lib/data";
import { useViewer } from "@/lib/runtime/hooks";
import { mainViewer, type ViewerStore } from "@/lib/store/viewer";
import { useMatch } from "@/lib/store/match";
import { useShallow } from "zustand/react/shallow";
import type { ClockSpeed } from "@/lib/sim/clock";

function useBroadcastLine(store: ViewerStore) {
  const { P, visibleIdx } = useViewer(
    (s) => ({ P: Math.floor(s.P), visibleIdx: s.visibleIdx }),
    store,
  );
  return useMemo(() => {
    const last = visibleIdx >= 0 ? balls[visibleIdx] : null;
    const next = balls[visibleIdx + 1];
    const stoppage = match.stoppages.find((s) => P >= s.t && P < s.t + (s.durationSec ?? 600));
    if (last && P - last.t < 9)
      return { big: last.commentary, small: `${last.id} · just now`, kind: "ball" as const };
    if (stoppage) return { big: stoppage.text, small: "Play has stopped", kind: "stop" as const };
    if (P >= match.result.t)
      return { big: match.result.text, small: "Full time", kind: "ball" as const };
    if (next && next.t - P <= 6 && next.t - P >= 0)
      return {
        big: `${next.bowler.split(" ").slice(-1)[0]} runs in…`,
        small: "Next delivery",
        kind: "runup" as const,
      };
    const field = [...match.fieldChanges].reverse().find((f) => P >= f.t && P - f.t < 20);
    if (field) return { big: field.text, small: "Field change", kind: "field" as const };
    if (P < 0)
      return {
        big: "Players walking out after the break…",
        small: "Pre-play",
        kind: "idle" as const,
      };
    return {
      big: "Between deliveries",
      small: last ? `Last: ${last.id}` : "Over 15 about to start",
      kind: "idle" as const,
    };
  }, [P, visibleIdx]);
}

export function MatchControls() {
  const { playing, speed, setPlaying, setSpeed } = useMatch(
    useShallow((s) => ({
      playing: s.playing,
      speed: s.speed,
      setPlaying: s.setPlaying,
      setSpeed: s.setSpeed,
    })),
  );
  return (
    <div className="flex items-center gap-1.5" role="group" aria-label="Simulation controls">
      <button
        onClick={() => setPlaying(!playing)}
        className="min-h-9 rounded-lg border-2 border-black bg-lime px-3 text-sm font-bold text-ink"
        aria-label={playing ? "Pause match" : "Play match"}
      >
        {playing ? "⏸ Pause" : "▶ Play"}
      </button>
      {([1, 2, 4] as ClockSpeed[]).map((sp) => (
        <button
          key={sp}
          onClick={() => setSpeed(sp)}
          aria-pressed={speed === sp}
          className={`min-h-9 rounded-lg border-2 border-black px-2 font-mono text-sm ${speed === sp ? "bg-yellow text-ink" : "bg-surface-2"}`}
        >
          {sp}×
        </button>
      ))}
    </div>
  );
}

export function BroadcastPanel({
  store = mainViewer,
  controls = true,
}: {
  store?: ViewerStore;
  controls?: boolean;
}) {
  const line = useBroadcastLine(store);
  const { ad, P } = useViewer((s) => ({ ad: s.activeAd, P: s.P }), store);
  const remaining =
    ad?.durationSec != null ? Math.max(0, Math.ceil(ad.startT + ad.durationSec - P)) : null;
  const pauseRemaining = ad?.kind === "pause" && ad.durationSec != null ? null : remaining; // pause ads freeze P; shown via delay
  return (
    <section aria-label="Simulated broadcast" className="sticker relative overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b-2 border-black bg-black/40 px-3 py-1.5">
        <span className="text-[11px] font-bold tracking-wider text-muted uppercase">
          📡 Simulated broadcast · your screen
        </span>
        {controls && <MatchControls />}
      </div>
      {ad ? (
        <div className="flex items-center gap-3 bg-pink/15 p-4" role="status">
          <Gilli mood="nervous" size={56} />
          <div>
            <p className="inline-block -rotate-2 rounded-lg border-2 border-black bg-pink px-3 py-1 font-display text-2xl font-extrabold text-ink shadow-[3px_3px_0_#000]">
              AD BREAK 😤
            </p>
            <p className="mt-2 text-sm text-muted">
              {ad.kind === "pause"
                ? "Your stream paused for an ad. It will pick up where it left off."
                : pauseRemaining !== null
                  ? `Back in ~${pauseRemaining}s. Gilli is tapping his foot.`
                  : "Tap “I'm back” when your match returns."}
            </p>
          </div>
        </div>
      ) : (
        <div className="min-h-24 p-4" aria-live="off">
          <p className="text-xs font-bold text-blue">{line.small}</p>
          <p
            className={`mt-1 font-semibold ${line.kind === "ball" ? "text-lg" : "text-base text-muted"}`}
          >
            {line.big}
          </p>
        </div>
      )}
    </section>
  );
}

"use client";
/**
 * Delay measurement by tapping. The fan taps the moment their own screen shows
 * the bowler's release (or, for listeners, the moment they *hear* it called).
 *
 * In this prototype there is no real TV, so a small simulated "your stream"
 * panel stands in for it, playing at a hidden true delay near the platform
 * estimate. The maths is the real-world maths: delay = tapTime − groundRelease.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/primitives";
import { Gilli } from "@/components/mascot/Gilli";
import { clampDelay, MAX_DELAY } from "@/lib/store/settings";

type Phase = "ready" | "runup" | "released" | "result" | "error";

export function SyncTap({
  estimate,
  hear = false,
  onDone,
  onSkip,
}: {
  estimate: number;
  hear?: boolean;
  onDone: (delay: number) => void;
  onSkip?: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("ready");
  const [measured, setMeasured] = useState(estimate);
  const [error, setError] = useState("");
  const trueDelay = useRef(estimate);
  const releaseAt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const start = useCallback(() => {
    // Hidden "true" delay of the simulated stream: the estimate ± 8s.
    trueDelay.current = clampDelay(estimate + Math.round((Math.random() - 0.5) * 16));
    setPhase("runup");
    setError("");
    const wait = 2200 + Math.random() * 2200;
    timer.current = setTimeout(() => {
      releaseAt.current = performance.now();
      setPhase("released");
    }, wait);
  }, [estimate]);

  const tap = useCallback(() => {
    if (phase === "runup") {
      if (timer.current) clearTimeout(timer.current);
      setError("Too early! Wait for the release, then tap.");
      setPhase("error");
      return;
    }
    if (phase !== "released") return;
    const reaction = (performance.now() - releaseAt.current) / 1000;
    const raw = trueDelay.current + reaction;
    if (reaction > 3 || raw < 0 || raw > MAX_DELAY) {
      setError("That tap was way off. Let's try once more.");
      setPhase("error");
      return;
    }
    setMeasured(clampDelay(raw));
    setPhase("result");
  }, [phase]);

  return (
    <div className="flex flex-col gap-4">
      <div
        className="sticker relative grid h-40 place-items-center overflow-hidden bg-[#0f1a12]"
        aria-label={hear ? "Simulated radio commentary" : "Simulated view of your stream"}
      >
        <span className="absolute top-2 left-2 rounded bg-black/60 px-2 text-[11px] text-muted">
          {hear ? "Simulated: your TV/radio audio" : "Simulated: your TV / stream"}
        </span>
        {phase === "runup" && (
          <p className="font-display text-2xl font-extrabold" aria-live="polite">
            {hear ? "🔊 “Starc runs in…”" : "🏃 Bowler running in…"}
          </p>
        )}
        {phase === "released" && (
          <p className="font-display text-4xl font-extrabold text-lime" aria-live="assertive">
            {hear ? "🔊 “…and BOWLS!”" : "💥 RELEASE!"}
          </p>
        )}
        {(phase === "ready" || phase === "error") && (
          <p className="px-6 text-center text-muted">
            {hear
              ? "Press the big button the moment you hear the delivery called."
              : "Press the big button the moment you see the bowler release the ball."}
          </p>
        )}
        {phase === "result" && (
          <div className="flex items-center gap-3 px-4">
            <Gilli mood="guarding" size={56} />
            <p className="font-semibold">
              You&apos;re <span className="font-display text-3xl text-lime">{measured}s</span>{" "}
              behind the ground. I&apos;ll guard anything that would spoil it.
            </p>
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="font-semibold text-yellow">
          {error}
        </p>
      )}

      {phase === "ready" || phase === "error" ? (
        <Button tone="lime" size="lg" onClick={start}>
          {phase === "error" ? "Try again" : "Start sync"}
        </Button>
      ) : phase === "result" ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-center gap-3">
            <Button
              aria-label="5 seconds less"
              onClick={() => setMeasured((m) => clampDelay(m - 5))}
            >
              −5s
            </Button>
            <span className="font-mono text-xl tabular" aria-live="polite">
              {measured}s
            </span>
            <Button
              aria-label="5 seconds more"
              onClick={() => setMeasured((m) => clampDelay(m + 5))}
            >
              +5s
            </Button>
          </div>
          <Button tone="lime" size="lg" onClick={() => onDone(measured)}>
            Lock it in
          </Button>
          <Button onClick={start}>Measure again</Button>
        </div>
      ) : (
        <Button tone="pink" size="lg" onClick={tap} className="h-20 text-2xl">
          {hear ? "I HEARD IT" : "TAP!"}
        </Button>
      )}
      {onSkip && phase !== "result" && (
        <button onClick={onSkip} className="text-sm text-muted underline underline-offset-4">
          Sync later (use the {estimate}s estimate)
        </button>
      )}
    </div>
  );
}

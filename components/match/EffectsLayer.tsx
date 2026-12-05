"use client";
/**
 * Live movement driven by events at THIS viewer's playhead: wicket shake + Gilli
 * shocked, six fly-out + confetti, four streak, drop clown, win confetti + end card.
 * Score alerts (in-app toasts) fire here too, never before the viewer's screen.
 * Reduced motion: no flying/confetti, just the toast and Gilli's pose.
 */
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ballById } from "@/lib/data";
import { useFx } from "@/lib/store/fx";
import { useToasts } from "@/lib/store/toasts";
import { useSettings } from "@/lib/store/settings";
import { useViewerEvents } from "@/lib/runtime/hooks";
import type { ViewerEvent } from "@/lib/store/viewer";
import { shortName } from "@/lib/match/derive";
import { Gilli } from "@/components/mascot/Gilli";
import { Button } from "@/components/ui/primitives";

async function confetti(big: boolean) {
  const { default: c } = await import("canvas-confetti");
  c({
    particleCount: big ? 220 : 90,
    spread: big ? 120 : 70,
    origin: { y: 0.6 },
    colors: ["#C6FF3D", "#FF3DA5", "#3D7BFF", "#FFD43D", "#FF8A3D"],
    disableForReducedMotion: true,
  });
}

/** `showEndCard={false}` where the page has its own end summary (the demo). */
export function EffectsLayer({ showEndCard = true }: { showEndCard?: boolean } = {}) {
  const reduced = useReducedMotion();
  const fire = useFx((s) => s.fire);
  const push = useToasts((s) => s.push);
  const [flash, setFlash] = useState<null | { kind: "six" | "four"; key: number }>(null);
  const [endCard, setEndCard] = useState(false);

  const onEvent = useCallback(
    (e: ViewerEvent) => {
      if (e.kind !== "ball" || !e.ballId) return;
      const b = ballById.get(e.ballId);
      if (!b) return;
      const { alertsOn, reducedMotion } = useSettings.getState();
      const calm = reduced || reducedMotion;
      if (b.tags.includes("result")) {
        fire("win");
        if (!calm) void confetti(true);
        if (showEndCard) setEndCard(true);
        if (alertsOn)
          push({ text: "🏆 INDIA WIN! Off the last ball!", tone: "lime", urgent: true }, 6000);
        return;
      }
      if (b.wicket) {
        fire("wicket");
        if (alertsOn)
          push({
            text: `☝️ WICKET! ${shortName(b.wicket.batter)} ${b.wicket.kind === "runout" ? "run out" : b.wicket.kind}`,
            tone: "pink",
            urgent: true,
          });
      } else if (b.runs === 6) {
        fire("six");
        setFlash({ kind: "six", key: Date.now() });
        if (!calm) void confetti(false);
        if (alertsOn) push({ text: `🚀 SIX! ${shortName(b.striker)}`, tone: "yellow" });
      } else if (b.runs === 4) {
        fire("four");
        setFlash({ kind: "four", key: Date.now() });
        if (alertsOn) push({ text: `💥 FOUR! ${shortName(b.striker)}`, tone: "lime" });
      }
      if (b.tags.includes("dropped_catch")) {
        fire("drop");
        if (alertsOn) push({ text: "🤡 DROPPED! A life for the batter", tone: "yellow" });
      }
      if (b.tags.includes("milestone") && alertsOn)
        push({ text: `🙌 FIFTY for ${shortName(b.striker)}!`, tone: "lime" });
    },
    [showEndCard, fire, push, reduced],
  );
  useViewerEvents(onEvent);

  useEffect(() => {
    if (!flash) return;
    const id = setTimeout(() => setFlash(null), 1400);
    return () => clearTimeout(id);
  }, [flash]);

  return (
    <>
      <AnimatePresence>
        {flash?.kind === "six" && !reduced && (
          <motion.div
            key={flash.key}
            aria-hidden="true"
            className="pointer-events-none fixed bottom-1/3 left-0 z-40 text-5xl"
            initial={{ x: "-10vw", y: 0, rotate: 0 }}
            animate={{ x: "110vw", y: "-60vh", rotate: 720 }}
            transition={{ duration: 1.1, ease: "easeOut" }}
          >
            <Gilli mood="party" size={56} />
          </motion.div>
        )}
        {flash?.kind === "four" && (
          <motion.div
            key={flash.key}
            aria-hidden="true"
            className="pointer-events-none fixed inset-x-0 bottom-0 z-40 h-2 bg-lime"
            initial={{ scaleX: 0, originX: 0 }}
            animate={{ scaleX: 1, opacity: [1, 1, 0] }}
            transition={{ duration: reduced ? 0.01 : 0.9 }}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {endCard && (
          <motion.div
            className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-label="Match over"
          >
            <div className="sticker max-w-sm -rotate-1 p-6 text-center">
              <Gilli mood="party" size={96} className="mx-auto" />
              <p className="mt-3 font-display text-3xl font-extrabold">INDIA WIN! 🏆</p>
              <p className="mt-2 text-lg">We watched it together, at our own moments.</p>
              <Button tone="lime" className="mt-5" onClick={() => setEndCard(false)} autoFocus>
                Back to the chat
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

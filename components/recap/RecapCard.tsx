"use client";
/**
 * Ad Gap Recap card. Appears when the fan's ad ends:
 *  - replace ad: what they missed (AI catch-up when available, ball lines from
 *    the data either way), the score now, and up to 2 reactions from the room;
 *  - pause ad: "your stream is N s further behind; chat re-synced".
 * Auto-dismisses after 10 s (paused while focused, hovered or reading aloud),
 * swipe or tap to dismiss, "Read aloud" uses the browser's voice.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Gilli } from "@/components/mascot/Gilli";
import { Button } from "@/components/ui/primitives";
import { balls, ballById, fanById } from "@/lib/data";
import type { Delivery } from "@/lib/data/schemas";
import { buildRecap, type RecapLang } from "@/lib/recap/build";
import { fetchAiRecap } from "@/lib/recap/client";
import { useRecap } from "@/lib/store/recap";
import { useRoom } from "@/lib/store/room";
import { useSettings } from "@/lib/store/settings";
import { useToasts } from "@/lib/store/toasts";
import { useAi } from "@/lib/store/ai";
import { mainViewer, type ViewerEvent, type ViewerStore } from "@/lib/store/viewer";
import { useViewerEvents } from "@/lib/runtime/hooks";
import { resync } from "@/lib/runtime/runtime";

export const RECAP_DISMISS_MS = 10_000;

const order = (ids: string[]) => balls.filter((b) => ids.includes(b.id)).map((b) => b.id);

/** Wire the main viewer's ad events into the recap store. Mount once per room. */
export function useRecapController(store: ViewerStore = mainViewer) {
  const push = useToasts((t) => t.push);
  const onEvent = useCallback(
    (e: ViewerEvent) => {
      if (e.kind !== "ad-start" && e.kind !== "ad-end") return;
      const toast = useRecap.getState().apply(e, order);
      if (toast) push({ text: toast, tone: "lime" });
      const card = useRecap.getState().session.card;
      if (e.kind === "ad-end" && card?.type === "replace") {
        const s = store.getState();
        store.setState({
          stats: { ...s.stats, recapped: s.stats.recapped + card.missedBallIds.length },
        });
      }
    },
    [push, store],
  );
  useViewerEvents(onEvent, store.getState().id);
}

const speechLang = (l: string) =>
  ({ en: "en-IN", hi: "hi-IN", mr: "mr-IN", ta: "ta-IN", te: "te-IN", bn: "bn-IN" })[l] ?? "en-IN";

export function RecapCard({ store = mainViewer }: { store?: ViewerStore }) {
  const card = useRecap((s) => s.session.card);
  const seq = useRecap((s) => s.cardSeq);
  const ai = useRecap((s) => s.ai);
  const aiState = useRecap((s) => s.aiState);
  const dismiss = useRecap((s) => s.dismiss);
  const setAi = useRecap((s) => s.setAi);
  const language = useSettings((s) => s.language);
  const baseDelay = useSettings((s) => s.baseDelay);
  const speechRate = useSettings((s) => s.speechRate);
  const aiMode = useAi((s) => s.mode);
  const reduced = useReducedMotion();
  const lang: RecapLang = language === "hi" ? "hi" : "en";

  // Built once per card, at the fan's playhead when it opens (never anything later).
  const recap = useMemo(() => {
    if (!card) return null;
    const ids = card.type === "replace" ? card.missedBallIds : card.carriedBallIds;
    if (!ids.length) return null;
    const missed = ids.map((id) => ballById.get(id)).filter((b): b is Delivery => !!b);
    return buildRecap({
      missed,
      allBalls: balls,
      messages: useRoom.getState().messages,
      playhead: store.getState().P,
      lang,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one snapshot per card
  }, [seq, card, lang]);

  // One AI request per card.
  useEffect(() => {
    if (!recap) return;
    let alive = true;
    setAi(null, "loading");
    fetchAiRecap({
      missedBallIds: recap.missedBallIds,
      playhead: store.getState().P,
      language,
      reactions: recap.reactions.map((r) => r.text),
      live: aiMode === "live",
    }).then((r) => alive && setAi(r, "done"));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per card
  }, [seq, recap]);

  // Auto-dismiss, paused while the fan is interacting or listening.
  const [hold, setHold] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!card || hold || speaking) return;
    timer.current = setTimeout(dismiss, RECAP_DISMISS_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [card, seq, hold, speaking, dismiss]);

  const close = () => {
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    setSpeaking(false);
    dismiss();
  };

  const headline =
    card?.type === "pause" ? "Ad over, you're back 📺" : (ai?.headline ?? recap?.headline ?? "");

  const readAloud = () => {
    if (typeof speechSynthesis === "undefined") return;
    const parts = [headline];
    if (card?.type === "pause") parts.push(pauseText(card.extraDelaySec));
    if (recap) {
      parts.push(
        ...(ai?.lines ?? recap.lines.map((l) => l.text.replace(/^(\d+\.\d)(wd|nb)?:/, "$1:"))),
      );
      parts.push(`Score now ${recap.scoreNow.replace(/\s*\(.*\)/, "")}`);
    }
    const u = new SpeechSynthesisUtterance(parts.join(". "));
    u.lang = speechLang(language);
    u.rate = speechRate;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
    setSpeaking(true);
  };

  return (
    <AnimatePresence>
      {card && (
        <motion.section
          key={seq}
          role="region"
          aria-label="Ad gap recap"
          data-testid="recap-card"
          initial={reduced ? { opacity: 0 } : { y: 80, opacity: 0, rotate: -2 }}
          animate={reduced ? { opacity: 1 } : { y: 0, opacity: 1, rotate: 0 }}
          exit={reduced ? { opacity: 0 } : { x: 300, opacity: 0 }}
          drag={reduced ? false : "x"}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.6}
          onDragEnd={(_, info) => Math.abs(info.offset.x) > 100 && close()}
          onPointerEnter={() => setHold(true)}
          onPointerLeave={() => setHold(false)}
          onFocus={() => setHold(true)}
          onBlur={() => setHold(false)}
          className="fixed inset-x-3 bottom-3 z-40 mx-auto max-h-[80dvh] max-w-md overflow-y-auto rounded-2xl border-2 border-black bg-surface p-4 shadow-[5px_5px_0_#000]"
        >
          <div className="flex items-start gap-3">
            <Gilli mood={card.type === "pause" ? "sleepy" : "shocked"} size={52} />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold tracking-wider text-pink uppercase">
                {card.type === "pause" ? "Paused ad" : "While you were away"}
              </p>
              <h2 className="font-display text-xl leading-tight font-extrabold" aria-live="polite">
                {headline}
              </h2>
            </div>
          </div>

          {card.type === "replace" && card.autoEnded && (
            <p className="mt-2 rounded-lg bg-yellow/20 p-2 text-sm">
              Back from the ad? We ended it after 90 seconds.
            </p>
          )}

          {card.type === "pause" && (
            <div className="mt-3 text-sm">
              <p>{pauseText(card.extraDelaySec)}</p>
              <Button
                size="sm"
                tone="blue"
                className="mt-2"
                onClick={() => {
                  resync(store, baseDelay);
                  close();
                }}
              >
                Jumped back to live on your TV? Tap here
              </Button>
            </div>
          )}

          {recap && (
            <div className="mt-3">
              {ai ? (
                <ul className="flex flex-col gap-1" aria-label="Catch-up">
                  {ai.lines.map((l, i) => (
                    <li key={i} className="font-semibold">
                      {l}
                    </li>
                  ))}
                </ul>
              ) : null}
              {recap.overs.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Over summaries">
                  {recap.overs.map((o) => (
                    <span
                      key={o.over}
                      className="rounded-lg border-2 border-black bg-surface-2 px-2 py-0.5 text-sm font-bold"
                    >
                      {o.text}
                    </span>
                  ))}
                </div>
              )}
              <ul
                className={`flex flex-col gap-1 ${ai ? "mt-2 text-sm text-muted" : ""}`}
                aria-label="Ball by ball"
              >
                {recap.lines.map((l) => (
                  <li key={l.ballId} className={l.highlight && !ai ? "font-bold" : ""}>
                    {l.highlight && (
                      <span aria-hidden="true" className="mr-1">
                        {l.text.includes("OUT") || l.text.includes("आउट") ? "🔴" : "⭐"}
                      </span>
                    )}
                    {l.text}
                  </li>
                ))}
              </ul>
              <p className="mt-2 font-mono text-sm">
                Score now: <strong>{recap.scoreNow}</strong>
              </p>
              {recap.reactions.length > 0 && (
                <div className="mt-2 rounded-xl bg-surface-2 p-2 text-sm">
                  <p className="text-xs font-bold text-muted">From the room</p>
                  {recap.reactions.map((r) => (
                    <p key={r.id}>
                      <span className="font-semibold">
                        {fanById.get(r.authorId)?.name ?? "A fan"}:
                      </span>{" "}
                      {r.text}
                    </p>
                  ))}
                </div>
              )}
              <p className="mt-2 text-[11px] text-muted">
                {aiState === "loading"
                  ? "Writing a catch-up…"
                  : ai
                    ? "AI catch-up, fact-checked against the ball data"
                    : "From the ball-by-ball data"}
              </p>
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={readAloud} aria-pressed={speaking}>
              🔊 {speaking ? "Reading…" : "Read aloud"}
            </Button>
            <Button size="sm" tone="lime" onClick={close}>
              Got it
            </Button>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}

export function pauseText(sec: number) {
  return `Your stream is now ${sec}s further behind. We've re-synced the chat for you.`;
}

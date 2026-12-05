"use client";
/**
 * The problem demo: two phones watching the same stream, the same delay and
 * the same room chat.
 *  - Left: a normal watch-along chat (no sync): spoilers arrive early.
 *  - Right: SAME BALL: every message waits for this phone's own screen.
 * The Director Panel drives both.
 */
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { EffectsLayer } from "@/components/match/EffectsLayer";
import { Button } from "@/components/ui/primitives";
import { Gilli } from "@/components/mascot/Gilli";
import { ScoreStrip } from "@/components/match/ScoreStrip";
import { MatchControls, BroadcastPanel } from "@/components/match/BroadcastPanel";
import { ChatFeed } from "@/components/chat/ChatFeed";
import { VaultCounter, VaultSheet } from "@/components/chat/Vault";
import { EarsScreen } from "@/components/ears/EarsScreen";
import { RecapCard, useRecapController } from "@/components/recap/RecapCard";
import { useSituation, useViewer } from "@/lib/runtime/hooks";
import {
  registerViewer,
  unregisterViewer,
  resync,
  resetDemo,
  startAd,
  sendAsFan,
} from "@/lib/runtime/runtime";
import { createViewerStore, mainViewer, type ViewerStore } from "@/lib/store/viewer";
import { useSettings } from "@/lib/store/settings";
import { useMatch } from "@/lib/store/match";
import { adBreaks, ballById, balls } from "@/lib/data";

const naive = createViewerStore("naive", true, 40);
const LEAD = 8;

function Phone({
  title,
  sub,
  tone,
  store,
  children,
}: {
  title: string;
  sub: string;
  tone: "pink" | "lime";
  store: ViewerStore;
  children: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  const spoiled = useViewer((s) => s.stats.spoiled, store);
  const slam = useSpoilSlam(spoiled);
  return (
    <section
      aria-label={title}
      className={`relative flex h-[78dvh] min-h-[560px] flex-col overflow-hidden rounded-[2rem] border-4 border-black bg-surface shadow-[6px_6px_0_#000] ${slam ? "phone-shake" : ""}`}
    >
      <SpoilSlam show={slam} />
      <div
        className={`border-b-2 border-black px-3 py-2 ${tone === "pink" ? "bg-pink" : "bg-lime"} text-ink`}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg leading-tight font-extrabold">{title}</h2>
          <motion.span
            key={spoiled}
            initial={spoiled && !reduced ? { scale: 1.6, rotate: -8 } : false}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 500, damping: 12 }}
            className="rounded-lg border-2 border-black bg-white px-2 py-0.5 font-mono text-sm font-bold"
            data-testid={`spoiled-${store.getState().id}`}
          >
            Moments spoiled: {spoiled}
          </motion.span>
        </div>
        <p className="text-xs font-semibold">{sub}</p>
      </div>
      <div className="p-2">
        <ScoreStrip store={store} compact />
      </div>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------- spoiled slam
/** True for ~1.4s each time this phone's spoiled count goes up. */
function useSpoilSlam(spoiled: number) {
  const [on, setOn] = useState(false);
  const prev = useRef(spoiled);
  useEffect(() => {
    if (spoiled > prev.current) {
      setOn(true);
      const id = setTimeout(() => setOn(false), 1400);
      prev.current = spoiled;
      return () => clearTimeout(id);
    }
    prev.current = spoiled;
  }, [spoiled]);
  return on;
}

function SpoilSlam({ show }: { show: boolean }) {
  const reduced = useReducedMotion();
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 flex justify-center bg-[#ff5d5d]/35 pt-44"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.span
            className="rounded-2xl border-4 border-black bg-[#ff5d5d] px-5 py-2 font-display text-5xl font-extrabold text-ink shadow-[6px_6px_0_#000]"
            initial={reduced ? false : { scale: 3, rotate: -25, opacity: 0 }}
            animate={{ scale: 1, rotate: -8, opacity: 1 }}
            transition={{ type: "spring", stiffness: 600, damping: 14 }}
          >
            SPOILED! 😱
          </motion.span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ---------------------------------------------------------------- delay river
/**
 * The core idea in one strip: every ball bowled at the ground travels along
 * the stream delay to "your screen". Balls still on the river are exactly the
 * moments a real-time chat would spoil.
 */
function DelayRiver() {
  const T = useMatch((s) => s.T);
  const delay = useSettings((s) => s.baseDelay);
  const reduced = useReducedMotion();
  const inTransit = delay > 0 ? balls.filter((b) => b.t <= T && b.t > T - delay) : [];
  const big = (b: (typeof balls)[number]) =>
    b.tags.includes("wicket") ? "bg-[#ff5d5d]" : b.runs >= 4 ? "bg-yellow" : "bg-white";
  return (
    <div aria-label={`Delay: ${delay} seconds between the ground and your screen`} role="img">
      <div className="flex items-center justify-between text-xs font-bold">
        <span>🏟️ Ground (live)</span>
        <span className="text-muted">
          {inTransit.length} ball{inTransit.length === 1 ? "" : "s"} on the way · {delay}s delay
        </span>
        <span>📺 Your screen</span>
      </div>
      <div className="relative mt-1 h-7 overflow-hidden rounded-full border-2 border-black bg-surface-2">
        <div className={`absolute inset-0 opacity-40 ${reduced ? "" : "river-flow"}`} />
        {inTransit.map((b) => (
          <span
            key={b.id}
            className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-black px-1.5 font-mono text-[10px] font-bold text-ink ${big(b)}`}
            style={{
              left: `${Math.min(96, Math.max(4, ((T - b.t) / delay) * 100))}%`,
              transition: reduced ? undefined : "left 0.3s linear",
            }}
            title={b.commentary}
          >
            {b.tags.includes("wicket") ? "W" : b.id}
          </span>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- be the spoiler
const SPOILER_PRESETS = ["KOHLI OUT 😭", "SIXXX!! 🚀", "INDIA WON!! 🏆", "great over"];

function SpoilerBox() {
  const [text, setText] = useState("");
  const T = useMatch((s) => s.T);
  const delay = useSettings((s) => s.baseDelay);
  const onRiver = balls.filter((b) => b.t <= T && b.t > T - delay).length;
  const send = (t: string) => {
    sendAsFan("priya", t);
    setText("");
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        send(text);
      }}
      className="flex flex-col gap-2 rounded-xl border-2 border-dashed border-pink p-2"
      aria-label="Be the spoiler"
    >
      <p className="text-sm font-semibold">
        🎤 Be the spoiler: type as <span className="text-pink">Priya @ Wankhede</span>, who sees
        every ball live (0s delay).
      </p>
      <div className="flex flex-wrap gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={200}
          placeholder="e.g. KOHLI OUT 😭"
          aria-label="Message from Priya at the ground"
          className="min-h-10 min-w-48 flex-1 rounded-xl border-2 border-black bg-surface-2 px-3"
        />
        <Button size="sm" tone="pink" type="submit" disabled={!text.trim()}>
          Send as Priya 🏟️
        </Button>
      </div>
      <div className="flex flex-wrap gap-1.5" aria-label="Quick messages">
        {SPOILER_PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => send(p)}
            className="min-h-9 rounded-full border-2 border-black bg-surface-2 px-3 text-sm font-semibold hover:bg-pink hover:text-ink"
          >
            {p}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted" role="status">
        {onRiver > 0
          ? "Watch: the left phone shows it instantly. The right phone holds it until its screen reaches that ball."
          : "Tip: wait until a ball is on the river above. Nothing can be spoiled until then."}
      </p>
    </form>
  );
}

function DirectorPanel() {
  const delay = useSettings((s) => s.baseDelay);
  const set = useSettings((s) => s.set);
  const jumpToT = useMatch((s) => s.jumpToT);
  const setPlaying = useMatch((s) => s.setPlaying);
  const replaceAd = adBreaks.profiles.streaming.find((a) => a.kind === "replace")!;

  const jumpToContent = (contentT: number) => {
    jumpToT(contentT + delay - LEAD);
    setPlaying(true);
  };
  const setDelay = (d: number) => {
    set({ baseDelay: d, synced: true });
    resync(naive, d);
  };

  return (
    <section aria-label="Director panel" className="sticker flex flex-col gap-3 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-display text-lg font-extrabold">🎬 Director</h2>
        <MatchControls />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" tone="pink" onClick={() => jumpToContent(ballById.get("16.3")!.t)}>
          Jump to LBW
        </Button>
        <Button size="sm" tone="yellow" onClick={() => jumpToContent(replaceAd.startT)}>
          Jump to ad break
        </Button>
        <Button size="sm" tone="blue" onClick={() => jumpToContent(ballById.get("19.1")!.t)}>
          Jump to final over
        </Button>
        <Button
          size="sm"
          onClick={() => {
            startAd(mainViewer, "replace", 30, "director");
            startAd(naive, "replace", 30, "director");
          }}
        >
          Trigger ad now (30s)
        </Button>
        <Button
          size="sm"
          onClick={() => {
            resetDemo();
            setDelay(40);
          }}
        >
          🔄 Reset
        </Button>
      </div>
      <label className="flex flex-wrap items-center gap-3 text-sm font-semibold">
        Stream delay (both phones): <span className="font-mono">{delay}s</span>
        <input
          type="range"
          min={0}
          max={120}
          step={5}
          value={delay}
          onChange={(e) => setDelay(Number(e.target.value))}
          className="min-w-40 flex-1 accent-[var(--lime)]"
          aria-label="Stream delay in seconds"
        />
      </label>
      <DelayRiver />
      <SpoilerBox />
    </section>
  );
}

function SummaryCard({ onClose }: { onClose: () => void }) {
  const left = useViewer((s) => s.stats, naive);
  const right = useViewer((s) => s.stats);
  return (
    <div
      role="dialog"
      aria-label="Match summary"
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4"
    >
      <div className="w-full max-w-md rounded-2xl border-2 border-black bg-surface p-5 shadow-[6px_6px_0_#000]">
        <Gilli mood="party" size={72} className="mx-auto" />
        <h2 className="mt-2 text-center font-display text-2xl font-extrabold">
          Same match. Two nights.
        </h2>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-center">
          <div className="rounded-xl bg-pink/20 p-3">
            <dt className="text-xs font-bold">Normal chat</dt>
            <dd className="font-display text-4xl font-extrabold">{left.spoiled}</dd>
            <dd className="text-xs">moments spoiled</dd>
          </div>
          <div className="rounded-xl bg-lime/20 p-3">
            <dt className="text-xs font-bold">SAME BALL</dt>
            <dd className="font-display text-4xl font-extrabold">{right.spoiled}</dd>
            <dd className="text-xs">moments spoiled</dd>
          </div>
        </dl>
        <p className="mt-3 text-center text-sm">
          SAME BALL held <strong>{right.held}</strong> reactions until this screen caught up, and
          recapped <strong>{right.recapped}</strong> balls lost to ads.
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <Button onClick={onClose}>Close</Button>
          <Button
            tone="lime"
            onClick={() => {
              resetDemo();
              useMatch.getState().setPlaying(true);
              onClose();
            }}
          >
            Watch again
          </Button>
        </div>
      </div>
    </div>
  );
}

export function DemoScreen() {
  const [tab, setTab] = useState<"chat" | "ears">("chat");
  const [vaultOpen, setVaultOpen] = useState(false);
  const [summaryDismissed, setSummaryDismissed] = useState(false);
  const won = useSituation().won;
  useRecapController();

  useEffect(() => {
    const s = useSettings.getState();
    s.set({
      mode: "screen",
      platform: "streaming",
      baseDelay: 40,
      synced: true,
      peek: false,
      onboarded: true,
    });
    registerViewer(naive, false, "streaming");
    resync(naive, 40);
    const m = useMatch.getState();
    if (!m.playing && m.T === 0) m.setPlaying(true);
    return () => unregisterViewer(naive.getState().id);
  }, []);
  useEffect(() => {
    if (!won) setSummaryDismissed(false);
  }, [won]);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-3 p-3">
      <div>
        <h1 className="font-display text-3xl leading-tight font-extrabold">
          Two fans. Same stream, same 40s delay. One gets spoiled.
        </h1>
        <p className="text-sm text-muted">
          Both phones watch the same simulated broadcast and the same room chat.
        </p>
      </div>
      <DirectorPanel />
      <div className="grid gap-4 md:grid-cols-2">
        <Phone
          title="Normal watch-along chat"
          sub="No sync: everyone's messages show the moment they're written."
          tone="pink"
          store={naive}
        >
          <ChatFeed store={naive} className="flex-1" />
        </Phone>
        <Phone
          title="SAME BALL"
          sub="Every reaction waits for this phone's own screen."
          tone="lime"
          store={mainViewer}
        >
          <div role="tablist" aria-label="Mode" className="flex gap-1 px-2">
            {(
              [
                ["chat", "💬 Chat"],
                ["ears", "🎧 Ears On"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`min-h-10 flex-1 rounded-t-xl border-2 border-b-0 border-black font-semibold ${tab === id ? "bg-lime text-ink" : "bg-surface-2"}`}
              >
                {label}
              </button>
            ))}
          </div>
          {tab === "chat" ? (
            <>
              <ChatFeed className="flex-1 border-t-2 border-black" />
              <div className="border-t-2 border-black p-2">
                <VaultCounter onOpen={() => setVaultOpen(true)} />
              </div>
            </>
          ) : (
            <div className="flex-1 overflow-y-auto border-t-2 border-black">
              <EarsScreen embedded />
            </div>
          )}
        </Phone>
      </div>
      <BroadcastPanel controls={false} />
      <VaultSheet open={vaultOpen} onClose={() => setVaultOpen(false)} />
      <RecapCard />
      <EffectsLayer showEndCard={false} />
      {won && !summaryDismissed && <SummaryCard onClose={() => setSummaryDismissed(true)} />}
    </main>
  );
}

"use client";
/**
 * The problem demo: two phones watching the same stream, the same delay and
 * the same room chat.
 *  - Left: a normal watch-along chat (no sync): spoilers arrive early.
 *  - Right: SAME BALL: every message waits for this phone's own screen.
 * The Director Panel drives both.
 */
import { useEffect, useState } from "react";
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
} from "@/lib/runtime/runtime";
import { createViewerStore, mainViewer, type ViewerStore } from "@/lib/store/viewer";
import { useSettings } from "@/lib/store/settings";
import { useMatch } from "@/lib/store/match";
import { adBreaks, ballById } from "@/lib/data";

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
  const spoiled = useViewer((s) => s.stats.spoiled, store);
  return (
    <section
      aria-label={title}
      className="flex h-[78dvh] min-h-[560px] flex-col overflow-hidden rounded-[2rem] border-4 border-black bg-surface shadow-[6px_6px_0_#000]"
    >
      <div
        className={`border-b-2 border-black px-3 py-2 ${tone === "pink" ? "bg-pink" : "bg-lime"} text-ink`}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg leading-tight font-extrabold">{title}</h2>
          <span
            className="rounded-lg border-2 border-black bg-white px-2 py-0.5 font-mono text-sm font-bold"
            data-testid={`spoiled-${store.getState().id}`}
          >
            Moments spoiled: {spoiled}
          </span>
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
      {won && !summaryDismissed && <SummaryCard onClose={() => setSummaryDismissed(true)} />}
    </main>
  );
}

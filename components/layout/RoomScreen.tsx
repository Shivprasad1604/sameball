"use client";
/** Screen-mode room: everything at the fan's own playhead. */
import { useEffect, useState } from "react";
import { Header } from "./Header";
import { Ticker } from "./Ticker";
import { ScoreStrip } from "@/components/match/ScoreStrip";
import { BroadcastPanel } from "@/components/match/BroadcastPanel";
import { BallTimeline } from "@/components/match/BallTimeline";
import { EffectsLayer } from "@/components/match/EffectsLayer";
import { ChatFeed } from "@/components/chat/ChatFeed";
import { VaultCounter, VaultSheet } from "@/components/chat/Vault";
import { Composer } from "@/components/chat/Composer";
import { Toggle } from "@/components/ui/primitives";
import { useSettings } from "@/lib/store/settings";
import { useMatch } from "@/lib/store/match";
import { RecapCard, useRecapController } from "@/components/recap/RecapCard";

export function RoomScreen() {
  const [vaultOpen, setVaultOpen] = useState(false);
  const alertsOn = useSettings((s) => s.alertsOn);
  const set = useSettings((s) => s.set);
  useRecapController();

  // Start the simulated match when the room opens.
  useEffect(() => {
    if (useSettings.getState().mode !== "screen") useSettings.getState().set({ mode: "screen" });
    const m = useMatch.getState();
    if (!m.playing && m.T === 0) m.setPlaying(true);
  }, []);

  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <Ticker />
      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-3 p-3 lg:grid-cols-[3fr_2fr]">
        <div className="flex min-w-0 flex-col gap-3">
          <ScoreStrip />
          <BroadcastPanel />
          <BallTimeline />
        </div>
        <section
          aria-label="Room chat"
          className="sticker flex h-[70dvh] min-h-[420px] flex-col overflow-hidden lg:sticky lg:top-24 lg:h-[calc(100dvh-8rem)]"
        >
          <div className="flex items-center justify-between border-b-2 border-black px-3 py-2">
            <h2 className="font-display text-lg font-extrabold">Watch-along 🍿</h2>
            <span className="text-xs text-muted">synced to your screen</span>
          </div>
          <ChatFeed />
          <div className="flex flex-col gap-2 border-t-2 border-black p-2">
            <VaultCounter onOpen={() => setVaultOpen(true)} />
            <Composer />
            <Toggle
              checked={alertsOn}
              onChange={(v) => set({ alertsOn: v })}
              label="Score alerts"
              description="In-app, at your screen's moment. Never early."
            />
          </div>
        </section>
      </main>
      <VaultSheet open={vaultOpen} onClose={() => setVaultOpen(false)} />
      <EffectsLayer />
      <RecapCard />
    </div>
  );
}

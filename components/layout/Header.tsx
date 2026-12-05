"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Gilli } from "@/components/mascot/Gilli";
import { DemoLabel, Pill, Sheet } from "@/components/ui/primitives";
import { SyncTap } from "./SyncTap";
import { useAi } from "@/lib/store/ai";
import { useSettings, PLATFORM_ESTIMATE } from "@/lib/store/settings";
import { useGilliMood, useViewer } from "@/lib/runtime/hooks";
import { useShallow } from "zustand/react/shallow";

const modeLabel = { screen: "📺 Screen", stadium: "🏟️ Stadium", ears: "🎧 Ears On" } as const;

export function AiPill() {
  const mode = useAi((s) => s.mode);
  const load = useAi((s) => s.load);
  useEffect(() => void load(), [load]);
  if (mode === "unknown") return <Pill>AI: …</Pill>;
  return (
    <Pill
      tone={mode === "live" ? "lime" : "plain"}
      title={mode === "live" ? "Real model calls" : "Rule-based fallback, no API key"}
    >
      {mode === "live" ? "AI: live" : "AI: fallback mode"}
    </Pill>
  );
}

export function DelayPill() {
  const [open, setOpen] = useState(false);
  const delay = useViewer((s) => Math.round(s.delay));
  const inAd = useViewer((s) => s.activeAd !== null);
  const { synced, mode, platform, nudge } = useSettings(
    useShallow((s) => ({
      synced: s.synced,
      mode: s.mode,
      platform: s.platform,
      nudge: s.resyncNudge,
    })),
  );
  const set = useSettings((s) => s.set);
  if (mode === "stadium") return <Pill tone="blue">🏟️ Live at the ground</Pill>;
  const est =
    PLATFORM_ESTIMATE[platform as keyof typeof PLATFORM_ESTIMATE] ?? PLATFORM_ESTIMATE.unsure;
  return (
    <>
      <Pill
        onClick={() => setOpen(true)}
        tone={synced ? "plain" : "yellow"}
        className={nudge || !synced ? "animate-pulse" : ""}
        aria-label={`${delay} seconds behind ground. ${synced ? "Synced" : "Not synced"}. Tap to re-sync.`}
      >
        {inAd
          ? "📺 Ad on your stream"
          : synced
            ? `🟢 ${delay}s behind ground · Synced`
            : `🟡 ~${delay}s (estimate) · Sync now`}
      </Pill>
      <Sheet open={open} onClose={() => setOpen(false)} title="Re-sync your screen">
        <SyncTap
          estimate={synced ? delay : est}
          hear={mode === "ears"}
          onDone={(d) => {
            set({ baseDelay: d, synced: true, resyncNudge: false });
            setOpen(false);
          }}
        />
      </Sheet>
    </>
  );
}

/** The mode pill cycles Screen → Stadium → Ears On → Screen. */
const NEXT_MODE = {
  screen: { href: "/stadium", name: "Stadium Mode" },
  stadium: { href: "/ears", name: "Ears On" },
  ears: { href: "/room", name: "the screen room" },
} as const;

export function Header({ compact = false }: { compact?: boolean }) {
  const mood = useGilliMood();
  const mode = useSettings((s) => s.mode);
  return (
    <header className="sticky top-0 z-30 border-b-2 border-black bg-ink/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-3 py-2">
        <Link href="/" className="flex items-center gap-1.5" aria-label="SAME BALL home">
          <Gilli mood={mood} size={compact ? 30 : 38} />
          <span className="font-display text-lg leading-none font-extrabold tracking-tight">
            SAME<span className="text-lime">BALL</span>
          </span>
        </Link>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
          <Link
            href={NEXT_MODE[mode].href}
            aria-label={`Mode: ${modeLabel[mode]}. Switch to ${NEXT_MODE[mode].name}`}
            title={`Switch to ${NEXT_MODE[mode].name}`}
          >
            <Pill tone="plain" className="cursor-pointer">
              {modeLabel[mode]} ▸
            </Pill>
          </Link>
          <DelayPill />
          <AiPill />
        </div>
        <DemoLabel className="w-full justify-center sm:w-auto" />
      </div>
    </header>
  );
}

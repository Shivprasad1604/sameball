"use client";
/** Onboarding: max 4 quick steps, all skippable. */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Gilli } from "@/components/mascot/Gilli";
import { Button, DemoLabel } from "@/components/ui/primitives";
import { SyncTap } from "@/components/layout/SyncTap";
import { useMounted } from "@/lib/runtime/hooks";
import {
  useSettings,
  PLATFORM_ESTIMATE,
  type Language,
  type Team,
  type ViewerMode,
} from "@/lib/store/settings";
import type { PlatformProfile } from "@/lib/data/schemas";

type Choice = "screen" | "stadium" | "ears" | "pulse";

const modes: { id: Choice; emoji: string; label: string; sub: string }[] = [
  { id: "screen", emoji: "📺", label: "On a screen", sub: "TV, cable or a streaming app" },
  {
    id: "ears",
    emoji: "🎧",
    label: "Listening (Ears On)",
    sub: "Spoken ball-by-ball, for blind & low-vision fans",
  },
];
const teams: { id: Team; label: string }[] = [
  { id: "IND", label: "🇮🇳 India" },
  { id: "AUS", label: "🇦🇺 Australia" },
  { id: "neutral", label: "🍿 Just here for the drama" },
];
const languages: { id: Language; label: string }[] = [
  { id: "en", label: "English" },
  { id: "hi", label: "हिन्दी" },
  { id: "mr", label: "मराठी" },
  { id: "ta", label: "தமிழ்" },
  { id: "te", label: "తెలుగు" },
  { id: "bn", label: "বাংলা" },
];
const platforms: { id: PlatformProfile | "unsure"; label: string; est: number }[] = [
  { id: "tv", label: "📡 TV (set-top box)", est: PLATFORM_ESTIMATE.tv },
  { id: "cable", label: "🔌 Cable", est: PLATFORM_ESTIMATE.cable },
  { id: "streaming", label: "📱 Streaming app", est: PLATFORM_ESTIMATE.streaming },
  { id: "unsure", label: "🤷 Not sure", est: PLATFORM_ESTIMATE.unsure },
];

function Option({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={selected}
      className={`w-full rounded-2xl border-2 border-black p-4 text-left shadow-[3px_3px_0_#000] transition-colors ${selected ? "bg-lime text-ink" : "bg-surface hover:bg-surface-2"}`}
    >
      {children}
    </button>
  );
}

export default function Onboarding() {
  const mounted = useMounted();
  const router = useRouter();
  const s = useSettings();
  const [step, setStep] = useState(0);
  const [choice, setChoice] = useState<Choice>("screen");
  const [platform, setPlatform] = useState<PlatformProfile | "unsure">("streaming");
  const [earsWithTv, setEarsWithTv] = useState(false);
  if (!mounted) return null;

  const needsSync =
    choice === "screen" || ((choice === "ears" || choice === "pulse") && earsWithTv);
  const total = needsSync ? 4 : 3;
  const est = platforms.find((p) => p.id === platform)!.est;

  const finish = (delay: number | null) => {
    const mode: ViewerMode = choice === "pulse" ? "ears" : choice;
    s.set({
      onboarded: true,
      mode,
      visualPulse: choice === "pulse",
      earsWithTv,
      platform: mode === "stadium" ? "stadium" : platform === "unsure" ? "streaming" : platform,
      baseDelay: delay ?? est,
      synced: delay !== null,
      dataSaver: mode === "stadium" ? true : s.dataSaver,
    });
    router.push(mode === "stadium" ? "/stadium" : mode === "ears" ? "/ears" : "/room");
  };

  const next = () => (step + 1 < total ? setStep(step + 1) : finish(null));

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col gap-5 p-5">
      <div className="flex items-center justify-between">
        <span className="font-display text-xl font-extrabold">
          SAME<span className="text-lime">BALL</span>
        </span>
        <span className="font-mono text-sm text-muted" aria-live="polite">
          Step {step + 1} of {total}
        </span>
      </div>
      <div className="flex items-center gap-3">
        <Gilli mood={step === 3 ? "guarding" : "idle"} size={64} />
        <h1 className="font-display text-3xl leading-tight font-extrabold">
          {step === 0 && "How are you following the match?"}
          {step === 1 && "Whose side are you on?"}
          {step === 2 && "Which language?"}
          {step === 3 && "Let's sync to your screen"}
        </h1>
      </div>

      {step === 0 && (
        <div className="flex flex-col gap-3">
          {modes.map((m) => (
            <Option key={m.id} selected={choice === m.id} onClick={() => setChoice(m.id)}>
              <span className="text-lg font-bold">
                {m.emoji} {m.label}
              </span>
              <span className="block text-sm opacity-80">{m.sub}</span>
            </Option>
          ))}
          {(choice === "ears" || choice === "pulse") && (
            <Option selected={earsWithTv} onClick={() => setEarsWithTv(!earsWithTv)}>
              <span className="font-semibold">
                {earsWithTv ? "✅" : "⬜"} I&apos;m also following on TV or radio
              </span>
              <span className="block text-sm opacity-80">
                Then we&apos;ll measure your delay. Otherwise SAME BALL is your live feed.
              </span>
            </Option>
          )}
        </div>
      )}
      {step === 1 && (
        <div className="flex flex-col gap-3">
          {teams.map((t) => (
            <Option key={t.id} selected={s.team === t.id} onClick={() => s.set({ team: t.id })}>
              <span className="text-lg font-bold">{t.label}</span>
            </Option>
          ))}
        </div>
      )}
      {step === 2 && (
        <div className="grid grid-cols-2 gap-3">
          {languages.map((l) => (
            <Option
              key={l.id}
              selected={s.language === l.id}
              onClick={() => s.set({ language: l.id })}
            >
              <span className="text-lg font-bold" lang={l.id}>
                {l.label}
              </span>
            </Option>
          ))}
          <p className="col-span-2 text-sm text-muted">
            Chat stays as fans write it. Commentary and recaps use your language (Hindi and English
            fully; others best-effort).
          </p>
        </div>
      )}
      {step === 3 && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-2">
            {platforms.map((p) => (
              <Option key={p.id} selected={platform === p.id} onClick={() => setPlatform(p.id)}>
                <span className="font-bold">{p.label}</span>
                <span className="block text-xs opacity-80">≈{p.est}s behind</span>
              </Option>
            ))}
          </div>
          <SyncTap
            key={platform}
            estimate={est}
            hear={choice === "ears"}
            onDone={(d) => finish(d)}
            onSkip={() => finish(null)}
          />
        </div>
      )}

      {step < 3 && (
        <div className="mt-auto flex items-center justify-between gap-3">
          <button
            onClick={() => (step > 0 ? setStep(step - 1) : router.push("/"))}
            className="text-muted underline underline-offset-4"
          >
            Back
          </button>
          <div className="flex gap-2">
            <Button onClick={next}>Skip</Button>
            <Button tone="lime" onClick={next}>
              {step + 1 < total ? "Next →" : "Enter the match →"}
            </Button>
          </div>
        </div>
      )}
      <DemoLabel className="self-center" />
    </main>
  );
}

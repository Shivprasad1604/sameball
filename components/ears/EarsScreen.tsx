"use client";
/**
 * Ears On (lite): spoken ball-by-ball for blind and low-vision fans.
 * Lines are spoken only when a ball reaches this fan's playhead (viewer
 * "ball" events), so it never speaks ahead. After a catch-up only the latest
 * ball is spoken, never a backlog. Captions mirror every line; screen-reader
 * users can turn speech off and get the captions announced instead.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/primitives";
import { Gilli } from "@/components/mascot/Gilli";
import { useSituation, useViewerEvents } from "@/lib/runtime/hooks";
import { useSettings } from "@/lib/store/settings";
import { useMatch } from "@/lib/store/match";
import { match } from "@/lib/data";
import type { ViewerEvent } from "@/lib/store/viewer";
import { earsLine, earsSource } from "@/lib/ears/lines";
import type { EarsLang } from "@/lib/ears/template";
import { HapticLegend, useHaptics } from "@/components/haptics/Haptics";

interface Caption {
  key: number;
  ballId: string | null;
  text: string;
  high: boolean;
}

const VOICE_LANG: Record<EarsLang, string> = { en: "en-IN", hi: "hi-IN" };

export function EarsScreen({ embedded = false }: { embedded?: boolean }) {
  const language = useSettings((s) => s.language);
  const rate = useSettings((s) => s.speechRate);
  const set = useSettings((s) => s.set);
  const lang: EarsLang = language === "hi" ? "hi" : "en";
  const sit = useSituation();
  const [listening, setListening] = useState(false);
  const [readerOnly, setReaderOnly] = useState(false);
  const [captions, setCaptions] = useState<Caption[]>([]);
  const seq = useRef(0);
  const pending = useRef(0);
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;
  useHaptics();

  // This page is the Ears On mode; start the match if it is not running yet.
  useEffect(() => {
    if (embedded) return; // the demo phone keeps its own stream
    if (useSettings.getState().mode !== "ears") set({ mode: "ears" });
    const m = useMatch.getState();
    if (!m.playing && m.T === 0) m.setPlaying(true);
  }, [set, embedded]);
  useEffect(() => () => void (canSpeak && speechSynthesis.cancel()), [canSpeak]);

  const speak = useCallback(
    (text: string, interrupt: boolean) => {
      if (!canSpeak || !listening || readerOnly) return;
      // Never let a backlog build up: a new high-priority line, or a queue of
      // more than one, replaces what is waiting.
      if (interrupt || pending.current > 1) {
        speechSynthesis.cancel();
        pending.current = 0;
      }
      const u = new SpeechSynthesisUtterance(text);
      u.lang = VOICE_LANG[lang];
      u.rate = rate;
      const voice = speechSynthesis.getVoices().find((v) => v.lang.startsWith(lang));
      if (voice) u.voice = voice;
      pending.current++;
      u.onend = u.onerror = () => {
        pending.current = Math.max(0, pending.current - 1);
      };
      speechSynthesis.speak(u);
    },
    [canSpeak, listening, readerOnly, lang, rate],
  );

  const say = useCallback(
    (ballId: string | null, text: string, high: boolean) => {
      setCaptions((c) => [{ key: ++seq.current, ballId, text, high }, ...c].slice(0, 6));
      speak(text, high);
    },
    [speak],
  );

  const onEvent = useCallback(
    (e: ViewerEvent) => {
      if ((e.kind === "ball" || e.kind === "catch-up") && e.ballId) {
        const l = earsLine(e.ballId, lang);
        if (l) say(e.ballId, l.line, l.priority === "high");
      }
    },
    [lang, say],
  );
  useViewerEvents(onEvent);

  const scoreNow = () => {
    const team = match.battingTeam === "IND" ? (lang === "hi" ? "भारत" : "India") : "Australia";
    let text: string;
    if (sit.won)
      text =
        lang === "hi"
          ? `मैच खत्म. ${team} ${sit.runs} पर ${sit.wickets}.`
          : `Match over. ${match.result.text}.`;
    else if (lang === "hi")
      text = `${team} ${sit.runs} पर ${sit.wickets}, ${sit.oversText} ओवर. ${sit.ballsLeft} गेंदों में ${sit.need} रन चाहिए.`;
    else
      text = `${team} ${sit.runs} for ${sit.wickets}, after ${sit.oversText} overs. Need ${sit.need} from ${sit.ballsLeft} balls.`;
    say(null, text, true);
  };

  const repeat = () => {
    const lastBall = captions.find((c) => c.ballId);
    if (lastBall) speak(lastBall.text, true);
  };

  return (
    <div className={`mx-auto flex w-full max-w-2xl flex-col gap-4 ${embedded ? "p-2" : "p-4"}`}>
      <div className="flex items-center gap-3">
        <Gilli mood={listening ? "idle" : "sleepy"} size={60} />
        <div>
          {embedded ? (
            <h2 className="font-display text-xl font-extrabold">Ears On 🎧</h2>
          ) : (
            <h1 className="font-display text-3xl font-extrabold">Ears On 🎧</h1>
          )}
          <p className="text-sm text-muted">
            Spoken ball by ball, at your moment of the match. Never ahead.
          </p>
        </div>
      </div>

      <p className="sticker p-4 font-mono text-2xl font-bold" aria-label="Current score">
        {sit.runs}/{sit.wickets} <span className="text-base text-muted">({sit.oversText} ov)</span>
        {!sit.won && (
          <span className="block text-base text-yellow">
            Need {sit.need} off {sit.ballsLeft}
          </span>
        )}
      </p>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {canSpeak ? (
          <Button
            tone={listening ? "pink" : "lime"}
            size="lg"
            aria-pressed={listening}
            onClick={() => {
              if (listening) speechSynthesis.cancel();
              setListening(!listening);
            }}
          >
            {listening ? "⏸ Stop listening" : "▶ Start listening"}
          </Button>
        ) : (
          <p role="status" className="text-sm text-yellow">
            This browser can&apos;t speak. Captions below follow every ball, and your screen reader
            can read them.
          </p>
        )}
        <Button size="lg" onClick={repeat} disabled={!captions.some((c) => c.ballId)}>
          🔁 Repeat last ball
        </Button>
        <Button size="lg" onClick={scoreNow}>
          📊 Score now
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold">Language:</span>
        {(["en", "hi"] as const).map((l) => (
          <button
            key={l}
            onClick={() => set({ language: l })}
            aria-pressed={lang === l}
            className={`min-h-10 rounded-xl border-2 border-black px-3 font-semibold ${lang === l ? "bg-lime text-ink" : "bg-surface-2"}`}
          >
            {l === "en" ? "English" : "हिन्दी"}
          </button>
        ))}
        <label className="ml-auto flex min-h-10 items-center gap-2">
          <input
            type="checkbox"
            checked={readerOnly}
            onChange={(e) => setReaderOnly(e.target.checked)}
            className="size-5"
          />
          I use a screen reader (captions only)
        </label>
      </div>

      <section aria-label="Captions" className="sticker p-3">
        <h2 className="mb-2 font-display text-lg font-extrabold">Captions</h2>
        {/* Announced by screen readers unless our own voice is already speaking. */}
        <ol aria-live={listening && !readerOnly ? "off" : "polite"} className="flex flex-col gap-2">
          {captions.length === 0 && (
            <li className="text-muted">Waiting for the next ball at your playhead…</li>
          )}
          {captions.map((c, i) => (
            <li
              key={c.key}
              className={`rounded-xl p-2 ${i === 0 ? "bg-surface-2 text-lg font-semibold" : "text-muted"} ${c.high && i === 0 ? "border-2 border-pink" : ""}`}
              lang={lang}
            >
              {c.ballId && <span className="mr-2 font-mono text-blue">{c.ballId}</span>}
              {c.text}
            </li>
          ))}
        </ol>
        <p className="mt-2 text-[11px] text-muted">
          {earsSource(lang) === "ai"
            ? "Lines written by AI ahead of time, fact-checked against the ball data."
            : "Lines built from the ball-by-ball data (template)."}
        </p>
      </section>
      {!embedded && <HapticLegend />}
    </div>
  );
}

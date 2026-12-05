"use client";
/**
 * Stadium Mode: for fans at the ground. Delay 0 (they see the ball live), so
 * they get every reaction instantly and their own messages are held for
 * everyone else. What they lack is context, so this screen adds:
 *  - a DRS explainer card (evidence from the data, one AI-written line);
 *  - "Look here" nudges for field and bowling changes;
 *  - "Why has play stopped?" cards with a resume countdown;
 *  - haptics for big moments.
 * Text-first and light: no video, no images, no heavy animation.
 */
import { useEffect, useState } from "react";
import { z } from "zod";
import { Header } from "@/components/layout/Header";
import { ScoreStrip } from "@/components/match/ScoreStrip";
import { BallTimeline } from "@/components/match/BallTimeline";
import { ChatFeed } from "@/components/chat/ChatFeed";
import { Composer } from "@/components/chat/Composer";
import { HapticLegend, useHaptics } from "@/components/haptics/Haptics";
import { useSettings } from "@/lib/store/settings";
import { useMatch } from "@/lib/store/match";
import { useAi } from "@/lib/store/ai";
import { useDebug } from "@/lib/store/debug";
import { resync } from "@/lib/runtime/runtime";
import { mainViewer } from "@/lib/store/viewer";
import type { AiCallMeta } from "@/lib/ai/llm";
import type { Delivery } from "@/lib/data/schemas";
import { drsCardFromData, type DrsCard } from "@/lib/stadium/drs";
import { stadiumFeed } from "@/lib/stadium/feed";
import { match } from "@/lib/data";
import { Button } from "@/components/ui/primitives";
import { MatchControls } from "@/components/match/BroadcastPanel";

const STOP_ICON: Record<string, string> = {
  review: "📺",
  strategic_timeout: "⏱️",
  drinks: "🥤",
  injury: "🩹",
  sightscreen: "🚶",
  rain: "🌧️",
};

// ---------------------------------------------------------------- DRS card
const DrsResponse = z.object({
  card: z.custom<DrsCard>((v) => typeof v === "object" && v !== null),
  calls: z.array(z.custom<AiCallMeta>((v) => typeof v === "object" && v !== null)),
});
const drsCache = new Map<string, Promise<DrsCard>>();

function getDrsCard(b: Delivery, live: boolean): Promise<DrsCard> {
  const key = `${live ? "ai" : "data"}:${b.id}`;
  let p = drsCache.get(key);
  if (!p) {
    p = live
      ? fetch("/api/stadium", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ballId: b.id }),
          signal: AbortSignal.timeout(12000),
        })
          .then(async (r) => {
            if (!r.ok) throw new Error(`stadium ${r.status}`);
            const body = DrsResponse.parse(await r.json());
            useDebug.getState().addCalls(body.calls);
            return body.card;
          })
          .catch(() => drsCardFromData(b))
      : Promise.resolve(drsCardFromData(b));
    drsCache.set(key, p);
  }
  return p;
}

function DrsCardView({ ball }: { ball: Delivery }) {
  const mode = useAi((s) => s.mode);
  const [card, setCard] = useState<DrsCard>(() => drsCardFromData(ball));
  useEffect(() => {
    if (mode === "unknown") return;
    let alive = true;
    getDrsCard(ball, mode === "live").then((c) => alive && setCard(c));
    return () => {
      alive = false;
    };
  }, [ball, mode]);

  const out = card.verdictLine.startsWith("OUT");
  return (
    <article
      aria-label={`DRS result for ball ${card.ballId}`}
      className="rounded-2xl border-2 border-black bg-surface p-3 shadow-[4px_4px_0_#000]"
    >
      <p className="text-xs font-bold tracking-wide text-blue uppercase">
        📺 DRS explained · ball {card.ballId}
      </p>
      <p
        className={`mt-1 inline-block rounded-lg border-2 border-black px-2 font-display text-xl font-extrabold text-ink ${out ? "bg-[#ff5d5d]" : "bg-lime"}`}
      >
        {card.verdictLine}
      </p>
      {card.steps.length > 0 ? (
        <ol className="mt-2 flex flex-col gap-1 text-sm">
          {card.steps.map((s) => (
            <li key={s.label} className="flex gap-2">
              <span aria-hidden="true">{s.icon}</span>
              <span>
                <strong>{s.label}:</strong> {s.result}
              </span>
            </li>
          ))}
        </ol>
      ) : null}
      <p className="mt-2 text-sm">{card.explanation}</p>
      {card.umpiresCallNote && (
        <p className="mt-1 rounded-lg bg-yellow/15 p-2 text-xs">⚠️ {card.umpiresCallNote}</p>
      )}
      <p className="mt-1 text-[10px] text-muted">
        {card.source === "ai"
          ? "Explanation written by AI, fact-checked against the ball-tracking data."
          : "Built from the ball-tracking data."}
      </p>
    </article>
  );
}

// ---------------------------------------------------------------- demo controls
/** The simulated match is long; let a demo viewer jump to each Stadium moment. */
function DemoJumps() {
  const jumpToT = useMatch((s) => s.jumpToT);
  const go = (t: number) => {
    jumpToT(Math.max(0, t));
    useMatch.getState().setPlaying(true);
  };
  const review = match.stoppages.find((s) => s.kind === "review");
  const timeout = match.stoppages.find((s) => s.kind === "strategic_timeout");
  return (
    <section
      aria-label="Demo controls"
      className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-dashed border-muted p-2 text-sm"
    >
      <span className="font-semibold text-muted">Demo:</span>
      <MatchControls />
      <Button size="sm" tone="blue" onClick={() => go(match.fieldChanges[0].t - 3)}>
        Field change
      </Button>
      {review && (
        <Button size="sm" tone="pink" onClick={() => go(review.t - 8)}>
          DRS review
        </Button>
      )}
      {timeout && (
        <Button size="sm" tone="yellow" onClick={() => go(timeout.t - 3)}>
          Strategic timeout
        </Button>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- screen
export function StadiumScreen() {
  const T = useMatch((s) => s.T);
  const delay = useSettings((s) => s.baseDelay);
  const feed = stadiumFeed(Math.max(0, T - delay));
  const [showPast, setShowPast] = useState(false);
  useHaptics();

  useEffect(() => {
    useSettings.getState().set({
      mode: "stadium",
      platform: "stadium",
      baseDelay: 0,
      synced: true,
      peek: false,
      onboarded: true,
    });
    resync(mainViewer, 0);
    const m = useMatch.getState();
    if (!m.playing && m.T === 0) m.setPlaying(true);
  }, []);

  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-3 p-3 lg:grid-cols-[3fr_2fr]">
        <div className="flex min-w-0 flex-col gap-3">
          <div>
            <h1 className="font-display text-2xl font-extrabold">🏟️ Stadium Mode</h1>
            <p className="text-sm text-muted">
              You&apos;re at the ground and see every ball live. Here&apos;s the context the TV
              viewers get.
            </p>
          </div>
          <ScoreStrip />
          <DemoJumps />

          {/* Live region: stoppages, reviews and nudges are announced politely. */}
          <div aria-live="polite" className="flex flex-col gap-3">
            {/* A review stoppage is covered by the "Review in progress" card. */}
            {feed.stoppage && !(feed.stoppage.kind === "review" && feed.review) && (
              <section
                aria-label="Why has play stopped?"
                className="rounded-2xl border-2 border-black bg-yellow p-3 text-ink shadow-[4px_4px_0_#000]"
              >
                <p className="text-xs font-bold uppercase">Why has play stopped?</p>
                <p className="mt-1 font-semibold">
                  {STOP_ICON[feed.stoppage.kind] ?? "⏸️"} {feed.stoppage.text}
                </p>
                <p className="text-sm">
                  {feed.stoppage.resumeIn === null
                    ? "No resume time announced yet."
                    : `Play should resume in about ${feed.stoppage.resumeIn}s.`}
                </p>
              </section>
            )}

            {feed.review?.phase === "pending" && (
              <section
                aria-label="Review in progress"
                className="rounded-2xl border-2 border-black bg-surface p-3 shadow-[4px_4px_0_#000]"
              >
                <p className="text-xs font-bold text-blue uppercase">
                  📺 Review in progress · ball {feed.review.ball.id}
                </p>
                <p className="mt-1">{feed.review.text}</p>
                <p className="text-sm text-muted">
                  Decision in about {feed.review.resumeIn}s. We&apos;ll explain it here.
                </p>
              </section>
            )}
            {feed.review?.phase === "decided" && <DrsCardView ball={feed.review.ball} />}

            {feed.nudges.map((n) => (
              <section
                key={n.key}
                aria-label="Look here"
                className="rounded-2xl border-2 border-black bg-blue p-3 text-white shadow-[4px_4px_0_#000]"
              >
                <p className="text-xs font-bold uppercase">
                  👀 Look here · {n.kind === "field" ? "field change" : "bowling change"}
                </p>
                <p className="mt-1 font-semibold">{n.text}</p>
              </section>
            ))}
          </div>

          {feed.pastReviews.length > 0 && feed.review?.phase !== "decided" && (
            <div>
              <button
                onClick={() => setShowPast((v) => !v)}
                aria-expanded={showPast}
                className="min-h-10 rounded-xl border-2 border-black bg-surface-2 px-3 text-sm font-semibold"
              >
                {showPast ? "Hide" : "Show"} past reviews ({feed.pastReviews.length})
              </button>
              {showPast && (
                <div className="mt-2 flex flex-col gap-2">
                  {feed.pastReviews.map((b) => (
                    <DrsCardView key={b.id} ball={b} />
                  ))}
                </div>
              )}
            </div>
          )}

          <BallTimeline />
          <HapticLegend />
        </div>

        <section
          aria-label="Room chat"
          className="sticker flex h-[70dvh] min-h-[420px] flex-col overflow-hidden lg:sticky lg:top-24 lg:h-[calc(100dvh-8rem)]"
        >
          <div className="flex items-center justify-between border-b-2 border-black px-3 py-2">
            <h2 className="font-display text-lg font-extrabold">Room chat 🏟️</h2>
            <span className="text-xs text-muted">you&apos;re the fastest: others wait for you</span>
          </div>
          <ChatFeed />
          <div className="border-t-2 border-black p-2">
            <Composer />
          </div>
        </section>
      </main>
    </div>
  );
}

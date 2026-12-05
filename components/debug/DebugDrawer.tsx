"use client";
/**
 * Debug Drawer (spec §11.8): press D (or open it from Settings).
 * AI call log, anchoring accuracy against the labels for the scripted chat,
 * the viewer's timeline values and the event bus log.
 */
import { useEffect, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useDebug } from "@/lib/store/debug";
import { useMatch } from "@/lib/store/match";
import { useRoom } from "@/lib/store/room";
import { useAi } from "@/lib/store/ai";
import { mainViewer } from "@/lib/store/viewer";
import { annotator } from "@/lib/runtime/runtime";
import { evaluate, type EvalReport } from "@/lib/ai/evaluate";

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement &&
  (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);

export function DebugDrawer() {
  const open = useDebug((s) => s.open);
  const setOpen = useDebug((s) => s.setOpen);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      if (e.key === "d" || e.key === "D") setOpen(!useDebug.getState().open);
      else if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setOpen]);
  if (!open) return null;
  return (
    <aside
      role="dialog"
      aria-label="Debug drawer"
      className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col overflow-y-auto border-l-2 border-black bg-surface p-4 font-mono text-xs shadow-[-4px_0_0_#000]"
    >
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-lg font-extrabold">🐞 Debug drawer</h2>
        <button
          onClick={() => setOpen(false)}
          className="min-h-10 rounded-lg border-2 border-black bg-surface-2 px-3 font-bold"
        >
          Close (Esc)
        </button>
      </div>
      <TimelinePanel />
      <CallsPanel />
      <AccuracyPanel />
      <EventsPanel />
    </aside>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-4">
      <h3 className="mb-1 font-sans text-sm font-bold text-lime">{title}</h3>
      {children}
    </section>
  );
}

function TimelinePanel() {
  const T = useMatch((s) => s.T);
  const v = mainViewer(
    useShallow((s) => ({
      P: s.P,
      delay: s.delay,
      vault: s.vault.length,
      released: s.released.length,
      ad: s.activeAd,
    })),
  );
  const ai = useAi(useShallow((s) => ({ mode: s.mode, fast: s.fastModel, smart: s.smartModel })));
  const rows: [string, string][] = [
    ["T (ground)", T.toFixed(1)],
    ["d (delay)", v.delay.toFixed(1)],
    ["P (playhead)", v.P.toFixed(1)],
    ["vault", String(v.vault)],
    ["released", String(v.released)],
    ["ad", v.ad ? `${v.ad.kind} from ${v.ad.startT}` : "none"],
    ["AI mode", ai.mode],
    ["models", `${ai.fast ?? "?"} / ${ai.smart ?? "?"}`],
    ["anchoring queue", String(annotator.pending)],
  ];
  return (
    <Section title="Viewer timeline">
      <dl className="grid grid-cols-2 gap-x-3">
        {rows.map(([k, val]) => (
          <div key={k} className="contents">
            <dt className="text-muted">{k}</dt>
            <dd>{val}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

function CallsPanel() {
  const calls = useDebug((s) => s.calls);
  return (
    <Section title={`AI calls (${calls.length})`}>
      {calls.length === 0 ? (
        <p className="text-muted">
          No server calls yet. Scripted chat uses pre-generated anchors when available; your own
          messages call /api/anchor in live mode.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="text-muted">
              <tr>
                <th>feature</th>
                <th>model</th>
                <th>ms</th>
                <th>tok</th>
                <th>cache</th>
                <th>fb</th>
                <th>guard</th>
              </tr>
            </thead>
            <tbody>
              {calls.slice(0, 40).map((c) => (
                <tr key={c.id} title={c.error ?? ""} className={c.fallback ? "text-pink" : ""}>
                  <td>{c.feature}</td>
                  <td className="max-w-24 truncate">{c.model}</td>
                  <td>{c.latencyMs}</td>
                  <td>
                    {c.inputTokens}/{c.outputTokens}
                  </td>
                  <td>{c.cacheHit ? "✓" : ""}</td>
                  <td>{c.fallback ? `✓ ${c.error ?? ""}` : ""}</td>
                  <td>{c.guard}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

function AccuracyPanel() {
  const [report, setReport] = useState<(EvalReport & { ai: number }) | null>(null);
  const [busy, setBusy] = useState(false);
  const score = async () => {
    setBusy(true);
    // Labels are ground truth for evaluation only: loaded on demand, never used to release chat.
    const { labels } = (await import("@/data/scripted_chat.labels.json")).default;
    const seen = new Set(useRoom.getState().messages.map((m) => m.id));
    const preds = [...annotator.cache.entries()]
      .filter(([id]) => seen.has(id))
      .map(([id, a]) => ({ id, ...a }));
    const r = evaluate(
      labels.filter((l) => seen.has(l.id)),
      preds,
    );
    setReport({ ...r, n: preds.length, ai: preds.filter((p) => p.source === "ai").length });
    setBusy(false);
  };
  const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
  return (
    <Section title="Anchoring accuracy (scripted chat so far)">
      <button
        onClick={score}
        disabled={busy}
        className="mb-2 min-h-10 rounded-lg border-2 border-black bg-lime px-3 font-sans font-bold text-ink"
      >
        {busy ? "Scoring…" : "Score against labels"}
      </button>
      {report && (
        <ul>
          <li>
            messages: {report.n} ({report.ai} by AI, {report.n - report.ai} by fallback)
          </li>
          <li>spoiler precision: {pct(report.spoilerPrecision)}</li>
          <li>spoiler recall: {pct(report.spoilerRecall)}</li>
          <li>anchor accuracy: {pct(report.anchorAccuracy)}</li>
          <li>claim detection: {pct(report.claimDetectionRate)}</li>
          {report.missedSpoilers.length > 0 && (
            <li className="text-pink">missed: {report.missedSpoilers.join(", ")}</li>
          )}
        </ul>
      )}
    </Section>
  );
}

function EventsPanel() {
  const events = useDebug((s) => s.events);
  return (
    <Section title="Event bus">
      <ol className="max-h-64 overflow-y-auto">
        {events.slice(0, 60).map((e, i) => (
          <li key={`${e.at}-${i}`}>
            <span className="text-muted">{e.at.toFixed(1)}</span> [{e.kind}] {e.detail}
          </li>
        ))}
      </ol>
    </Section>
  );
}

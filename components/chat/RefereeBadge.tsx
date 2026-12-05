"use client";
/**
 * Banter Referee badge under a chat message that makes a stat claim.
 * Live AI: asks /api/referee (the key stays on the server). Otherwise, or on
 * any failure, the rule-based check runs in the browser. Verdicts are cached
 * per claim, so the two demo phones and re-renders share one call.
 */
import { useEffect, useState } from "react";
import { z } from "zod";
import { useAi } from "@/lib/store/ai";
import { useDebug } from "@/lib/store/debug";
import type { AiCallMeta } from "@/lib/ai/llm";
import { VerdictSchema, verifyClaim, type Verdict } from "@/lib/referee/verify";

const ResponseSchema = z.object({
  verdict: VerdictSchema,
  calls: z.array(z.custom<AiCallMeta>((v) => typeof v === "object" && v !== null)),
});

const cache = new Map<string, Promise<Verdict>>();

function getVerdict(claim: string, live: boolean): Promise<Verdict> {
  const key = `${live ? "ai" : "rules"}:${claim}`;
  let p = cache.get(key);
  if (!p) {
    p = live
      ? fetch("/api/referee", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ claim: claim.slice(0, 200) }),
          signal: AbortSignal.timeout(15000),
        })
          .then(async (r) => {
            if (!r.ok) throw new Error(`referee ${r.status}`);
            const body = ResponseSchema.parse(await r.json());
            useDebug.getState().addCalls(body.calls);
            return body.verdict;
          })
          .catch(() => verifyClaim(claim))
      : Promise.resolve(verifyClaim(claim));
    cache.set(key, p);
  }
  return p;
}

const STYLE: Record<Verdict["verdict"], { icon: string; cls: string }> = {
  TRUE: { icon: "✅", cls: "bg-lime text-ink" },
  FALSE: { icon: "❌", cls: "bg-[#ff5d5d] text-ink" },
  MISLEADING: { icon: "⚠️", cls: "bg-yellow text-ink" },
  UNVERIFIABLE: { icon: "❔", cls: "bg-surface-2 text-text" },
};

export function RefereeBadge({ claim }: { claim: string }) {
  const mode = useAi((s) => s.mode);
  const [v, setV] = useState<Verdict | null>(null);

  useEffect(() => {
    if (mode === "unknown") return;
    let alive = true;
    getVerdict(claim, mode === "live").then((r) => alive && setV(r));
    return () => {
      alive = false;
    };
  }, [claim, mode]);

  if (!v) {
    return (
      <p className="mt-1 text-[10px] text-muted" role="status">
        🧑‍⚖️ Referee checking…
      </p>
    );
  }
  const s = STYLE[v.verdict];
  return (
    <p className="mt-1 flex flex-wrap items-center gap-1 text-[11px]" role="note">
      <span
        className={`rounded-md border border-black px-1 font-mono font-extrabold ${s.cls}`}
        aria-label={`Banter Referee verdict: ${v.verdict}`}
      >
        {s.icon} {v.verdict}
      </span>
      <span className="text-muted">
        {v.explanation}{" "}
        <span className="opacity-70">
          ({v.source === "ai" ? "AI · fact-checked" : "stats check"})
        </span>
      </span>
    </p>
  );
}

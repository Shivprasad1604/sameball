"use client";
/**
 * Browser side of the AI recap: pre-generated first (the scripted ad breaks),
 * then /api/recap when the server has a key. Returns null → keep the template.
 */
import { z } from "zod";
import { pregenRecaps } from "@/lib/ai/pregen";
import { RecapAiSchema, recapKey, type RecapAi } from "./schema";
import type { AiCallMeta } from "@/lib/ai/llm";
import { useDebug } from "@/lib/store/debug";

const ResponseSchema = z.object({
  recap: RecapAiSchema.nullable(),
  calls: z.array(z.custom<AiCallMeta>((v) => typeof v === "object" && v !== null)),
});

export async function fetchAiRecap(opts: {
  missedBallIds: string[];
  playhead: number;
  language: string;
  reactions: string[];
  live: boolean;
}): Promise<RecapAi | null> {
  const pre = pregenRecaps.recaps[recapKey(opts.missedBallIds, opts.language)];
  if (pre) return pre;
  if (!opts.live) return null;
  try {
    const res = await fetch("/api/recap", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        missedBallIds: opts.missedBallIds.slice(0, 36),
        playhead: opts.playhead,
        language: opts.language,
        reactions: opts.reactions.slice(0, 2).map((r) => r.slice(0, 280)),
      }),
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const body = ResponseSchema.parse(await res.json());
    useDebug.getState().addCalls(body.calls);
    return body.recap;
  } catch {
    return null;
  }
}

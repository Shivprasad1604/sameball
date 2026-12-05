"use client";
/**
 * Browser side of AI anchoring: sends a batch to /api/anchor (the key stays on
 * the server), validates the answer and logs the call metadata to the Debug
 * Drawer. Any failure throws, and the Annotator falls back locally.
 */
import { z } from "zod";
import { AnnotationSchema } from "@/lib/data/schemas";
import type { RemoteAnnotate } from "./annotator";
import type { AiCallMeta } from "./llm";
import { useDebug } from "@/lib/store/debug";

const ResponseSchema = z.object({
  mode: z.enum(["live", "fallback"]),
  results: z.record(z.string(), AnnotationSchema),
  calls: z.array(z.custom<AiCallMeta>((v) => typeof v === "object" && v !== null)),
});

export const remoteAnchor: RemoteAnnotate = async (msgs) => {
  const res = await fetch("/api/anchor", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      messages: msgs.map((m) => ({
        id: m.id,
        text: m.text.slice(0, 500),
        authorDelay: Math.min(300, Math.max(0, m.authorDelay)),
        writtenAt: Math.max(0, m.writtenAt),
      })),
    }),
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`anchor ${res.status}`);
  const body = ResponseSchema.parse(await res.json());
  useDebug.getState().addCalls(body.calls);
  return body.results;
};

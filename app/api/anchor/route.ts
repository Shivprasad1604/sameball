/**
 * POST /api/anchor: AI anchoring for a batch of up to 10 chat messages.
 * Input validated with Zod and size-capped; per-IP rate limit; the API key
 * never leaves the server. Without a key (or on any failure) the labelled
 * rule-based fallback answers instead, so chat never stalls.
 */
import { NextResponse } from "next/server";
import { AnchorRequestSchema, anchorBatch, fallbackFor } from "@/lib/ai/anchor";
import { aiConfig } from "@/lib/ai/config";
import { fallbackMeta } from "@/lib/ai/llm";
import { TokenBucket, clientIp } from "@/lib/ai/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY = 16_000;
const bucket = new TokenBucket(30, 1);

export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > MAX_BODY) return NextResponse.json({ error: "too large" }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const parsed = AnchorRequestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid request" }, { status: 400 });
  const { messages } = parsed.data;

  const fallback = (reason: string) =>
    NextResponse.json({
      mode: "fallback",
      results: Object.fromEntries(messages.map((m) => [m.id, fallbackFor(m)])),
      calls: [fallbackMeta("anchor", reason)],
    });

  if (!aiConfig().live) return fallback("no API key");
  if (!bucket.take(clientIp(req))) return fallback("rate limited (demo protection)");

  const out = await anchorBatch(messages);
  return NextResponse.json({ mode: "live", ...out });
}

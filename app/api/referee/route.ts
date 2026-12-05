/**
 * POST /api/referee: Banter Referee verdict for one stat claim from the chat.
 * Same pattern as /api/anchor: Zod-validated, size-capped, per-IP rate limit,
 * key stays on the server, rule-based verdict when AI is off or fails.
 */
import { NextResponse } from "next/server";
import { RefereeRequestSchema, refereeClaim } from "@/lib/ai/referee";
import { aiConfig } from "@/lib/ai/config";
import { fallbackMeta } from "@/lib/ai/llm";
import { TokenBucket, clientIp } from "@/lib/ai/ratelimit";
import { verifyClaim } from "@/lib/referee/verify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bucket = new TokenBucket(15, 0.5);

export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 2_000) return NextResponse.json({ error: "too large" }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const parsed = RefereeRequestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid request" }, { status: 400 });
  const { claim } = parsed.data;

  const fallback = (reason: string) =>
    NextResponse.json({
      mode: "fallback",
      verdict: verifyClaim(claim),
      calls: [fallbackMeta("referee", reason)],
    });
  if (!aiConfig().live) return fallback("no API key");
  if (!bucket.take(clientIp(req))) return fallback("rate limited (demo protection)");

  const { verdict, meta } = await refereeClaim(claim);
  return NextResponse.json({ mode: "live", verdict, calls: [meta] });
}

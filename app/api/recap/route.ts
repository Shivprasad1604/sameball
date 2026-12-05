/**
 * POST /api/recap: AI catch-up for balls missed in a replace ad.
 * Answers `recap: null` whenever the template should be used instead
 * (no key, rate limited, AI failure or fact-guard failure).
 */
import { NextResponse } from "next/server";
import { RecapRequestSchema, generateRecap } from "@/lib/ai/recap";
import { aiConfig } from "@/lib/ai/config";
import { fallbackMeta } from "@/lib/ai/llm";
import { TokenBucket, clientIp } from "@/lib/ai/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bucket = new TokenBucket(10, 0.2);

export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 4000) return NextResponse.json({ error: "too large" }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const parsed = RecapRequestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid request" }, { status: 400 });

  if (!aiConfig().live)
    return NextResponse.json({
      mode: "fallback",
      recap: null,
      calls: [fallbackMeta("recap", "no API key")],
    });
  if (!bucket.take(clientIp(req)))
    return NextResponse.json({
      mode: "fallback",
      recap: null,
      calls: [fallbackMeta("recap", "rate limited (demo protection)")],
    });
  const out = await generateRecap(parsed.data);
  return NextResponse.json({ mode: "live", ...out });
}

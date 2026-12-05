/**
 * POST /api/stadium: DRS explainer card for one reviewed delivery.
 * Zod-validated, per-IP rate limit, key stays on the server; the data-built
 * card answers when AI is off or fails.
 */
import { NextResponse } from "next/server";
import { DrsRequestSchema, explainDrs } from "@/lib/ai/stadium";
import { aiConfig } from "@/lib/ai/config";
import { fallbackMeta } from "@/lib/ai/llm";
import { TokenBucket, clientIp } from "@/lib/ai/ratelimit";
import { ballById } from "@/lib/data";
import { drsCardFromData } from "@/lib/stadium/drs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bucket = new TokenBucket(10, 0.5);

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = JSON.parse((await req.text()).slice(0, 500));
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const parsed = DrsRequestSchema.safeParse(body);
  const d = parsed.success ? ballById.get(parsed.data.ballId) : undefined;
  if (!d?.review) return NextResponse.json({ error: "no review on that ball" }, { status: 400 });

  const fallback = (reason: string) =>
    NextResponse.json({
      mode: "fallback",
      card: drsCardFromData(d),
      calls: [fallbackMeta("drs", reason)],
    });
  if (!aiConfig().live) return fallback("no API key");
  if (!bucket.take(clientIp(req))) return fallback("rate limited (demo protection)");

  const out = await explainDrs(d.id);
  if (!out) return fallback("no review");
  return NextResponse.json({ mode: "live", card: out.card, calls: [out.meta] });
}

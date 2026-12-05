/** AI mode and model ids. Never exposes the key itself. */
import { NextResponse } from "next/server";
import { aiConfig } from "@/lib/ai/config";

export const dynamic = "force-dynamic";

export function GET() {
  const c = aiConfig();
  return NextResponse.json({
    mode: c.live ? "live" : "fallback",
    fastModel: c.fastModel,
    smartModel: c.smartModel,
  });
}

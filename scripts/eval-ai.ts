/**
 * npm run eval:ai — score anchoring against the hand-written labels for the
 * scripted chat: spoiler precision/recall, anchor accuracy, claim detection.
 * Always scores the rule-based fallback; with ANTHROPIC_API_KEY it also runs
 * the live model (raw, and with the rule-based safety net on top).
 * Targets: spoiler recall ≥ 0.95 live, ≥ 0.85 fallback.
 */
import "./env";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { z } from "zod";
import { scriptedChat, fanById } from "@/lib/data";
import { MessageLabelSchema } from "@/lib/data/schemas";
import { anchorBatch, fallbackFor, withSafetyNet, type AnchorInputMessage } from "@/lib/ai/anchor";
import { aiConfig } from "@/lib/ai/config";
import { evaluate, type EvalReport } from "@/lib/ai/evaluate";
import type { Annotation } from "@/lib/timeline/types";

const labels = z
  .object({ labels: z.array(MessageLabelSchema) })
  .parse(JSON.parse(readFileSync("data/scripted_chat.labels.json", "utf8"))).labels;

const inputs: AnchorInputMessage[] = scriptedChat.map((m) => ({
  id: m.id,
  text: m.text,
  writtenAt: m.writtenAt,
  authorDelay: fanById.get(m.authorId)!.delay,
}));

const toPreds = (r: Record<string, Annotation>) =>
  Object.entries(r).map(([id, a]) => ({ id, ...a }));

const pct = (n: number, w: number) => `${(n * 100).toFixed(1)}%`.padStart(w);
function row(name: string, r: EvalReport) {
  return `| ${name.padEnd(26)} | ${pct(r.spoilerPrecision, 9)} | ${pct(r.spoilerRecall, 9)} | ${pct(r.anchorAccuracy, 10)} | ${pct(r.claimDetectionRate, 6)} | ${pct(r.toxicRecall, 7)} |`;
}

async function main() {
  const rows: Array<[string, EvalReport]> = [];
  const fb = Object.fromEntries(inputs.map((m) => [m.id, fallbackFor(m)]));
  rows.push(["Fallback (rule-based)", evaluate(labels, toPreds(fb))]);

  const cfg = aiConfig();
  let usage = "";
  if (cfg.live) {
    const raw: Record<string, Annotation> = {};
    let latency = 0;
    let calls = 0;
    let tokensIn = 0;
    let tokensOut = 0;
    for (let i = 0; i < inputs.length; i += 10) {
      const out = await anchorBatch(inputs.slice(i, i + 10), { safetyNet: false });
      Object.assign(raw, out.results);
      for (const c of out.calls.filter((c) => c.model !== "cache")) {
        calls++;
        latency += c.latencyMs;
        tokensIn += c.inputTokens;
        tokensOut += c.outputTokens;
      }
      process.stdout.write(".");
    }
    console.log();
    const aiShare = Object.values(raw).filter((a) => a.source === "ai").length;
    const net = Object.fromEntries(
      inputs.map((m) => [
        m.id,
        raw[m.id].source === "ai" ? withSafetyNet(raw[m.id], m) : raw[m.id],
      ]),
    );
    rows.push([`Live AI (${cfg.fastModel})`, evaluate(labels, toPreds(raw))]);
    rows.push(["Live AI + safety net", evaluate(labels, toPreds(net))]);
    usage = `Live: ${aiShare}/${inputs.length} answered by the model, ${calls} calls, avg ${Math.round(latency / Math.max(1, calls))} ms/batch, ${tokensIn} in / ${tokensOut} out tokens.`;
  }

  // EVAL_URL=https://… scores a deployed site through its /api/anchor (the key
  // stays on the server). Its answers include the safety net, as fans get them.
  const url = process.env.EVAL_URL?.replace(/\/$/, "");
  if (url) {
    const got: Record<string, Annotation> = {};
    let model = "";
    let calls = 0;
    let latency = 0;
    for (let i = 0; i < inputs.length; i += 10) {
      const res = await fetch(`${url}/api/anchor`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: inputs.slice(i, i + 10) }),
      });
      const body = (await res.json()) as {
        results: Record<string, Annotation>;
        calls: { model: string; latencyMs: number; fallback: boolean }[];
      };
      Object.assign(got, body.results);
      for (const c of body.calls) {
        if (c.model !== "cache" && c.model !== "fallback") model = c.model;
        calls++;
        latency += c.latencyMs;
      }
      process.stdout.write(".");
      await new Promise((r) => setTimeout(r, 1500)); // stay inside the demo rate limit
    }
    console.log();
    const aiShare = Object.values(got).filter((a) => a.source === "ai").length;
    rows.push([`Live (${model || "?"}) + net`, evaluate(labels, toPreds(got))]);
    usage = `Deployed API: ${aiShare}/${inputs.length} answered by the model, ${calls} calls, avg ${Math.round(latency / Math.max(1, calls))} ms/batch.`;
  }

  const header = [
    `Anchoring eval over ${labels.length} labelled scripted messages`,
    "",
    "| Classifier                 | Spoiler P | Spoiler R | Anchor acc | Claims | Toxic R |",
    "|----------------------------|-----------|-----------|------------|--------|---------|",
  ];
  const lines = [...header, ...rows.map(([n, r]) => row(n, r))];
  console.log(lines.join("\n"));
  if (usage) console.log("\n" + usage);
  else
    console.log(
      "\n(No ANTHROPIC_API_KEY: live rows skipped. Set it in .env.local to score the model.)",
    );
  for (const [n, r] of rows) {
    if (r.missedSpoilers.length)
      console.log(`${n} missed spoilers: ${r.missedSpoilers.join(", ")}`);
  }
  const fbRecall = rows[0][1].spoilerRecall;
  const liveRecall = rows[2]?.[1].spoilerRecall;
  console.log(
    `\nTargets: fallback recall ≥ 0.85 → ${fbRecall >= 0.85 ? "PASS" : "FAIL"}` +
      (liveRecall !== undefined
        ? `; live recall ≥ 0.95 → ${liveRecall >= 0.95 ? "PASS" : "FAIL"}`
        : ""),
  );
  mkdirSync("data/generated", { recursive: true });
  writeFileSync(
    "data/generated/eval.json",
    JSON.stringify(
      {
        createdAt: new Date().toISOString(),
        usage,
        rows: rows.map(([name, r]) => ({ name, ...r })),
      },
      null,
      1,
    ) + "\n",
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

/**
 * npm run pregen — pre-generate AI output for the scripted demo so it plays
 * perfectly offline. With ANTHROPIC_API_KEY set, calls the real model; without
 * it, writes the rule-based fallback and marks `"generatedBy": "fallback"`.
 *
 * Outputs (in /data/generated): anchors.json, recaps.json, ears_en.json, ears_hi.json.
 */
import "./env";
import { writeFileSync, mkdirSync } from "node:fs";
import { scriptedChat, fanById, adBreaks, balls } from "@/lib/data";
import { generateRecap } from "@/lib/ai/recap";
import { recapKey, type RecapAi } from "@/lib/recap/schema";
import { generateEarsLine } from "@/lib/ai/ears";
import { templateEarsLine } from "@/lib/ears/template";
import type { EarsLine } from "@/lib/ears/schema";
import { match } from "@/lib/data";
import { anchorBatch, fallbackFor, type AnchorInputMessage } from "@/lib/ai/anchor";
import { aiConfig } from "@/lib/ai/config";
import type { Annotation } from "@/lib/timeline/types";

const OUT = "data/generated";
mkdirSync(OUT, { recursive: true });

const inputs: AnchorInputMessage[] = scriptedChat.map((m) => ({
  id: m.id,
  text: m.text,
  writtenAt: m.writtenAt,
  authorDelay: fanById.get(m.authorId)!.delay,
}));

async function anchors() {
  const cfg = aiConfig();
  const annotations: Record<string, Annotation> = {};
  let aiCount = 0;
  if (cfg.live) {
    console.log(`anchors: live (${cfg.fastModel}), ${inputs.length} messages in batches of 10`);
    for (let i = 0; i < inputs.length; i += 10) {
      const batch = inputs.slice(i, i + 10);
      const { results, calls } = await anchorBatch(batch);
      const c = calls[calls.length - 1];
      process.stdout.write(
        `  ${i + batch.length}/${inputs.length} ${c.fallback ? `fallback (${c.error})` : `${c.latencyMs}ms`}\n`,
      );
      Object.assign(annotations, results);
    }
    aiCount = Object.values(annotations).filter((a) => a.source === "ai").length;
  } else {
    console.log("anchors: no ANTHROPIC_API_KEY → rule-based fallback");
    for (const m of inputs) annotations[m.id] = fallbackFor(m);
  }
  const generatedBy = aiCount > inputs.length * 0.9 ? "ai" : "fallback";
  writeFileSync(
    `${OUT}/anchors.json`,
    JSON.stringify(
      {
        generatedBy,
        model: generatedBy === "ai" ? cfg.fastModel : null,
        createdAt: new Date().toISOString(),
        annotations,
      },
      null,
      1,
    ) + "\n",
  );
  console.log(
    `anchors.json written (generatedBy: ${generatedBy}, ai: ${aiCount}/${inputs.length})`,
  );
}

/** Recaps for every scripted replace ad, in English and Hindi. */
async function recaps() {
  const cfg = aiConfig();
  const out: Record<string, RecapAi> = {};
  const gaps = new Map<string, { ids: string[]; playhead: number }>();
  for (const list of Object.values(adBreaks.profiles)) {
    for (const ad of list) {
      if (ad.kind !== "replace") continue;
      const end = ad.startT + ad.durationSec;
      const ids = balls.filter((b) => b.t >= ad.startT && b.t < end).map((b) => b.id);
      if (ids.length) gaps.set(ids.join(","), { ids, playhead: end });
    }
  }
  let failed = 0;
  if (cfg.live) {
    for (const { ids, playhead } of gaps.values()) {
      for (const language of ["en", "hi"] as const) {
        const { recap, calls } = await generateRecap({
          missedBallIds: ids,
          playhead,
          language,
          reactions: [],
        });
        if (recap) out[recapKey(ids, language)] = recap;
        else failed++;
        console.log(
          `  recap ${ids.join(",")} [${language}]: ${recap ? "ok" : `template (${calls[0]?.error})`}`,
        );
      }
    }
  } else {
    console.log("recaps: no ANTHROPIC_API_KEY → the app uses its templates");
  }
  const generatedBy = cfg.live && failed === 0 && gaps.size > 0 ? "ai" : "fallback";
  writeFileSync(
    `${OUT}/recaps.json`,
    JSON.stringify(
      {
        generatedBy,
        model: generatedBy === "ai" ? cfg.fastModel : null,
        createdAt: new Date().toISOString(),
        recaps: out,
      },
      null,
      1,
    ) + "\n",
  );
  console.log(
    `recaps.json written (generatedBy: ${generatedBy}, ${Object.keys(out).length} recap(s))`,
  );
}

/** Ears On lines for every delivery, English and Hindi. */
async function ears() {
  const cfg = aiConfig();
  for (const language of ["en", "hi"] as const) {
    const lines: Record<string, EarsLine> = {};
    let ai = 0;
    for (const b of balls) {
      const result = !b.tags.includes("result")
        ? undefined
        : language === "hi"
          ? `मैच खत्म! ${match.result.winner === "IND" ? "भारत" : "ऑस्ट्रेलिया"} जीता.`
          : match.result.text;
      const r = cfg.live ? await generateEarsLine(b, language) : null;
      if (r?.line) ai++;
      lines[b.id] = r?.line ?? templateEarsLine(b, language, result);
    }
    const generatedBy = cfg.live && ai === balls.length ? "ai" : "fallback";
    writeFileSync(
      `${OUT}/ears_${language}.json`,
      JSON.stringify(
        {
          generatedBy,
          model: cfg.live ? cfg.fastModel : null,
          createdAt: new Date().toISOString(),
          language,
          lines,
        },
        null,
        1,
      ) + "\n",
    );
    console.log(`ears_${language}.json written (AI lines: ${ai}/${balls.length})`);
  }
}

anchors()
  .then(recaps)
  .then(ears)
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });

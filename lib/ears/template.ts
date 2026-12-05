/**
 * Template Ears On lines, built only from the structured ball data
 * (the fallback when there is no AI line). Calm, plain, no emojis.
 */
import type { Delivery } from "@/lib/data/schemas";
import type { EarsLine } from "./schema";

export type EarsLang = "en" | "hi";

const last = (n: string) => n.split(/\s+/).slice(-1)[0];

const LENGTH = {
  en: { yorker: "Yorker", full: "Full", good: "Good length", short: "Short", bouncer: "Bouncer" },
  hi: { yorker: "यॉर्कर", full: "फुल गेंद", good: "गुड लेंथ", short: "छोटी गेंद", bouncer: "बाउंसर" },
} as const;
const LINE = {
  en: {
    off: "on off stump",
    middle: "on middle",
    leg: "on the pads",
    wide_off: "wide of off",
    wide_leg: "down leg",
  },
  hi: {
    off: "ऑफ स्टंप पर",
    middle: "मिडल पर",
    leg: "पैड्स पर",
    wide_off: "ऑफ के बाहर",
    wide_leg: "लेग के बाहर",
  },
} as const;

export function isHighPriority(b: Delivery) {
  return b.tags.some((t) => ["wicket", "six", "review", "last_over", "result"].includes(t));
}

export function templateEarsLine(b: Delivery, lang: EarsLang, resultText?: string): EarsLine {
  const hi = lang === "hi";
  const bat = last(b.striker);
  const bowl = last(b.bowler);
  const s: string[] = [];
  s.push(hi ? `${bowl} से ${bat}.` : `${bowl} to ${bat}.`);
  s.push(`${LENGTH[lang][b.delivery.length]} ${LINE[lang][b.delivery.line]}.`);
  if (b.extras?.type === "wide") s.push(hi ? "वाइड." : "Wide.");
  if (b.wicket) {
    const out = last(b.wicket.batter);
    if (b.wicket.kind === "lbw")
      s.push(
        hi
          ? `पैड पर लगी. आउट, एल बी डब्ल्यू! ${out} आउट.`
          : `Struck on the pad. Out, L B W! ${out} has to go.`,
      );
    else if (b.wicket.kind === "caught")
      s.push(
        hi
          ? `कैच! ${out} आउट.`
          : `Caught${b.wicket.fielder ? ` by ${last(b.wicket.fielder)}` : ""}! ${out} is out.`,
      );
    else if (b.wicket.kind === "runout")
      s.push(hi ? `रन आउट! ${out} आउट.` : `Run out! ${out} is gone.`);
    else s.push(hi ? `आउट! ${out}.` : `Out! ${out}.`);
    if (b.review)
      s.push(
        hi
          ? `रिव्यू: फैसला ${b.review.outcome === "upheld" ? "बरकरार" : "बदला"}.`
          : `Review: decision ${b.review.outcome}.`,
      );
  }
  if (b.tags.includes("dropped_catch"))
    s.push(hi ? `कैच छूटा! ${bat} बच गए.` : `Dropped! ${bat} survives.`);
  if (b.tags.includes("six")) s.push(hi ? "छक्का!" : "Six! Over the ropes.");
  else if (b.tags.includes("boundary")) s.push(hi ? "चौका!" : "Four!");
  else if (!b.wicket && b.extras?.type !== "wide") {
    if (b.runs === 0) s.push(hi ? "कोई रन नहीं." : "No run.");
    else s.push(hi ? `${b.runs} रन.` : `${b.runs} run${b.runs === 1 ? "" : "s"}.`);
  }
  if (b.tags.includes("milestone")) s.push(hi ? `${bat} का अर्धशतक!` : `Fifty for ${bat}!`);
  s.push(
    hi
      ? `भारत ${b.scoreAfter.runs} पर ${b.scoreAfter.wickets}.`
      : `India ${b.scoreAfter.runs} for ${b.scoreAfter.wickets}.`,
  );
  if (b.tags.includes("result") && resultText) s.push(resultText);
  return { line: s.join(" "), priority: isHighPriority(b) ? "high" : "normal" };
}

/** Ears On lines for the browser: pre-generated (AI or template), else the template. */
import earsEn from "@/data/generated/ears_en.json";
import earsHi from "@/data/generated/ears_hi.json";
import { ballById, match } from "@/lib/data";
import { EarsFileSchema, type EarsLine } from "./schema";
import { templateEarsLine, type EarsLang } from "./template";

const files = { en: EarsFileSchema.parse(earsEn), hi: EarsFileSchema.parse(earsHi) };

export function earsLine(ballId: string, lang: EarsLang): EarsLine | null {
  const pre = files[lang].lines[ballId];
  if (pre) return pre;
  const b = ballById.get(ballId);
  return b
    ? templateEarsLine(b, lang, b.tags.includes("result") ? match.result.text : undefined)
    : null;
}

export const earsSource = (lang: EarsLang) => files[lang].generatedBy;

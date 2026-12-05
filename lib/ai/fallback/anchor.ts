/**
 * Rule-based anchoring: the fallback when there is no API key or an AI call fails.
 *
 * A weighted English + Hinglish + Devanagari + emoji lexicon maps the message to
 * a ball event category. The anchor is the latest ball the author could have seen
 * whose tags match. Predictions about the future are general, never spoilers.
 * When it smells like a spoiler but we can't place it, we say so with low
 * confidence; the timeline engine then holds it safely (rule 3).
 */
import type { Annotation, Emotion } from "@/lib/timeline/types";
import { filterProfanity } from "@/lib/profanity";

export interface FallbackBall {
  id: string;
  t: number;
  tags: readonly string[];
  wicketKind?: string | null;
}

export interface FallbackInput {
  text: string;
  writtenAt: number;
  authorDelay: number;
}

type Category =
  "wicket" | "lbw" | "runout" | "six" | "four" | "drop" | "milestone" | "win" | "dot" | "single";

/** Lower-case and squash repeated letters ("OUTTTT" → "outt", "SIXXXX" → "sixx"). */
export function normalise(text: string): string {
  return text.toLowerCase().replace(/(\p{L})\1{2,}/gu, "$1$1");
}

const LEX: Record<Category, RegExp[]> = {
  lbw: [
    /\blbw\b/,
    /\breview/,
    /\bumpire\b/,
    /\bplumb\b/,
    /umpire ne de diya/,
    /umpire'?s call/,
    /\breview\b.*\b(gaya|wasted|lost)\b/,
    /\breview bhi gaya\b/,
    /drs ne bhi/,
    /clipping (leg|off)/,
    /\bstruck on the pad\b/,
  ],
  runout: [/\brun ?out\b/, /direct hit/, /second run/, /suicide run/, /bhaag/, /\bnon-striker/],
  wicket: [
    /\bout+\b/,
    /\bgaya\b/,
    /\bgone\b/,
    /\bwicket\b/,
    /\brip\b/,
    /chalo ghar/,
    /\bkhatam\b/,
    /it'?s over\b/,
    /that'?s that/,
    /🫡/u,
    /🦆/u,
    /\bsee ya\b/,
    /\bget in\b/,
    /match palat/,
    /\bcaught\b/,
    /\bbowled\b/,
    /आउट/u,
    /गया/u,
    /ये क्या हो गया/u,
  ],
  six: [
    /\bsix+(es)?\b/,
    /chhakk?a/,
    /छक्का/u,
    /out of the ground/,
    /into the stands/,
    /\bboom\b/,
    /maar diya/,
    /🚀/u,
    /gone miles/,
    /what a hit/,
    /landed .* rows/,
  ],
  four: [/\bfour+\b/, /chauk?a/, /चौका/u, /\bshot!/, /cracking drive/, /\bbeauty\b/, /\btiming\b/],
  drop: [
    /\bdrop(ped|s)?\b/,
    /what are you doing/,
    /chhod diya/,
    /🤡/u,
    /butterfingers/,
    /🧈/u,
    /\blucky\b/,
    /catches win/,
  ],
  milestone: [/\bfifty\b/, /\b50\*?\b/, /pachaas/, /bat raise/, /\bcentury\b/, /what a knock/],
  win: [
    /\bwon\b/,
    /\bwin+\b/,
    /jeet/,
    /जीत/u,
    /🏆/u,
    /what a finish/,
    /unreal scenes/,
    /\bgutted\b/,
    /well played/,
    /can'?t believe it/,
    /i'?m crying/,
  ],
  dot: [
    /\bdot\b/,
    /\bbeaten\b/,
    /great ball/,
    /\bno run\b/,
    /good yorker/,
    /pressure building/,
    /\btight\b/,
  ],
  single: [/\bsingle\b/, /\brotat/, /one more run/, /\bwide\b/, /extra run/, /sensible cricket/],
};

/** Each category's matching ball tags. */
const CATEGORY_TAGS: Record<Category, (b: FallbackBall) => boolean> = {
  lbw: (b) => b.wicketKind === "lbw" || b.tags.includes("review"),
  runout: (b) => b.wicketKind === "runout",
  wicket: (b) => b.tags.includes("wicket"),
  six: (b) => b.tags.includes("six"),
  four: (b) => b.tags.includes("boundary"),
  drop: (b) => b.tags.includes("dropped_catch"),
  milestone: (b) => b.tags.includes("milestone"),
  win: (b) => b.tags.includes("result"),
  dot: (b) => b.tags.includes("dot"),
  single: (b) => b.tags.includes("single") || b.tags.includes("extra"),
};

const SPOILER_CATS: ReadonlySet<Category> = new Set([
  "wicket",
  "lbw",
  "runout",
  "six",
  "four",
  "drop",
  "milestone",
  "win",
]);

// Talk about the future. Strong markers make even event words general ("next ball six pakka").
const FUTURE_STRONG = [
  /\bnext (ball|over)\b/,
  /\bpakka\b/,
  /\bchahiye\b/,
  /\bneeds?\b/,
  /\bwill\b/,
  /\bhoga\b/,
  /\bif\b/,
  /\breckon\b/,
  /\bgoing to\b/,
  /\bgonna\b/,
  /\bhope\b/,
  /\bdhyan se\b/,
  /ेगा|ेगी|ेंगे/u,
];
// Weak markers only make otherwise eventless chat general ("please", questions).
const FUTURE_WEAK = [
  /\bplease\b/,
  /\bwatch\b/,
  /\bc'?mon\b/,
  /\bwhen\b/,
  /\bkitn/,
  /कितनी/u,
  /\?$/,
];
// Talk about an earlier ball.
const PAST_REF = [
  /\bearlier\b/,
  /\bstill not over\b/,
  /\bthat (lbw|drop|six|catch|review)\b/,
  /\bwill cost\b/,
  /\bstory of\b/,
];
// Generic despair/excitement that hints something just happened.
const HINT = [
  /\bugh\b/,
  /not the length/,
  /\bno+\b/,
  /😭/u,
  /💔/u,
  /😱/u,
  /\bnahi+\b/,
  /\bwhy\b/,
  /🔥{2,}/u,
  /\bwhat a\b/,
  /\bunbelievable\b/,
];

const EMOTION: Array<[Emotion, RegExp]> = [
  ["anger", /🤬|\bidiot|\bcrap\b|\bbloody\b|😤|\bsaala\b/u],
  ["humour", /😂|🤡|\blol\b|🦆|😎|\bhaha/u],
  ["despair", /😭|💔|\bgaya\b|\brip\b|\bno+\b|\bgutted\b|chalo ghar|khatam|\bnahi/u],
  ["joy", /🔥|💪|🏆|\bwon\b|jeet|\bbeauty\b|😍|🙌|👑|🚀|\bget in\b|\bwhat a\b/u],
  ["tension", /😬|\bheart\b|can'?t watch|\bplease\b|\bpressure\b|\bnervous|\btension\b|begging/u],
];

const IND_RE = /🇮🇳|\bindia\b|\bjeet|भारत|\bhardik\b|\bkohli\b|\bjadeja\b|\bwe won\b/u;
const AUS_RE = /🇦🇺|\baussies?\b|\bget in\b|\bmate\b|\bstarc\b|\bcummins\b|\bpat\b/u;

// ---------------------------------------------------------------- claims
const PLAYER_RE =
  /\b(kohli|virat|hardik|pandya|jadeja|jaddu|axar|kuldeep|starc|cummins|hazlewood|zampa|maxwell|maxi|head)\b/;
const STAT_RE =
  /\b(strike ?rate|economy|averages?|fift(y|ies)|50s|wickets?|runs|catch(es)?|dropped|lbw|played|sixes|t20is?|chases?|death)\b/;
const CLAIM_VERB_RE =
  /\b(has|have|is|are|was|averages?|gets|got|played|scored|dropped|taken|takes|hit|hits|always|never)\b|'s\b/;
const OPINION_RE = /\b(overrated|underrated|worst|rubbish|useless|choker|legend|goat)\b/;

export function detectClaim(text: string): string | null {
  const n = text.toLowerCase();
  if (!PLAYER_RE.test(n) || !CLAIM_VERB_RE.test(n)) return null;
  const hasStat = STAT_RE.test(n);
  const hasNumber = /\d/.test(n);
  if (!hasStat && !(hasNumber && /\b(times|matches|runs)\b/.test(n))) return null;
  if (OPINION_RE.test(n) && !hasNumber && !hasStat) return null;
  return text.trim().replace(/\s+/g, " ").slice(0, 160);
}

// ---------------------------------------------------------------- main
function matchCategories(n: string): Category[] {
  return (Object.keys(LEX) as Category[]).filter((c) => LEX[c].some((re) => re.test(n)));
}

function intensityOf(text: string): number {
  const letters = text.replace(/[^\p{L}]/gu, "");
  const caps = letters.length ? letters.replace(/[^\p{Lu}]/gu, "").length / letters.length : 0;
  const bangs = (text.match(/!/g) ?? []).length;
  const emojis = (text.match(/\p{Extended_Pictographic}/gu) ?? []).length;
  const stretched = /(\p{L})\1{2,}/u.test(text) ? 0.25 : 0;
  return Math.min(
    1,
    0.2 + caps * 0.4 + Math.min(bangs, 3) * 0.1 + Math.min(emojis, 3) * 0.1 + stretched,
  );
}

export function fallbackAnnotate(input: FallbackInput, balls: readonly FallbackBall[]): Annotation {
  const n = normalise(input.text);
  const authorP = input.writtenAt - input.authorDelay;
  const seen = balls.filter((b) => b.t <= authorP).sort((a, b) => a.t - b.t);
  const latest = seen[seen.length - 1];

  const emotion: Emotion = EMOTION.find(([, re]) => re.test(n))?.[0] ?? "neutral";
  const team: Annotation["team"] = IND_RE.test(n) ? "IND" : AUS_RE.test(n) ? "AUS" : "none";
  const intensity = intensityOf(input.text);
  const claim = detectClaim(input.text);
  const toxic = filterProfanity(input.text).abusive;
  const base = { emotion, team, intensity, claim, toxic, source: "fallback" as const };

  const cats = matchCategories(n);
  const isFuture = FUTURE_STRONG.some((re) => re.test(n));
  const isWeakFuture = FUTURE_WEAK.some((re) => re.test(n));
  const isPastRef = PAST_REF.some((re) => re.test(n));

  // Claims and future talk are general chat.
  if (claim && !isPastRef)
    return { ...base, anchorBallId: null, isSpoiler: false, confidence: 0.75 };
  if (isFuture && !isPastRef)
    return { ...base, anchorBallId: null, isSpoiler: false, confidence: 0.7 };

  if (cats.length === 0) {
    if (isWeakFuture) return { ...base, anchorBallId: null, isSpoiler: false, confidence: 0.65 };
    if (HINT.some((re) => re.test(n)) && latest) {
      // Sounds like a reaction to something; we can't tell what → unsure, hold safely.
      return { ...base, anchorBallId: latest.id, isSpoiler: true, confidence: 0.45 };
    }
    return { ...base, anchorBallId: null, isSpoiler: false, confidence: 0.6 };
  }

  // Most specific category first.
  const order: Category[] = [
    "win",
    "lbw",
    "runout",
    "drop",
    "milestone",
    "six",
    "wicket",
    "four",
    "dot",
    "single",
  ];
  const cat = order.find((c) => cats.includes(c))!;
  const spoiler = cats.some((c) => SPOILER_CATS.has(c));
  const match = [...seen].reverse().find(CATEGORY_TAGS[cat]);

  if (!match) {
    // An event word without a matching ball the author could see.
    return { ...base, anchorBallId: latest?.id ?? null, isSpoiler: spoiler, confidence: 0.4 };
  }
  // How recent is the matching ball for the author?
  const recentIdx = seen.length - 1 - seen.lastIndexOf(match);
  const confidence = recentIdx <= 1 ? 0.8 : isPastRef ? 0.7 : 0.55;
  return { ...base, anchorBallId: match.id, isSpoiler: spoiler, confidence };
}

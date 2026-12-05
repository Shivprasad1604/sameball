/**
 * Fact guard (spec §9). Every AI sentence shown to a fan passes through here:
 *  1. every number must exist in the input data (digits, English words,
 *     Hindi words and Devanagari digits are all understood);
 *  2. every person named must be in the squads or the fan list;
 *  3. every ball id mentioned must be in the input;
 *  4. no ball after the viewer's playhead may be mentioned.
 * On failure the caller uses its template fallback (or UNVERIFIABLE).
 */

export interface GuardContext {
  /** Numbers present in the input data. */
  numbers: Iterable<number>;
  /** Ball ids present in the input. */
  ballIds: Iterable<string>;
  /** Lower-case known names (full names and their parts). */
  names: ReadonlySet<string>;
  /** Ground time of every ball id the guard may see mentioned, for rule 4. */
  ballT?: ReadonlyMap<string, number>;
  /** The viewer's playhead (content time): balls after it must not be mentioned. */
  playhead?: number;
  /** Also read Roman-script Hindi number words ("teen", "chhakka" is not a number). */
  hinglish?: boolean;
}

export interface GuardResult {
  ok: boolean;
  problems: string[];
}

// ---------------------------------------------------------------- numbers
const EN_UNITS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};
const EN_TENS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};
const HI_DEV: Record<string, number> = {
  शून्य: 0,
  एक: 1,
  दो: 2,
  तीन: 3,
  चार: 4,
  पांच: 5,
  पाँच: 5,
  छह: 6,
  छः: 6,
  सात: 7,
  आठ: 8,
  नौ: 9,
  दस: 10,
  ग्यारह: 11,
  बारह: 12,
  तेरह: 13,
  चौदह: 14,
  पंद्रह: 15,
  सोलह: 16,
  सत्रह: 17,
  अठारह: 18,
  उन्नीस: 19,
  बीस: 20,
  तीस: 30,
  चालीस: 40,
  पचास: 50,
  साठ: 60,
  सत्तर: 70,
  अस्सी: 80,
  नब्बे: 90,
};
const HI_ROMAN: Record<string, number> = {
  ek: 1,
  teen: 3,
  chaar: 4,
  paanch: 5,
  saat: 7,
  aath: 8,
  nau: 9,
  das: 10,
  gyarah: 11,
  barah: 12,
  terah: 13,
  chaudah: 14,
  pandrah: 15,
  solah: 16,
  satrah: 17,
  atharah: 18,
  unnis: 19,
  bees: 20,
  tees: 30,
  chalis: 40,
  pachaas: 50,
  saath: 60,
  sattar: 70,
  assi: 80,
};

const SHOT_PREFIX = new Set([
  "a",
  "another",
  "the",
  "huge",
  "big",
  "massive",
  "maximum",
  "first",
  "second",
  "back",
]);

const DEV_DIGITS = "०१२३४५६७८९";
const toAsciiDigits = (s: string) => s.replace(/[०-९]/g, (d) => String(DEV_DIGITS.indexOf(d)));

/** A mentioned number, or a ball-id-shaped decimal like "16.3". */
type Mention = { kind: "number"; value: number; raw: string } | { kind: "ball"; id: string };

export function extractNumbers(text: string, hinglish = false): Mention[] {
  const out: Mention[] = [];
  const ascii = toAsciiDigits(text);
  // Digits (and ball ids such as 16.3, 18.5wd).
  for (const m of ascii.matchAll(/\d+(?:\.\d+)?(?:wd|nb)?/g)) {
    const raw = m[0];
    if (/^\d{1,2}\.[0-6](wd|nb)?$/.test(raw)) out.push({ kind: "ball", id: raw });
    else out.push({ kind: "number", value: Number(raw.replace(/(wd|nb)$/, "")), raw });
  }
  // Spoken English: "one hundred and fifty-one", "forty seven".
  const words = text
    .toLowerCase()
    .split(/[^a-zऀ-ॿ]+/u)
    .filter(Boolean);
  let acc: number | null = null;
  let cur = 0;
  let raw: string[] = [];
  const flush = () => {
    if (acc !== null) out.push({ kind: "number", value: acc + cur, raw: raw.join(" ") });
    acc = null;
    cur = 0;
    raw = [];
  };
  let prev = "";
  for (const w of words) {
    // "a six", "another four": the shot, not a number.
    const isShot = (w === "four" || w === "six") && acc === null && SHOT_PREFIX.has(prev);
    prev = w;
    if (!isShot && (w in EN_UNITS || w in EN_TENS)) {
      acc ??= 0;
      cur += EN_UNITS[w] ?? EN_TENS[w];
      raw.push(w);
    } else if (w === "hundred" && acc !== null) {
      cur = (cur || 1) * 100;
      raw.push(w);
    } else if (w === "thousand" && acc !== null) {
      acc += (cur || 1) * 1000;
      cur = 0;
      raw.push(w);
    } else if (w === "and" && acc !== null) {
      raw.push(w);
    } else {
      flush();
      if (w in HI_DEV) out.push({ kind: "number", value: HI_DEV[w], raw: w });
      else if (hinglish && w in HI_ROMAN) out.push({ kind: "number", value: HI_ROMAN[w], raw: w });
    }
  }
  flush();
  return out;
}

// ---------------------------------------------------------------- names
/** Capitalised words that are not people. */
const NOT_PEOPLE = new Set([
  "india",
  "australia",
  "indian",
  "australian",
  "aussie",
  "aussies",
  "ind",
  "aus",
  "drs",
  "lbw",
  "dls",
  "t20",
  "t20i",
  "ipl",
  "odi",
  "test",
  "umpire",
  "umpire's",
  "third",
  "review",
  "hawk",
  "ultraedge",
  "snicko",
  "ball",
  "tracking",
  "over",
  "overs",
  "powerplay",
  "strategic",
  "timeout",
  "same",
  "gilli",
  "ears",
  "on",
  "stadium",
  "mode",
  "pulse",
  "visual",
  "referee",
  "banter",
  "the",
  "a",
  "an",
  "and",
  "but",
  "he",
  "she",
  "they",
  "it",
  "his",
  "her",
  "their",
  "what",
  "that",
  "this",
  "now",
  "next",
  "last",
  "four",
  "six",
  "out",
  "not",
  "no",
  "yes",
  "wicket",
  "boundary",
  "single",
  "dot",
  "full",
  "short",
  "good",
  "length",
  "yorker",
  "bouncer",
  "fast",
  "spin",
  "off",
  "leg",
  "middle",
  "stump",
  "stumps",
  "caught",
  "bowled",
  "run",
  "runs",
  "chase",
  "target",
  "need",
  "needs",
  "required",
  "rate",
  "score",
  "scores",
  "innings",
  "match",
  "game",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
  "hindi",
  "english",
  "india's",
  "australia's",
  "fifty",
  "century",
  "milestone",
  "result",
  "win",
  "wins",
  "call",
  "impact",
  "pitching",
  "line",
  "hitting",
  "missing",
  "wickets",
  "edge",
  "spike",
  "decision",
  "upheld",
  "overturned",
  "original",
  "struck",
  "down",
  "deep",
  "long",
  "point",
  "cover",
  "square",
  "fine",
  "mid",
  "slip",
  "gully",
  "keeper",
  "bowler",
  "batter",
  "captain",
  "dropped",
  "catch",
  "fours",
  "sixes",
  "extra",
  "wide",
  "no-ball",
  "free",
  "hit",
  "maiden",
]);

/** Well-known cricketers who are NOT in the demo squads must never appear. */
const FAMOUS = [
  "dhoni",
  "tendulkar",
  "rohit",
  "bumrah",
  "warner",
  "labuschagne",
  "siraj",
  "shami",
  "rahul",
  "pant",
  "gill",
  "jaiswal",
  "ashwin",
  "chahal",
  "smith",
  "finch",
  "lyon",
  "carey",
  "inglis",
  "marsh",
  "stoinis",
  "ponting",
  "gilchrist",
  "warne",
  "dravid",
  "ganguly",
  "sehwag",
  "yuvraj",
];

function findUnknownPeople(text: string, names: ReadonlySet<string>): string[] {
  const bad = new Set<string>();
  const lower = text.toLowerCase();
  for (const f of FAMOUS) {
    if (!names.has(f) && new RegExp(`\\b${f}\\b`).test(lower)) bad.add(f);
  }
  // Title-case words that are not at the start of a sentence.
  const sentences = text.split(/(?<=[.!?…])\s+|\n+/);
  for (const s of sentences) {
    const tokens = s.split(/\s+/).filter(Boolean);
    tokens.forEach((tok, i) => {
      const w = tok.replace(/^[^\p{L}]+|[^\p{L}']+$/gu, "");
      if (i === 0 || w.length < 3 || !/^\p{Lu}\p{Ll}/u.test(w)) return;
      const lw = w.toLowerCase().replace(/'s$/, "");
      if (names.has(lw) || NOT_PEOPLE.has(lw)) return;
      bad.add(w);
    });
  }
  return [...bad];
}

// ---------------------------------------------------------------- guard
export function factGuard(text: string, ctx: GuardContext): GuardResult {
  const problems: string[] = [];
  // 0 and 1 are too common in plain speech ("that one", "no one") to police.
  const nums = new Set([0, 1, ...ctx.numbers]);
  const ids = new Set(ctx.ballIds);
  for (const m of extractNumbers(text, ctx.hinglish)) {
    if (m.kind === "ball") {
      if (!ids.has(m.id) && !nums.has(Number(m.id))) problems.push(`unknown ball ${m.id}`);
      else if (
        ctx.playhead !== undefined &&
        ctx.ballT?.has(m.id) &&
        ctx.ballT.get(m.id)! > ctx.playhead
      )
        problems.push(`ball ${m.id} is after the playhead`);
    } else if (!nums.has(m.value)) {
      problems.push(`number ${m.raw} not in input`);
    }
  }
  for (const p of findUnknownPeople(text, ctx.names)) problems.push(`unknown person ${p}`);
  return { ok: problems.length === 0, problems };
}

/** Collect every number appearing anywhere in a JSON-like input (for GuardContext.numbers). */
export function numbersIn(value: unknown, out = new Set<number>()): Set<number> {
  if (typeof value === "number") {
    out.add(value);
  } else if (typeof value === "string") {
    for (const m of extractNumbers(value)) {
      if (m.kind === "number") out.add(m.value);
      else out.add(Number(m.id.replace(/(wd|nb)$/, "")));
    }
  } else if (Array.isArray(value)) {
    value.forEach((v) => numbersIn(v, out));
  } else if (value && typeof value === "object") {
    Object.values(value).forEach((v) => numbersIn(v, out));
  }
  return out;
}

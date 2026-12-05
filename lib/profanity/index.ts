/**
 * Tiny profanity filter (English + Hindi/Hinglish slang). No LLM needed.
 * Masks offending words with 🤐 and reports whether the text looked abusive.
 */

// Kept short on purpose; extend as needed. Word stems are matched at word starts.
const WORDS = [
  "idiot",
  "stupid",
  "crap",
  "bloody",
  "bastard",
  "damn",
  "shit",
  "fuck",
  "f\\*+",
  "wtf",
  "saala",
  "sala",
  "kutta",
  "kutte",
  "kamina",
  "kamine",
  "chutiya",
  "bc",
  "mc",
  "harami",
];

const WORD_RE = new RegExp(`(^|[^\\p{L}])(${WORDS.join("|")})([\\p{L}]*)`, "giu");
const ATTACK_RE = /\b(shut up|nobody asked|get lost|you (idiot|moron|loser)|bunch of idiots)\b/i;

export interface ProfanityResult {
  text: string;
  masked: boolean;
  abusive: boolean;
}

export function filterProfanity(input: string): ProfanityResult {
  let masked = false;
  const text = input.replace(WORD_RE, (_m, pre: string) => {
    masked = true;
    return `${pre}🤐`;
  });
  return { text, masked, abusive: masked || ATTACK_RE.test(input) };
}

/** Display-safe chat text: profanity masked, links disabled, long text truncated. */
import { filterProfanity } from "@/lib/profanity";

export const MAX_SHOWN = 280;
export const MAX_SEND = 500;

const URL_RE = /\b((https?:\/\/|www\.)\S+|\S+\.(com|in|net|org|io|ly|co)(\/\S*)?)/gi;

export interface Formatted {
  text: string;
  truncated: boolean;
  full: string;
  hadLink: boolean;
  masked: boolean;
}

export function formatChat(raw: string): Formatted {
  const trimmed = raw.replace(/\s+/g, " ").trim();
  let hadLink = false;
  const noLinks = trimmed.replace(URL_RE, () => {
    hadLink = true;
    return "[link removed]";
  });
  const { text: clean, masked } = filterProfanity(noLinks);
  const chars = [...clean];
  const truncated = chars.length > MAX_SHOWN;
  return {
    text: truncated ? chars.slice(0, MAX_SHOWN).join("") + "…" : clean,
    truncated,
    full: clean,
    hadLink,
    masked,
  };
}

/** Is a draft sendable? Empty / whitespace-only drafts are not. */
export function canSend(draft: string): boolean {
  const t = draft.trim();
  return t.length > 0 && [...t].length <= MAX_SEND;
}

const palette = ["#C6FF3D", "#FF3DA5", "#3D7BFF", "#FFD43D", "#FF8A3D", "#2FBF71", "#B38CFF"];
export function avatarColor(seed: string): string {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return palette[h % palette.length];
}
export function tiltFor(id: string): number {
  let h = 0;
  for (const c of id) h = (h * 17 + c.charCodeAt(0)) >>> 0;
  return ((h % 31) - 15) / 10; // −1.5° … 1.5°
}

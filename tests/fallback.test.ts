import { describe, expect, it } from "vitest";
import { fallbackAnnotate, detectClaim, normalise } from "@/lib/ai/fallback/anchor";
import { filterProfanity } from "@/lib/profanity";
import { evaluate } from "@/lib/ai/evaluate";
import { balls, fanById, scriptedChat } from "@/lib/data";
import labelsJson from "@/data/scripted_chat.labels.json";

const fb = balls.map((b) => ({
  id: b.id,
  t: b.t,
  tags: b.tags,
  wicketKind: b.wicket?.kind ?? null,
}));
const at = (text: string, writtenAt = 260, authorDelay = 0) =>
  fallbackAnnotate({ text, writtenAt, authorDelay }, fb);

describe("fallback classifier", () => {
  it("normalises stretched words", () => {
    expect(normalise("OUTTTTT")).toBe("outt");
    expect(normalise("SIXXXX")).toBe("sixx");
  });

  it.each([
    "OUTTTT",
    "gaya 😭",
    "plumb tha",
    "🦆",
    "RIP",
    "chalo ghar",
    "it's over boys",
    "umpire ne de diya",
    "well that's that then",
    "🫡",
    "आउट 😭",
  ])("'%s' is a spoiler anchored to the LBW", (text) => {
    const a = at(text);
    expect(a.isSpoiler).toBe(true);
    expect(a.anchorBallId).toBe("16.3");
  });

  it("predictions are not spoilers", () => {
    expect(at("next ball six pakka").isSpoiler).toBe(false);
    expect(at("Bas ek six chahiye yaar").isSpoiler).toBe(false);
    expect(at("need a wicket here Aussies").isSpoiler).toBe(false);
    expect(at("भारत जीतेगा आज 🇮🇳").isSpoiler).toBe(false);
  });

  it("older-ball references anchor to that ball", () => {
    const a = at("that LBW earlier was plumb tbh", 600, 9);
    expect(a.anchorBallId).toBe("16.3");
    expect(a.isSpoiler).toBe(true);
  });

  it("'for' is not 'four'", () => {
    expect(at("this one is for you mom").isSpoiler).toBe(false);
  });

  it("an event word with nothing to anchor is a low-confidence spoiler", () => {
    const a = at("SIXXXX", 30, 0); // no six has happened yet
    expect(a.isSpoiler).toBe(true);
    expect(a.confidence).toBeLessThan(0.6);
  });

  it("detects claims but not opinions", () => {
    expect(detectClaim("Hardik's strike rate in chases is above 150")).not.toBeNull();
    expect(detectClaim("Kohli gets out LBW all the time, 6 times this year")).not.toBeNull();
    expect(detectClaim("Hardik is overrated, always has been")).toBeNull();
    expect(detectClaim("worst captaincy I've seen in years")).toBeNull();
    expect(detectClaim("Hardik 50* 👑")).toBeNull();
  });

  it("meets the fallback spoiler-recall target (≥ 0.85) on the scripted chat", () => {
    const preds = scriptedChat.map((m) => {
      const a = fallbackAnnotate(
        { text: m.text, writtenAt: m.writtenAt, authorDelay: fanById.get(m.authorId)!.delay },
        fb,
      );
      return { id: m.id, ...a };
    });
    const r = evaluate(labelsJson.labels, preds);
    if (r.spoilerRecall < 0.85) {
      console.log(r.missedSpoilers.map((id) => scriptedChat.find((m) => m.id === id)!.text));
    }
    expect(r.spoilerRecall).toBeGreaterThanOrEqual(0.85);
    expect(r.claimDetectionRate).toBeGreaterThanOrEqual(0.8);
    expect(r.toxicRecall).toBe(1);
  });
});

describe("profanity filter", () => {
  it("masks English and Hindi slang", () => {
    expect(filterProfanity("you idiot").text).toBe("you 🤐");
    expect(filterProfanity("saala umpire").text).toBe("🤐 umpire");
    expect(filterProfanity("this is crap mate").masked).toBe(true);
  });
  it("leaves clean text alone (no Scunthorpe problem on common words)", () => {
    const r = filterProfanity("class shot, assess the pitch, scrape a single");
    expect(r.masked).toBe(false);
    expect(r.text).toBe("class shot, assess the pitch, scrape a single");
  });
  it("flags personal attacks without swear words", () => {
    expect(filterProfanity("shut up, nobody asked").abusive).toBe(true);
  });
});

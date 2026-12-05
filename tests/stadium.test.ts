import { describe, expect, it } from "vitest";
import { ballById, match } from "@/lib/data";
import { drsCardFromData } from "@/lib/stadium/drs";
import { stadiumFeed, reviewDecidedAt } from "@/lib/stadium/feed";
import { hapticFor } from "@/lib/haptics";

describe("Stadium Mode", () => {
  it("explains the 16.3 LBW review from the ball-tracking data", () => {
    const card = drsCardFromData(ballById.get("16.3")!);
    expect(card.verdictLine).toMatch(/^OUT: the on-field call stays/);
    expect(card.steps.map((s) => `${s.label} ${s.icon}`)).toEqual([
      "Pitched ✅",
      "Impact ✅",
      "Wickets ⚠️",
      "UltraEdge ✅",
    ]);
    expect(card.umpiresCallNote).toMatch(/too close to overturn/);
  });

  it("shows the review as pending during the stoppage, then decided, and never runs ahead", () => {
    const b = ballById.get("16.3")!;
    const decided = reviewDecidedAt(b);
    expect(stadiumFeed(b.t - 1).review).toBeNull();
    expect(stadiumFeed(b.t + 5)).toMatchObject({
      review: { phase: "pending" },
      stoppage: { kind: "review" },
    });
    expect(stadiumFeed(decided + 1).review?.phase).toBe("decided");

    // Nudges and stoppages only appear once the playhead reaches them.
    for (const P of [0, 100, 300, 500, 900]) {
      const f = stadiumFeed(P);
      expect(f.nudges.every((n) => n.t <= P)).toBe(true);
      if (f.stoppage) {
        const s = match.stoppages.find((x) => x.kind === f.stoppage!.kind)!;
        expect(s.t).toBeLessThanOrEqual(P);
      }
    }
  });
});

describe("Haptics", () => {
  it("maps each ball to the strongest pattern and leaves dots silent", () => {
    expect(hapticFor(ballById.get("16.3")!)).toBe("wicket");
    const dot = [...ballById.values()].find((b) => b.tags.includes("dot") && b.tags.length === 1);
    if (dot) expect(hapticFor(dot)).toBeNull();
    const six = [...ballById.values()].find((b) => b.runs === 6 && !b.tags.includes("wicket"));
    if (six) expect(hapticFor(six)).toBe(six.tags.includes("result") ? "result" : "six");
  });
});

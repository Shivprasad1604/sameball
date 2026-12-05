import { describe, expect, it } from "vitest";
import {
  adBreaks,
  ballById,
  balls,
  fanBots,
  fanById,
  match,
  playerStats,
  scriptedChat,
} from "@/lib/data";
import labelsJson from "@/data/scripted_chat.labels.json";

describe("demo data", () => {
  it("starts at 15.0 with India 139/4 chasing 187", () => {
    expect(match.start).toMatchObject({ overs: 15, runs: 139, wickets: 4 });
    expect(match.target).toBe(187);
  });

  it("has the story beats in order", () => {
    const b163 = ballById.get("16.3")!;
    expect(b163.wicket?.kind).toBe("lbw");
    expect(b163.review).toMatchObject({ by: "batting", outcome: "upheld" });
    expect(b163.review?.evidence).toMatchObject({
      pitching: "in_line",
      impact: "in_line",
      wickets: "umpires_call",
    });
    expect(ballById.get("17.2")!.tags).toContain("dropped_catch");
    expect(ballById.get("17.4")!.tags).toContain("six");
    expect(ballById.get("17.4")!.striker).toBe(ballById.get("17.2")!.striker);
    expect(ballById.get("18.1")!.wicket).not.toBeNull();
    expect(balls.some((b) => b.over === 18 && b.tags.includes("milestone"))).toBe(true);
    expect(ballById.get("19.1")!.wicket?.kind).toBe("runout");
    const last = balls[balls.length - 1];
    expect(last.id).toBe("19.6");
    expect(last.runs).toBe(4);
    expect(last.scoreAfter.runs).toBeGreaterThanOrEqual(187);
    expect(ballById.get("18.6")!.scoreAfter.runs).toBe(175); // 12 needed off the last over
  });

  it("has sensible gaps between balls", () => {
    for (let i = 1; i < balls.length; i++) {
      const gap = balls[i].t - balls[i - 1].t;
      expect(gap).toBeGreaterThanOrEqual(12);
      expect(gap).toBeLessThanOrEqual(100);
    }
  });

  it("streaming has a replace ad covering exactly 17.5–18.1 and a pause ad", () => {
    const streaming = adBreaks.profiles.streaming!;
    const replace = streaming.find((a) => a.kind === "replace")!;
    const covered = balls
      .filter((b) => b.t >= replace.startT && b.t < replace.startT + replace.durationSec)
      .map((b) => b.id);
    expect(covered).toEqual(["17.5", "17.6", "18.1"]);
    expect(streaming.some((a) => a.kind === "pause")).toBe(true);
    expect(adBreaks.profiles.tv).toEqual([]);
    expect(adBreaks.profiles.stadium).toEqual([]);
  });

  it("has the required fans", () => {
    expect(fanBots.length).toBeGreaterThanOrEqual(12);
    expect(fanById.get("raju")).toMatchObject({ name: "Raju Live", delay: 4, badge: "HOST" });
    expect(fanById.get("priya")).toMatchObject({ mode: "stadium", delay: 0 });
    expect(fanById.get("arjun")!.mode).toBe("ears");
    const delays = new Set(fanBots.map((f) => f.delay));
    for (const d of [25, 40, 55]) expect(delays.has(d)).toBe(true);
  });

  it("chat is realistic: 200–300 messages, labelled separately, written after the author saw the ball", () => {
    expect(scriptedChat.length).toBeGreaterThanOrEqual(200);
    expect(scriptedChat.length).toBeLessThanOrEqual(300);
    const labels = labelsJson.labels;
    expect(labels.length).toBe(scriptedChat.length);
    expect(labels.filter((l) => l.claim).length).toBeGreaterThanOrEqual(15);
    for (const [i, l] of labels.entries()) {
      const m = scriptedChat[i];
      expect(l.id).toBe(m.id);
      if (l.anchorBallId) {
        const seen = ballById.get(l.anchorBallId)!.t + fanById.get(m.authorId)!.delay;
        expect(m.writtenAt).toBeGreaterThanOrEqual(seen);
      }
    }
    // Messages themselves carry no labels.
    expect(Object.keys(scriptedChat[0]).sort()).toEqual(["authorId", "id", "text", "writtenAt"]);
  });

  it("player stats are a labelled demo dataset", () => {
    expect(playerStats.source).toBe("demo dataset");
    expect(Object.keys(playerStats.players).length).toBeGreaterThanOrEqual(10);
  });
});

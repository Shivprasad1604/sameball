import { describe, expect, it } from "vitest";
import { advance, createClock, jumpTo } from "@/lib/sim/clock";
import { computeStream, isBallVisible, missedBallIds, type ViewerAd } from "@/lib/sim/stream";

describe("MatchClock", () => {
  it("advances only while playing, scaled by speed", () => {
    let c = createClock();
    c = advance(c, 1);
    expect(c.T).toBe(0);
    c = advance({ ...c, playing: true, speed: 4 }, 0.5);
    expect(c.T).toBe(2);
  });
  it("jumpTo lands 6s before the ball and never below 0", () => {
    expect(jumpTo(createClock({ T: 500 }), 248).T).toBe(242);
    expect(jumpTo(createClock(), 3).T).toBe(0);
  });
  it("clamps to maxT", () => {
    expect(advance(createClock({ playing: true, T: 99 }), 5, 100).T).toBe(100);
  });
});

const balls = [10, 40, 70, 100, 130].map((t, i) => ({ id: `b${i}`, t }));
const replace = (startT: number, durationSec: number | null): ViewerAd => ({
  id: "r",
  kind: "replace",
  startT,
  durationSec,
  source: "schedule",
});
const pause = (startT: number, durationSec: number): ViewerAd => ({
  id: "p",
  kind: "pause",
  startT,
  durationSec,
  source: "schedule",
});

describe("StreamSimulator", () => {
  it("P = T − d with no ads", () => {
    expect(computeStream(100, 40, [])).toEqual({ P: 60, delay: 40, activeAd: null });
  });

  it("replace ad: P keeps moving, balls inside are hidden then counted as missed", () => {
    const ad = replace(35, 40); // content 35–75 covers b1 (40) and b2 (70)
    const during = computeStream(100, 40, [ad]); // P = 60
    expect(during.activeAd?.id).toBe("r");
    expect(during.P).toBe(60);
    expect(isBallVisible(40, during)).toBe(false);
    expect(isBallVisible(10, during)).toBe(true);
    const after = computeStream(120, 40, [ad]); // P = 80
    expect(after.activeAd).toBeNull();
    expect(isBallVisible(70, after)).toBe(true);
    expect(missedBallIds(ad, balls, after.P)).toEqual(["b1", "b2"]);
  });

  it("replace ad with 0 missed balls", () => {
    expect(missedBallIds(replace(15, 10), balls, 200)).toEqual([]);
  });

  it("open-ended manual ad stays active until ended", () => {
    const ad = replace(50, null);
    expect(computeStream(1000, 0, [ad]).activeAd).not.toBeNull();
    expect(missedBallIds(ad, balls, 120)).toEqual(["b2", "b3"]);
  });

  it("pause ad freezes P and grows the delay, then resumes where it left off", () => {
    const ad = pause(50, 30);
    expect(computeStream(80, 40, [ad])).toMatchObject({ P: 40, delay: 40, activeAd: null });
    const frozen = computeStream(100, 40, [ad]); // content 60 → frozen at 50
    expect(frozen).toMatchObject({ P: 50, delay: 50 });
    expect(frozen.activeAd?.kind).toBe("pause");
    const after = computeStream(130, 40, [ad]); // content 90 − 30 = 60
    expect(after).toMatchObject({ P: 60, delay: 70, activeAd: null });
    expect(missedBallIds(ad, balls, after.P)).toEqual([]);
  });

  it("absorbed pause ads no longer shift the stream (after a re-sync)", () => {
    const ad = { ...pause(50, 30), absorbed: true };
    expect(computeStream(130, 40, [ad]).P).toBe(90);
  });

  it("pause then replace ad compose", () => {
    const ads = [pause(20, 10), replace(60, 20)];
    const s = computeStream(75, 0, ads);
    expect(s.P).toBe(65);
    expect(s.activeAd?.kind).toBe("replace");
  });
});

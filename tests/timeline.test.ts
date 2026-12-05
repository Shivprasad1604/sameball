import { describe, expect, it } from "vitest";
import {
  BallIndex,
  REVEAL_GAP,
  computeRelease,
  isGateOpen,
  resolveGate,
} from "@/lib/timeline/engine";
import { planReveal } from "@/lib/timeline/reveal";
import type { ChatMessage, ViewerView } from "@/lib/timeline/types";
import { computeStream, type ViewerAd } from "@/lib/sim/stream";
import { balls as matchBalls, fanById, scriptedChat, adBreaks } from "@/lib/data";
import labelsJson from "@/data/scripted_chat.labels.json";
import { ann, msg } from "./helpers";

const index = new BallIndex([
  { id: "16.2", t: 222 },
  { id: "16.3", t: 248 },
  { id: "16.4", t: 313 },
]);
const view = (P: number, over: Partial<ViewerView> = {}): ViewerView => ({
  P,
  replaceAdStart: null,
  peek: false,
  ...over,
});
const wicketMsg = (over: Partial<ChatMessage> = {}) =>
  msg({
    text: "OUTTTT",
    writtenAt: 250,
    authorDelay: 0,
    annotation: ann({ anchorBallId: "16.3", isSpoiler: true, confidence: 0.95 }),
    ...over,
  });

describe("release rules", () => {
  it("rule 1: anchored message releases at b.t + REVEAL_GAP", () => {
    const gate = resolveGate(wicketMsg(), index);
    expect(gate).toMatchObject({ kind: "ball", ballId: "16.3", reason: "anchored" });
    expect(isGateOpen(gate, view(248))).toBe(false);
    expect(isGateOpen(gate, view(248 + REVEAL_GAP))).toBe(true);
  });

  it("viewer slower than author: held until their screen shows the ball", () => {
    // Viewer 40s behind at T = 260 → P = 220.
    const r = computeRelease([wicketMsg()], index, view(220), new Set());
    expect(r.released).toEqual([]);
    expect(r.held).toEqual(["m1"]);
  });

  it("viewer faster than author (stadium): already past the ball → immediate", () => {
    const m = wicketMsg({ writtenAt: 300, authorDelay: 45 });
    // Author anchored 16.3 but at writtenAt−delay = 255 they could see it. Viewer P = 300.
    expect(computeRelease([m], index, view(300), new Set()).released).toHaveLength(1);
  });

  it("viewer equal to author: released just after the ball", () => {
    const m = wicketMsg({ writtenAt: 270, authorDelay: 20 }); // author saw 16.3 at T=268
    expect(isGateOpen(resolveGate(m, index), view(249))).toBe(false);
    expect(isGateOpen(resolveGate(m, index), view(250))).toBe(true);
  });

  it("rule 2: general non-spoiler → immediate", () => {
    const m = msg({ text: "who ordered pizza", annotation: ann() });
    expect(resolveGate(m, index)).toEqual({ kind: "immediate" });
  });

  it("future predictions are general, not spoilers", () => {
    const m = msg({
      text: "next ball six pakka",
      annotation: ann({ anchorBallId: null, isSpoiler: false }),
    });
    expect(computeRelease([m], index, view(0), new Set()).released).toHaveLength(1);
  });

  it("rule 3: low-confidence spoiler → latest ball the author could have seen", () => {
    const m = wicketMsg({
      writtenAt: 300,
      authorDelay: 40,
      annotation: ann({ anchorBallId: null, isSpoiler: true, confidence: 0.3 }),
    });
    expect(resolveGate(m, index)).toMatchObject({
      kind: "ball",
      ballId: "16.3",
      reason: "author-latest",
    });
  });

  it("rule 3: low-confidence spoiler with no ball visible to the author → next ball", () => {
    const m = wicketMsg({
      writtenAt: 200,
      authorDelay: 10,
      annotation: ann({ anchorBallId: null, isSpoiler: true, confidence: 0.2 }),
    });
    expect(resolveGate(m, index)).toMatchObject({
      kind: "ball",
      ballId: "16.2",
      reason: "next-ball",
    });
  });

  it("an anchor the author could not have seen yet is not trusted", () => {
    const m = wicketMsg({ writtenAt: 250, authorDelay: 40 }); // author P = 210 < 248
    expect(resolveGate(m, index)).toMatchObject({ reason: "next-ball", ballId: "16.2" });
  });

  it("an anchor that is not a real ball is not trusted", () => {
    const m = wicketMsg({
      annotation: ann({ anchorBallId: "99.9", isSpoiler: true, confidence: 0.99 }),
    });
    expect(resolveGate(m, index)).toMatchObject({ reason: "author-latest", ballId: "16.3" });
  });

  it("rule 4: pending annotation is held", () => {
    const m = msg({ annotation: null });
    expect(resolveGate(m, index)).toEqual({ kind: "hold" });
    expect(computeRelease([m], index, view(9999), new Set()).held).toEqual(["m1"]);
  });

  it("rule 5: own messages are immediate even when pending", () => {
    expect(resolveGate(msg({ annotation: null, isOwn: true }), index)).toEqual({
      kind: "immediate",
    });
  });

  it("rule 6: released messages are not re-evaluated (never hidden again)", () => {
    const released = new Set(["m1"]);
    const r = computeRelease([wicketMsg()], index, view(0), released);
    expect(r.held).toEqual([]);
    expect(r.released).toEqual([]);
  });

  it("rule 8: peek mode releases everything", () => {
    const r = computeRelease(
      [wicketMsg(), msg({ id: "m2", annotation: null })],
      index,
      view(0, { peek: true }),
      new Set(),
    );
    expect(r.released.map((m) => m.id).sort()).toEqual(["m1", "m2"]);
  });

  it("messages about a ball inside the viewer's replace ad wait for the ad to end", () => {
    const g = resolveGate(wicketMsg(), index);
    expect(isGateOpen(g, view(260, { replaceAdStart: 240 }))).toBe(false);
    expect(isGateOpen(g, view(260))).toBe(true);
  });

  it("references to an older, already visible ball release immediately", () => {
    const m = msg({
      text: "that LBW earlier was plumb",
      writtenAt: 400,
      authorDelay: 9,
      annotation: ann({ anchorBallId: "16.3", isSpoiler: true, confidence: 0.8 }),
    });
    expect(isGateOpen(resolveGate(m, index), view(350))).toBe(true);
  });

  it("releases in ball order, then writing order", () => {
    const a = wicketMsg({ id: "a", writtenAt: 260 });
    const b = msg({
      id: "b",
      writtenAt: 230,
      annotation: ann({ anchorBallId: "16.2", isSpoiler: false, confidence: 0.9 }),
    });
    const c = msg({ id: "c", writtenAt: 255, annotation: ann() });
    const r = computeRelease([a, b, c], index, view(300), new Set());
    expect(r.released.map((m) => m.id)).toEqual(["c", "b", "a"]);
  });
});

describe("delay changes", () => {
  it("delay increases: shown messages stay, new ones are held", () => {
    const released = new Set<string>();
    const m1 = wicketMsg({ id: "m1" });
    const r1 = computeRelease([m1], index, view(260), released);
    r1.released.forEach((m) => released.add(m.id));
    // Delay grows by 30s: P drops to 230.
    const m2 = msg({
      id: "m2",
      writtenAt: 262,
      annotation: ann({ anchorBallId: "16.3", isSpoiler: true, confidence: 0.9 }),
    });
    const r2 = computeRelease([m1, m2], index, view(230), released);
    expect(released.has("m1")).toBe(true);
    expect(r2.released).toEqual([]);
    expect(r2.held).toEqual(["m2"]);
  });

  it("delay decreases: everything now due releases, in ball order", () => {
    const ms = Array.from({ length: 12 }, (_, i) =>
      msg({
        id: `w${i}`,
        writtenAt: 250 + i,
        annotation: ann({ anchorBallId: "16.3", isSpoiler: true, confidence: 0.9 }),
      }),
    );
    const r = computeRelease(ms, index, view(300), new Set());
    expect(r.released).toHaveLength(12);
    const plan = planReveal(r.released);
    expect(plan.animate).toHaveLength(8);
    expect(plan.collapsed).toEqual([{ ballId: "16.3", count: 4, ids: ["w8", "w9", "w10", "w11"] }]);
  });

  it("jumpTo backwards: a fresh released set re-holds future messages cleanly", () => {
    const m = wicketMsg();
    expect(computeRelease([m], index, view(300), new Set()).released).toHaveLength(1);
    expect(computeRelease([m], index, view(200), new Set()).held).toEqual(["m1"]);
  });
});

/**
 * The core promise, end to end over the whole demo match: with perfect
 * annotations, no spoiler is ever released to a viewer before their own screen
 * shows the ball, for any delay and with the streaming ad breaks in place.
 */
describe("whole-match invariant: no spoiler before the viewer's playhead", () => {
  const bi = new BallIndex(matchBalls);
  const labels = labelsJson.labels;
  const all: ChatMessage[] = scriptedChat.map((m, i) => ({
    id: m.id,
    authorId: m.authorId,
    text: m.text,
    writtenAt: m.writtenAt,
    authorDelay: fanById.get(m.authorId)!.delay,
    annotation: ann({
      anchorBallId: labels[i].anchorBallId,
      isSpoiler: labels[i].isSpoiler,
      confidence: 0.9,
    }),
  }));
  const ballT = new Map(matchBalls.map((b) => [b.id, b.t]));

  for (const [delay, withAds] of [
    [0, false],
    [5, false],
    [25, false],
    [45, true],
    [90, true],
  ] as const) {
    it(`delay ${delay}s${withAds ? " with streaming ads" : ""}`, () => {
      const ads: ViewerAd[] = withAds
        ? adBreaks.profiles.streaming!.map((a, i) => ({
            ...a,
            id: `s${i}`,
            source: "schedule" as const,
          }))
        : [];
      const released = new Set<string>();
      for (let T = 0; T <= 1300; T += 0.5) {
        const s = computeStream(T, delay, ads);
        const v: ViewerView = {
          P: s.P,
          replaceAdStart: s.activeAd?.kind === "replace" ? s.activeAd.startT : null,
          peek: false,
        };
        const live = all.filter((m) => m.writtenAt <= T);
        const r = computeRelease(live, bi, v, released);
        for (const m of r.released) {
          released.add(m.id);
          const a = m.annotation!;
          if (a.isSpoiler && a.anchorBallId) {
            const bt = ballT.get(a.anchorBallId)!;
            expect(s.P).toBeGreaterThanOrEqual(bt);
            if (v.replaceAdStart !== null) expect(bt).toBeLessThan(v.replaceAdStart);
          }
        }
      }
      // Everything eventually releases.
      expect(released.size).toBe(all.length);
    });
  }
});

describe("hot window (safety net for classifier misses)", () => {
  const hotIndex = new BallIndex([
    { id: "16.2", t: 222 },
    { id: "16.3", t: 248, hot: true },
    { id: "16.4", t: 313 },
  ]);

  it("a 'general' message written right after a wicket waits for that wicket", () => {
    const m = msg({
      text: "Arre beta, bat in front of the pad",
      writtenAt: 260,
      authorDelay: 5,
      annotation: ann(),
    });
    const g = resolveGate(m, hotIndex);
    expect(g).toMatchObject({ kind: "ball", ballId: "16.3", reason: "hot-window" });
    expect(isGateOpen(g, view(240))).toBe(false);
  });

  it("long after the hot ball, general chat is immediate again", () => {
    const m = msg({ writtenAt: 300, authorDelay: 0, annotation: ann() });
    expect(resolveGate(m, hotIndex)).toEqual({ kind: "immediate" });
  });

  it("a wrong earlier anchor is pushed to the hot ball", () => {
    const m = msg({
      writtenAt: 255,
      authorDelay: 0,
      annotation: ann({ anchorBallId: "16.2", confidence: 0.9 }),
    });
    expect(resolveGate(m, hotIndex)).toMatchObject({ ballId: "16.3", reason: "hot-window" });
  });
});

describe("whole-match invariant with the real fallback classifier + hot window", () => {
  it("no labelled spoiler leaks at any delay", async () => {
    const { fallbackAnnotate } = await import("@/lib/ai/fallback/anchor");
    const { HOT_TAGS } = await import("@/lib/timeline/engine");
    const fb = matchBalls.map((b) => ({
      id: b.id,
      t: b.t,
      tags: b.tags,
      wicketKind: b.wicket?.kind ?? null,
    }));
    const bi = new BallIndex(
      matchBalls.map((b) => ({ id: b.id, t: b.t, hot: b.tags.some((t) => HOT_TAGS.includes(t)) })),
    );
    const ballT = new Map(matchBalls.map((b) => [b.id, b.t]));
    const msgs: ChatMessage[] = scriptedChat.map((m) => {
      const authorDelay = fanById.get(m.authorId)!.delay;
      return {
        ...m,
        authorDelay,
        annotation: fallbackAnnotate({ text: m.text, writtenAt: m.writtenAt, authorDelay }, fb),
      };
    });
    let leaks = 0;
    for (const delay of [0, 10, 40, 55, 90]) {
      const released = new Set<string>();
      for (let T = 0; T <= 1300; T += 0.5) {
        const v: ViewerView = { P: T - delay, replaceAdStart: null, peek: false };
        const r = computeRelease(
          msgs.filter((m) => m.writtenAt <= T),
          bi,
          v,
          released,
        );
        for (const m of r.released) {
          released.add(m.id);
          const l = labelsJson.labels.find((x) => x.id === m.id)!;
          if (l.isSpoiler && l.anchorBallId && v.P < ballT.get(l.anchorBallId)!) leaks++;
        }
      }
    }
    expect(leaks).toBe(0);
  });
});

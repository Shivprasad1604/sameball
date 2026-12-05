import { describe, expect, it } from "vitest";
import { extractNumbers, factGuard, numbersIn } from "@/lib/ai/guard";
import { knownNames, ballById } from "@/lib/data";

const ctx = (numbers: number[], extra: Partial<Parameters<typeof factGuard>[1]> = {}) => ({
  numbers,
  ballIds: ["16.3", "18.1"],
  names: knownNames,
  ...extra,
});

describe("fact guard: numbers", () => {
  it("passes numbers that are in the input", () => {
    expect(factGuard("India need 12 off 6", ctx([12, 6])).ok).toBe(true);
  });
  it("catches an invented number", () => {
    const r = factGuard("India need 23 off 5", ctx([12, 6]));
    expect(r.ok).toBe(false);
    expect(r.problems).toContain("number 23 not in input");
  });
  it("reads spoken English numbers", () => {
    expect(factGuard("one hundred and seventy-five for six", ctx([175, 6])).ok).toBe(true);
    expect(factGuard("one hundred and seventy-six for six", ctx([175, 6])).ok).toBe(false);
    expect(extractNumbers("forty seven runs").map((m) => m.kind === "number" && m.value)).toEqual([
      47,
    ]);
  });
  it("reads Devanagari digits and Hindi number words", () => {
    expect(factGuard("स्कोर १७५", ctx([175])).ok).toBe(true);
    expect(factGuard("बारह रन चाहिए", ctx([12])).ok).toBe(true);
    expect(factGuard("तेरह रन चाहिए", ctx([12])).ok).toBe(false);
  });
  it('reads Roman Hindi numbers only when asked ("do" is also English)', () => {
    expect(factGuard("bas teen chahiye", ctx([12], { hinglish: true })).ok).toBe(false);
    expect(factGuard("bas teen chahiye", ctx([3], { hinglish: true })).ok).toBe(true);
  });
  it("treats 'a six' / 'another four' as shots, not numbers", () => {
    expect(factGuard("Pandya hits a six, then another four", ctx([])).ok).toBe(true);
    expect(factGuard("He needs six off four", ctx([12])).ok).toBe(false);
  });
});

describe("fact guard: people", () => {
  it("accepts squad players and fans", () => {
    expect(factGuard("What a shot by Kohli, and Pandya joins in", ctx([])).ok).toBe(true);
  });
  it("catches a famous player who is not in the squads", () => {
    const r = factGuard("dhoni would have finished it", ctx([]));
    expect(r.ok).toBe(false);
    expect(r.problems.join()).toMatch(/dhoni/);
  });
  it("catches an unknown capitalised name mid-sentence", () => {
    expect(factGuard("Brilliant catch by Zubair at long on", ctx([])).ok).toBe(false);
  });
  it("does not flag cricket words or the start of a sentence", () => {
    expect(factGuard("Brilliant. Umpire's Call on impact, India hold on", ctx([])).ok).toBe(true);
  });
});

describe("fact guard: balls and playhead", () => {
  it("catches a ball id that is not in the input", () => {
    expect(factGuard("that drop on 17.2", ctx([])).ok).toBe(false);
    expect(factGuard("the LBW on 16.3", ctx([])).ok).toBe(true);
  });
  it("catches a ball after the viewer's playhead", () => {
    const ballT = new Map([...ballById].map(([id, b]) => [id, b.t]));
    const r = factGuard("then the wicket on 18.1", ctx([], { ballT, playhead: 600 }));
    expect(r.ok).toBe(false);
    expect(r.problems[0]).toMatch(/after the playhead/);
    expect(factGuard("then the wicket on 18.1", ctx([], { ballT, playhead: 700 })).ok).toBe(true);
  });
});

describe("numbersIn", () => {
  it("collects numbers from nested input and strings", () => {
    const s = numbersIn({ a: 12, b: ["need 6", { c: 175 }], d: "on 16.3" });
    expect([...s].sort((x, y) => x - y)).toEqual([6, 12, 16.3, 175]);
  });
});

import { describe, expect, it } from "vitest";
import { balls, ballById } from "@/lib/data";
import { buildRecap } from "@/lib/recap/build";

// The streaming replace ad hides 17.5, 17.6 and 18.1.
const missed = ["17.5", "17.6", "18.1"].map((id) => ballById.get(id)!);

describe("Ad Gap Recap", () => {
  it("includes the 18.1 wicket, highlighted first", () => {
    const r = buildRecap({ missed, allBalls: balls, messages: [], playhead: 670 })!;
    expect(r.missedBallIds).toEqual(["17.5", "17.6", "18.1"]);
    expect(r.lines[0]).toMatchObject({ ballId: "18.1", highlight: true });
    expect(r.lines[0].text).toBe("18.1: OUT! Jadeja c Maxwell b Hazlewood");
  });

  it("never includes balls after the playhead", () => {
    const r = buildRecap({
      missed,
      allBalls: balls,
      messages: [],
      playhead: ballById.get("17.6")!.t,
    })!;
    expect(r.missedBallIds).toEqual(["17.5", "17.6"]);
    expect(JSON.stringify(r)).not.toMatch(/18\.1|Jadeja/);
  });
});

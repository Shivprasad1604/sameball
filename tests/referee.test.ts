import { afterEach, describe, expect, it } from "vitest";
import { verifyClaim } from "@/lib/referee/verify";
import { refereeClaim } from "@/lib/ai/referee";
import { setTransport } from "@/lib/ai/llm";

describe("Banter Referee: stats check", () => {
  it("judges claims from the scripted chat against the stats file", () => {
    expect(verifyClaim("Hardik's strike rate in chases is above 150").verdict).toBe("TRUE");
    const lbw = verifyClaim("Kohli gets out LBW all the time, 6 times this year already");
    expect(lbw.verdict).toBe("FALSE");
    expect(lbw.explanation).toContain("LBW dismissals this year: 2");
    // "death-over" is a phase of play, not "more than": 9.1 is not under 8.
    expect(verifyClaim("Starc's death-over economy is under 8").verdict).toBe("FALSE");
  });

  it("flags a real number used for the wrong stat as MISLEADING, and opinions as UNVERIFIABLE", () => {
    const m = verifyClaim("Kohli averages 137.2 against pace");
    expect(m.verdict).toBe("MISLEADING");
    expect(m.explanation).toContain("strike rate");
    expect(verifyClaim("Kohli is the greatest of all time").verdict).toBe("UNVERIFIABLE");
  });
});

describe("Banter Referee: AI path", () => {
  afterEach(() => setTransport(null));

  it("keeps the stats verdict when the model disagrees, and the AI one when it agrees", async () => {
    const claim = "Kohli has 6 LBW dismissals this year";
    setTransport(async () => ({
      parsed: {
        verdict: "TRUE",
        playerId: "kohli",
        stat: "lbwDismissalsThisYear",
        explanation: "Kohli has 6.",
      },
      inputTokens: 1,
      outputTokens: 1,
    }));
    const wrong = await refereeClaim(claim);
    expect(wrong.verdict.verdict).toBe("FALSE");
    expect(wrong.verdict.source).toBe("rules");

    setTransport(async () => ({
      parsed: {
        verdict: "TRUE",
        playerId: "hpandya",
        stat: "chaseStrikeRate",
        explanation: "Hardik Pandya strikes at 152.4 in chases.",
      },
      inputTokens: 1,
      outputTokens: 1,
    }));
    const right = await refereeClaim("Hardik strike rate in chases is above 150!");
    expect(right.verdict).toMatchObject({ verdict: "TRUE", source: "ai" });
  });
});

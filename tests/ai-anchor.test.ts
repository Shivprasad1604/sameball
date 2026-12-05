import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  anchorBatch,
  buildAnchorPrompt,
  clearAnchorCache,
  type AnchorInputMessage,
} from "@/lib/ai/anchor";
import { setTransport, type Transport } from "@/lib/ai/llm";
import { callStructured } from "@/lib/ai/llm";
import { z } from "zod";

// 16.3 (Kohli LBW) is at t=248. A fan with no delay writing at 260 has seen it.
const m = (over: Partial<AnchorInputMessage> = {}): AnchorInputMessage => ({
  id: "x1",
  text: "plumb! gone",
  writtenAt: 260,
  authorDelay: 0,
  ...over,
});
const item = (over: Record<string, unknown> = {}) => ({
  id: "x1",
  anchorBallId: "16.3",
  isSpoiler: true,
  confidence: 0.9,
  emotion: "despair",
  team: "IND",
  intensity: 0.8,
  claim: null,
  toxic: false,
  ...over,
});
const ok = (results: unknown[]): ReturnType<Transport> =>
  Promise.resolve({ parsed: { results }, inputTokens: 100, outputTokens: 50 });

let transport: ReturnType<typeof vi.fn<Transport>>;
beforeEach(() => {
  clearAnchorCache();
  transport = vi.fn<Transport>();
  setTransport(transport);
});
afterEach(() => setTransport(null));

describe("AI anchoring", () => {
  it("uses the model's answer when it is valid", async () => {
    transport.mockReturnValueOnce(ok([item()]));
    const { results, calls } = await anchorBatch([m()]);
    expect(results.x1).toMatchObject({ source: "ai", anchorBallId: "16.3", isSpoiler: true });
    expect(calls[0]).toMatchObject({
      feature: "anchor",
      fallback: false,
      guard: "pass",
      attempts: 1,
    });
  });

  it("only offers deliveries the author could see, and no personal data", () => {
    const prompt = JSON.parse(buildAnchorPrompt([m({ writtenAt: 250, authorDelay: 40 })]));
    // At P = 210 the author has not seen 16.3 (t=248).
    expect(prompt.messages[0].seen).not.toContain("16.3");
    expect(prompt.deliveries.every((d: { id: string }) => d.id !== "16.3")).toBe(true);
    expect(JSON.stringify(prompt)).not.toMatch(/authorId|raju|priya/i);
  });

  it("downgrades an invented anchor to unsure (held safely)", async () => {
    transport.mockReturnValueOnce(ok([item({ anchorBallId: "19.6" })]));
    const { results } = await anchorBatch([m()]);
    expect(results.x1.anchorBallId).not.toBe("19.6");
    expect(results.x1.confidence).toBeLessThanOrEqual(0.4);
  });

  it("retries once on invalid JSON", async () => {
    transport
      .mockReturnValueOnce(ok([{ id: "x1", nonsense: true }]))
      .mockReturnValueOnce(ok([item()]));
    const { results, calls } = await anchorBatch([m()]);
    expect(transport).toHaveBeenCalledTimes(2);
    expect(results.x1.source).toBe("ai");
    expect(calls[0].attempts).toBe(2);
  });

  it("falls back after two invalid answers", async () => {
    transport.mockReturnValue(ok([{ bad: 1 }]));
    const { results, calls } = await anchorBatch([m()]);
    expect(transport).toHaveBeenCalledTimes(2);
    expect(results.x1.source).toBe("fallback");
    expect(calls[0]).toMatchObject({ fallback: true, error: "invalid JSON" });
  });

  it("falls back immediately on a timeout (no retry)", async () => {
    transport.mockRejectedValue(new Error("Request timed out."));
    const { results, calls } = await anchorBatch([m()]);
    expect(transport).toHaveBeenCalledTimes(1);
    expect(results.x1.source).toBe("fallback");
    expect(calls[0].fallback).toBe(true);
  });

  it("falls back on a refusal", async () => {
    transport.mockResolvedValue({ parsed: null, refused: true, inputTokens: 1, outputTokens: 0 });
    const { results } = await anchorBatch([m()]);
    expect(results.x1.source).toBe("fallback");
  });

  it("fills a missing result with the fallback", async () => {
    transport.mockReturnValueOnce(ok([item()]));
    const { results, calls } = await anchorBatch([m(), m({ id: "x2", text: "keep rotating" })]);
    expect(results.x1.source).toBe("ai");
    expect(results.x2.source).toBe("fallback");
    expect(calls[0].error).toMatch(/missing/);
  });

  it("guards claim rewrites: an invented number falls back to the fan's own words", async () => {
    const text = "Pandya has a chase strike rate of 160";
    transport.mockReturnValueOnce(
      ok([
        item({ isSpoiler: false, anchorBallId: null, claim: "Pandya's chase strike rate is 175." }),
      ]),
    );
    const { results, calls } = await anchorBatch([m({ text })]);
    expect(results.x1.claim).toBe(text);
    expect(calls[0].guard).toBe("fail");
  });

  it("safety net: a confident rule-based spoiler stays a spoiler", async () => {
    transport.mockReturnValueOnce(
      ok([item({ isSpoiler: false, anchorBallId: null, confidence: 0.7 })]),
    );
    const { results } = await anchorBatch([m({ text: "KOHLI GAYA 🫡 chalo ghar" })]);
    expect(results.x1.isSpoiler).toBe(true);
    expect(results.x1.anchorBallId).toBe("16.3");
  });

  it("flags profanity as toxic even if the model does not", async () => {
    transport.mockReturnValueOnce(ok([item({ toxic: false })]));
    const { results } = await anchorBatch([m({ text: "you idiot, shut up" })]);
    expect(results.x1.toxic).toBe(true);
  });

  it("caches by input hash", async () => {
    transport.mockReturnValue(ok([item()]));
    await anchorBatch([m()]);
    const second = await anchorBatch([m({ id: "x1" })]);
    expect(transport).toHaveBeenCalledTimes(1);
    expect(second.calls[0]).toMatchObject({ cacheHit: true, model: "cache" });
  });
});

describe("callStructured", () => {
  it("falls back with no API key and no transport", async () => {
    setTransport(null);
    const prev = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    const r = await callStructured({
      feature: "t",
      tier: "fast",
      system: "",
      user: "",
      schema: z.object({}),
    });
    expect(r.data).toBeNull();
    expect(r.meta).toMatchObject({ fallback: true, error: "no API key" });
    if (prev !== undefined) process.env.ANTHROPIC_API_KEY = prev;
  });
});

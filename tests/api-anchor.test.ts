// @vitest-environment node
import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/anchor/route";

const req = (body: unknown, raw?: string) =>
  new Request("http://x/api/anchor", { method: "POST", body: raw ?? JSON.stringify(body) });

describe("/api/anchor", () => {
  it("answers with the labelled fallback when there is no API key", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    const res = await POST(
      req({ messages: [{ id: "a", text: "OUT! gaya", authorDelay: 0, writtenAt: 260 }] }),
    );
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.mode).toBe("fallback");
    expect(body.results.a).toMatchObject({ source: "fallback", isSpoiler: true });
    expect(body.calls[0]).toMatchObject({ fallback: true, error: "no API key" });
  });
  it("rejects invalid JSON, oversize batches and oversize messages", async () => {
    expect((await POST(req(null, "{nope"))).status).toBe(400);
    const many = Array.from({ length: 11 }, (_, i) => ({
      id: `m${i}`,
      text: "x",
      authorDelay: 0,
      writtenAt: 1,
    }));
    expect((await POST(req({ messages: many }))).status).toBe(400);
    expect(
      (
        await POST(
          req({ messages: [{ id: "a", text: "x".repeat(501), authorDelay: 0, writtenAt: 1 }] }),
        )
      ).status,
    ).toBe(400);
  });
  it("never returns the key", async () => {
    process.env.ANTHROPIC_API_KEY = "";
    const res = await POST(
      req({ messages: [{ id: "a", text: "hi", authorDelay: 0, writtenAt: 1 }] }),
    );
    expect(await res.text()).not.toMatch(/sk-ant/);
  });
});

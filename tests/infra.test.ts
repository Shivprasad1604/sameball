import { describe, expect, it, vi } from "vitest";
import { LruCache, hashInputs } from "@/lib/ai/cache";
import { TokenBucket } from "@/lib/ai/ratelimit";
import { Annotator } from "@/lib/ai/annotator";
import { msg } from "./helpers";

describe("cache", () => {
  it("hashes equal inputs equally regardless of key order", () => {
    expect(hashInputs({ a: 1, b: [1, 2] })).toBe(hashInputs({ b: [1, 2], a: 1 }));
    expect(hashInputs({ a: 1 })).not.toBe(hashInputs({ a: 2 }));
  });
  it("evicts the least recently used entry", () => {
    const c = new LruCache<number>(2);
    c.set("a", 1);
    c.set("b", 2);
    c.get("a");
    c.set("c", 3);
    expect(c.get("b")).toBeUndefined();
    expect(c.get("a")).toBe(1);
  });
});

describe("rate limit", () => {
  it("allows a burst, then refills over time", () => {
    const b = new TokenBucket(3, 1);
    expect([1, 2, 3, 4].map(() => b.take("ip", 0))).toEqual([true, true, true, false]);
    expect(b.take("ip", 1000)).toBe(true);
    expect(b.take("other", 0)).toBe(true);
  });
});

describe("Annotator with a remote", () => {
  it("falls back locally when the remote fails", async () => {
    const got: Record<string, unknown> = {};
    const a = new Annotator(
      (r) => Object.assign(got, r),
      () => Promise.reject(new Error("down")),
    );
    a.enqueue([msg({ id: "a", text: "OUT gaya", annotation: null, writtenAt: 260 })], 0);
    a.pump(2000);
    await vi.waitFor(() => expect(got.a).toMatchObject({ source: "fallback" }));
  });
  it("fills messages the remote did not answer", async () => {
    const got: Record<string, { source: string }> = {};
    const a = new Annotator(
      (r) => Object.assign(got, r),
      () => Promise.resolve({}),
    );
    a.enqueue([msg({ id: "b", annotation: null })], 0);
    a.pump(2000);
    await vi.waitFor(() => expect(got.b?.source).toBe("fallback"));
  });
});

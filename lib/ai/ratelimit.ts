/**
 * Per-IP token bucket for the AI routes, to protect the key on the public demo.
 * In memory: good enough for one serverless instance; production would use Redis.
 */
export class TokenBucket {
  private buckets = new Map<string, { tokens: number; at: number }>();
  constructor(
    private capacity = 30,
    private refillPerSec = 1,
  ) {}

  take(key: string, now = Date.now(), cost = 1): boolean {
    const b = this.buckets.get(key) ?? { tokens: this.capacity, at: now };
    b.tokens = Math.min(this.capacity, b.tokens + ((now - b.at) / 1000) * this.refillPerSec);
    b.at = now;
    const ok = b.tokens >= cost;
    if (ok) b.tokens -= cost;
    this.buckets.set(key, b);
    if (this.buckets.size > 5000) this.buckets.delete(this.buckets.keys().next().value!);
    return ok;
  }
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  return fwd?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}

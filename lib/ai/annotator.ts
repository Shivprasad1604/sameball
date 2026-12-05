/**
 * Client-side anchoring queue. Messages are batched (every 1.5s or 8 messages)
 * and sent to /api/anchor. If the network/AI fails, the rule-based fallback
 * runs in the browser so chat never stalls. Results are cached by message id.
 */
import { fallbackAnnotate, type FallbackBall } from "@/lib/ai/fallback/anchor";
import { balls } from "@/lib/data";
import type { Annotation, ChatMessage } from "@/lib/timeline/types";

export const BATCH_MS = 1500;
export const BATCH_MAX = 8;

const fbBalls: FallbackBall[] = balls.map((b) => ({
  id: b.id,
  t: b.t,
  tags: b.tags,
  wicketKind: b.wicket?.kind ?? null,
}));

export function annotateLocally(
  m: Pick<ChatMessage, "text" | "writtenAt" | "authorDelay">,
): Annotation {
  return fallbackAnnotate(m, fbBalls);
}

export type RemoteAnnotate = (msgs: ChatMessage[]) => Promise<Record<string, Annotation>>;

export class Annotator {
  readonly cache = new Map<string, Annotation>();
  private queue: ChatMessage[] = [];
  private firstQueuedAt = 0;
  private inFlight = 0;

  constructor(
    private onResults: (r: Record<string, Annotation>) => void,
    private remote: RemoteAnnotate | null = null,
  ) {}

  setRemote(remote: RemoteAnnotate | null) {
    this.remote = remote;
  }

  /** Queue messages; cached ones resolve immediately. */
  enqueue(msgs: ChatMessage[], now: number) {
    const cached: Record<string, Annotation> = {};
    for (const m of msgs) {
      const hit = this.cache.get(m.id);
      if (hit) cached[m.id] = hit;
      else {
        if (!this.queue.length) this.firstQueuedAt = now;
        this.queue.push(m);
      }
    }
    if (Object.keys(cached).length) this.onResults(cached);
  }

  /** Call every tick. `force` flushes everything synchronously with the fallback (catch-up). */
  pump(now: number, force = false) {
    if (!this.queue.length) return;
    if (force || !this.remote) {
      const batch = this.queue.splice(0);
      this.finish(Object.fromEntries(batch.map((m) => [m.id, annotateLocally(m)])));
      return;
    }
    if (this.queue.length < BATCH_MAX && now - this.firstQueuedAt < BATCH_MS) return;
    while (this.queue.length) {
      const batch = this.queue.splice(0, BATCH_MAX);
      this.inFlight++;
      this.remote(batch)
        .then((r) => {
          // Anything the server did not answer falls back locally.
          const out: Record<string, Annotation> = {};
          for (const m of batch) out[m.id] = r[m.id] ?? annotateLocally(m);
          this.finish(out);
        })
        .catch(() => this.finish(Object.fromEntries(batch.map((m) => [m.id, annotateLocally(m)]))))
        .finally(() => this.inFlight--);
    }
    this.firstQueuedAt = now;
  }

  get pending() {
    return this.queue.length + this.inFlight;
  }

  private finish(r: Record<string, Annotation>) {
    for (const [id, a] of Object.entries(r)) this.cache.set(id, a);
    this.onResults(r);
  }
}

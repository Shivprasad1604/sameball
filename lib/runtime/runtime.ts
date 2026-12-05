/**
 * The runtime: one scheduler that, every tick, advances the match clock, emits
 * scripted bot messages, pumps anchoring, and updates every registered viewer
 * (playhead, ads, released messages, vault, ball events).
 *
 * Deterministic: the clock only moves by the real time we pass in, bots are
 * scripted, and the fallback classifier is pure.
 */
import { balls, adBreaks, fanById, scriptedChat, ballById } from "@/lib/data";
import {
  BallIndex,
  HOT_TAGS,
  computeRelease,
  isGateOpen,
  resolveGate,
} from "@/lib/timeline/engine";
import type { ViewerView } from "@/lib/timeline/types";
import { computeStream, isBallVisible, missedBallIds, type ViewerAd } from "@/lib/sim/stream";
import { Annotator, annotateLocally } from "@/lib/ai/annotator";
import { remoteAnchor } from "@/lib/ai/remote";
import { pregenAnchors } from "@/lib/ai/pregen";
import { useDebug } from "@/lib/store/debug";
import { useRecap } from "@/lib/store/recap";
import { useMatch } from "@/lib/store/match";
import { useRoom, type RoomMessage } from "@/lib/store/room";
import { useSettings, delayForMode, clampDelay } from "@/lib/store/settings";
import {
  mainViewer,
  type ReleasedEntry,
  type ViewerEvent,
  type ViewerStore,
} from "@/lib/store/viewer";
import { createBus, type Bus } from "./bus";
import { planReveal } from "@/lib/timeline/reveal";

export const ballIndex = new BallIndex(
  balls.map((b) => ({ id: b.id, t: b.t, hot: b.tags.some((t) => HOT_TAGS.includes(t)) })),
);

// ---------------------------------------------------------------- debug log
export interface DebugEvent {
  at: number;
  kind: string;
  detail: string;
}
export const debugBus = createBus<DebugEvent>();
debugBus.on((e) => useDebug.getState().addEvent(e));
const log = (kind: string, detail: string) =>
  debugBus.emit({ at: Math.round(useMatch.getState().T * 10) / 10, kind, detail });

// ---------------------------------------------------------------- annotation
export const annotator = new Annotator((r) => useRoom.getState().annotate(r));
// Scripted chat annotated ahead of time by the real model (npm run pregen).
if (pregenAnchors.generatedBy === "ai") {
  for (const [id, a] of Object.entries(pregenAnchors.annotations)) annotator.cache.set(id, a);
}

/** Turn live AI anchoring on (server has a key) or off (rule-based fallback in the browser). */
export function setLiveAnchoring(on: boolean) {
  annotator.setRemote(on ? remoteAnchor : null);
  log("ai", on ? "live anchoring on" : "fallback anchoring");
}

// ---------------------------------------------------------------- viewers
interface ViewerReg {
  store: ViewerStore;
  bus: Bus<ViewerEvent>;
  /** Follows the persisted settings (the main viewer). */
  followsSettings: boolean;
  releasedSet: Set<string>;
  everHeld: Set<string>;
  seq: number;
  adsKey: string;
}

const viewers = new Map<string, ViewerReg>();

/**
 * Register a viewer with the runtime. The main viewer follows the persisted
 * settings; others (the /demo phones) pass the platform whose ad schedule
 * their stream plays.
 */
export function registerViewer(store: ViewerStore, followsSettings = false, platform = "none") {
  const id = store.getState().id;
  if (!viewers.has(id)) {
    viewers.set(id, {
      store,
      bus: createBus<ViewerEvent>(),
      followsSettings,
      releasedSet: new Set(),
      everHeld: new Set(),
      seq: 0,
      adsKey: platform,
    });
  } else if (!followsSettings) {
    viewers.get(id)!.adsKey = platform;
  }
  rebuildViewer(viewers.get(id)!);
  return viewers.get(id)!.bus;
}

export function unregisterViewer(id: string) {
  viewers.delete(id);
}

export function viewerBus(id: string): Bus<ViewerEvent> | undefined {
  return viewers.get(id)?.bus;
}

/** Register the main viewer once (lazily, so nothing runs during server rendering). */
export function ensureMainViewer() {
  if (!viewers.has("main")) registerViewer(mainViewer, true);
}

/** Scheduled ads for a platform profile. */
function scheduledAds(profile: string): ViewerAd[] {
  const list = adBreaks.profiles[profile as keyof typeof adBreaks.profiles] ?? [];
  return list.map((a, i) => ({ ...a, id: `${profile}-${i}`, source: "schedule" as const }));
}

function settingsAdsKey() {
  const s = useSettings.getState();
  return s.mode === "screen" || (s.mode === "ears" && s.earsWithTv) ? s.platform : "none";
}

// ---------------------------------------------------------------- bots
const toRoomMessage = (m: (typeof scriptedChat)[number]): RoomMessage => {
  const fan = fanById.get(m.authorId)!;
  return {
    id: m.id,
    authorId: m.authorId,
    text: m.text,
    writtenAt: m.writtenAt,
    authorDelay: fan.delay,
    annotation: annotator.cache.get(m.id) ?? null,
    atGround: fan.mode === "stadium",
  };
};

function emitBots(T: number, now: number) {
  const room = useRoom.getState();
  let c = room.cursor;
  const out: RoomMessage[] = [];
  while (c < scriptedChat.length && scriptedChat[c].writtenAt <= T) {
    out.push(toRoomMessage(scriptedChat[c]));
    c++;
  }
  if (!out.length) return;
  room.add(out);
  room.setCursor(c);
  annotator.enqueue(out, now);
  log("chat", `${out.length} bot message(s) written`);
}

/** After a jump/reset: rebuild the room to exactly what exists at T. */
function rebuildRoom(T: number, now: number) {
  const room = useRoom.getState();
  let c = 0;
  while (c < scriptedChat.length && scriptedChat[c].writtenAt <= T) c++;
  const scripted = scriptedChat.slice(0, c).map(toRoomMessage);
  const own = room.messages.filter((m) => m.authorId === "me" && m.writtenAt <= T);
  const all = [...scripted, ...own].sort((a, b) => a.writtenAt - b.writtenAt);
  room.replaceAll(all, c);
  annotator.enqueue(
    all.filter((m) => !m.annotation),
    now,
  );
  annotator.pump(now, true);
}

// ---------------------------------------------------------------- per-viewer update
function rebuildViewer(reg: ViewerReg) {
  reg.releasedSet = new Set();
  reg.everHeld = new Set();
  const s = reg.store.getState();
  if (reg.followsSettings) reg.adsKey = settingsAdsKey();
  const ads = scheduledAds(reg.adsKey);
  const baseDelay = reg.followsSettings ? delayForMode(useSettings.getState()) : s.baseDelay;
  reg.store.setState({
    ads,
    baseDelay,
    released: [],
    vault: [],
    visibleIdx: -1,
    missedBallIds: [],
    stats: { held: 0, spoiled: 0, missed: 0, recapped: 0 },
  });
  updateViewer(reg, useMatch.getState().T, true);
}

function emit(reg: ViewerReg, e: Omit<ViewerEvent, "seq">) {
  reg.seq += 1;
  const ev = { ...e, seq: reg.seq };
  reg.store.setState({ lastEvent: ev });
  reg.bus.emit(ev);
}

function updateViewer(reg: ViewerReg, T: number, catchUp: boolean) {
  const s = reg.store.getState();

  // Follow settings changes (re-sync, mode switch, platform change).
  if (reg.followsSettings) {
    const st = useSettings.getState();
    const key = settingsAdsKey();
    if (key !== reg.adsKey) {
      reg.adsKey = key;
      reg.store.setState({
        ads: [...scheduledAds(key), ...s.ads.filter((a) => a.source !== "schedule")],
      });
    }
    const want = delayForMode(st);
    if (want !== s.baseDelay) resync(reg.store, want);
  }

  const cur = reg.store.getState();
  const stream = computeStream(T, cur.baseDelay, cur.ads);
  const replaceAdStart = stream.activeAd?.kind === "replace" ? stream.activeAd.startT : null;

  // Ad transitions.
  let adEnded: ViewerAd | null = null;
  if (cur.activeAd?.id !== stream.activeAd?.id) {
    if (cur.activeAd) adEnded = cur.activeAd;
    if (stream.activeAd) {
      emit(reg, {
        kind: "ad-start",
        silent: catchUp,
        ad: { kind: stream.activeAd.kind, durationSec: stream.activeAd.durationSec, missed: [] },
      });
      log("ad", `${cur.id}: ${stream.activeAd.kind} ad started`);
    }
  }
  let missed = cur.missedBallIds;
  let stats = cur.stats;
  let endedInfo: ViewerEvent["ad"] | undefined;
  if (adEnded) {
    const ended = cur.ads.find((a) => a.id === adEnded!.id) ?? adEnded;
    const newly = missedBallIds(ended, balls, stream.P).filter((id) => !missed.includes(id));
    endedInfo = {
      kind: ended.kind,
      durationSec: ended.durationSec,
      missed: newly,
      autoEnded: ended.autoEnded,
    };
    missed = [...missed, ...newly];
    stats = { ...stats, missed: stats.missed + newly.length };
    log("ad", `${cur.id}: ad ended, missed ${newly.join(", ") || "nothing"}`);
  }

  // Visible balls.
  let visibleIdx = -1;
  for (let i = 0; i < balls.length; i++) {
    if (isBallVisible(balls[i].t, stream)) visibleIdx = i;
    else break;
  }

  // Chat release.
  const messages = useRoom.getState().messages;
  const newEntries: ReleasedEntry[] = [];
  let vault: string[] = [];
  if (cur.naive) {
    // Plain watch-along chat: everything shows the moment it is written.
    for (const m of messages) {
      if (reg.releasedSet.has(m.id)) continue;
      reg.releasedSet.add(m.id);
      const a = m.annotation ?? annotateLocally(m);
      const b = a.isSpoiler && a.anchorBallId ? ballById.get(a.anchorBallId) : undefined;
      const earlyBy = b && b.t > stream.P ? Math.round(b.t - stream.P) : undefined;
      if (earlyBy) stats = { ...stats, spoiled: stats.spoiled + 1 };
      newEntries.push({ id: m.id, unlocked: false, peeked: false, earlyBy });
    }
  } else {
    const peek = reg.followsSettings ? useSettings.getState().peek : false;
    const view: ViewerView = { P: stream.P, replaceAdStart, peek };
    const r = computeRelease(messages, ballIndex, view, reg.releasedSet);
    // Max 8 pop in at once; the rest collapse into "+N more reactions to 16.3".
    // Catch-up passes (jumps, returning to the tab) show the backlog as-is: no burst grouping.
    const plan = catchUp ? { collapsed: [] } : planReveal(r.released);
    const groupOf = new Map<string, string>();
    for (const g of plan.collapsed)
      for (const id of g.ids) groupOf.set(id, `${reg.seq}:${g.ballId ?? "general"}`);
    for (const m of r.released) {
      reg.releasedSet.add(m.id);
      const gate = resolveGate(m, ballIndex);
      const peeked = peek && !isGateOpen(gate, { ...view, peek: false });
      newEntries.push({
        id: m.id,
        unlocked: reg.everHeld.has(m.id),
        peeked,
        group: groupOf.get(m.id),
        ballId: gate.kind === "ball" ? gate.ballId : (m.annotation?.anchorBallId ?? null),
      });
    }
    const byId = new Map(messages.map((m) => [m.id, m]));
    for (const id of r.held) if (byId.get(id)?.annotation) reg.everHeld.add(id);
    vault = r.held;
    stats = { ...stats, held: reg.everHeld.size };
  }

  // Ball events at this viewer's playhead.
  if (visibleIdx > cur.visibleIdx) {
    const fresh = balls.slice(cur.visibleIdx + 1, visibleIdx + 1);
    log("ball", `${cur.id} sees ${fresh.map((b) => b.id).join(", ")}`);
    const flood = catchUp || adEnded !== null || fresh.length > 2;
    if (flood) emit(reg, { kind: "catch-up", ballId: fresh[fresh.length - 1].id, silent: true });
    else for (const b of fresh) emit(reg, { kind: "ball", ballId: b.id });
  }
  if (adEnded) emit(reg, { kind: "ad-end", silent: catchUp, ad: endedInfo });

  const patch: Partial<typeof cur> = {};
  if (cur.P !== stream.P) patch.P = stream.P;
  if (cur.delay !== stream.delay) patch.delay = stream.delay;
  if (cur.activeAd?.id !== stream.activeAd?.id) patch.activeAd = stream.activeAd;
  if (cur.visibleIdx !== visibleIdx) patch.visibleIdx = visibleIdx;
  if (newEntries.length) patch.released = [...cur.released, ...newEntries];
  if (!cur.naive && (vault.length !== cur.vault.length || vault.some((v, i) => v !== cur.vault[i])))
    patch.vault = vault;
  if (missed !== cur.missedBallIds) patch.missedBallIds = missed;
  if (stats !== cur.stats) patch.stats = stats;
  if (Object.keys(patch).length) reg.store.setState(patch);
}

// ---------------------------------------------------------------- actions
/** Re-sync: new measured delay. Ends a running ad, absorbs past pause ads. */
export function resync(store: ViewerStore, newDelay: number) {
  const s = store.getState();
  const T = useMatch.getState().T;
  const d = clampDelay(newDelay);
  const P = computeStream(T, s.baseDelay, s.ads).P;
  const ads = s.ads.map((a) => {
    if (a.kind === "pause" && a.startT <= P) return { ...a, absorbed: true };
    if (a.durationSec === null) return { ...a, durationSec: Math.max(0, P - a.startT) };
    return a;
  });
  store.setState({ baseDelay: d, ads });
  const reg = viewers.get(s.id);
  if (reg) emit(reg, { kind: "resync" });
  log("sync", `${s.id}: delay ${s.baseDelay}s → ${d}s`);
}

/** Start an ad on a viewer's stream now (AD button or Director Panel). */
export function startAd(
  store: ViewerStore,
  kind: "replace" | "pause",
  durationSec: number | null,
  source: "manual" | "director",
) {
  const s = store.getState();
  const T = useMatch.getState().T;
  const { P, activeAd } = computeStream(T, s.baseDelay, s.ads);
  if (activeAd) return;
  const ad: ViewerAd = {
    id: `${source}-${Math.round(T * 10)}`,
    kind,
    startT: P,
    durationSec,
    source,
  };
  store.setState({ ads: [...s.ads, ad] });
  log("ad", `${s.id}: ${source} ${kind} ad (${durationSec ?? "open"}s)`);
}

/** Manual ads end automatically if the fan forgets "I'm back". */
export const MANUAL_AD_MAX_SEC = 90;

/**
 * End an open-ended (manual) ad: "I'm back".
 * `as`: did the stream skip ahead (replace: balls were missed) or pick up where
 * it paused (pause: nothing missed, the delay grew by the ad's length)?
 * While the ad runs we treat it as replace, which hides everything from its
 * start: safe either way.
 */
export function endManualAd(
  store: ViewerStore,
  as: "replace" | "pause" = "replace",
  autoEnded = false,
) {
  const s = store.getState();
  const T = useMatch.getState().T;
  const { P } = computeStream(T, s.baseDelay, s.ads);
  store.setState({
    ads: s.ads.map((a) =>
      a.durationSec === null
        ? { ...a, kind: as, durationSec: Math.max(0.1, P - a.startT), autoEnded }
        : a,
    ),
  });
  log("ad", `${s.id}: manual ad ended as ${as}${autoEnded ? " (auto, 90s)" : ""}`);
}

function autoEndForgottenAds(reg: ViewerReg, T: number) {
  const s = reg.store.getState();
  const open = s.ads.find((a) => a.durationSec === null);
  if (!open) return;
  const { P } = computeStream(T, s.baseDelay, s.ads);
  if (P - open.startT >= MANUAL_AD_MAX_SEC) endManualAd(reg.store, "replace", true);
}

/** Send a message as the viewer. `key` is an idempotency key from the composer. */
export function sendOwn(text: string, key: string, opts: { pending?: boolean } = {}) {
  const T = useMatch.getState().T;
  const st = useSettings.getState();
  const msg: RoomMessage = {
    id: key,
    authorId: "me",
    text,
    writtenAt: T,
    authorDelay: mainViewer.getState().delay,
    isOwn: true,
    annotation: null,
    atGround: st.mode === "stadium",
    pending: opts.pending,
  };
  useRoom.getState().add([msg]);
  annotator.enqueue([msg], performance.now());
  log("chat", `you: ${text.slice(0, 40)}`);
}

/**
 * Demo: post a message as one of the room's fans (e.g. Priya at the ground,
 * delay 0). It goes through the same annotator and release rules as any chat.
 */
export function sendAsFan(fanId: string, text: string) {
  const fan = fanById.get(fanId);
  if (!fan || !text.trim()) return;
  const msg: RoomMessage = {
    id: `live-${fanId}-${Date.now().toString(36)}`,
    authorId: fanId,
    text: text.trim().slice(0, 200),
    writtenAt: useMatch.getState().T,
    authorDelay: fan.delay,
    annotation: null,
    atGround: fan.mode === "stadium",
  };
  useRoom.getState().add([msg]);
  annotator.enqueue([msg], performance.now());
  log("chat", `${fan.name} (director): ${msg.text.slice(0, 40)}`);
}

/** Share of the room that is further behind than this viewer (for the composer hint). */
export function shareOfRoomBehind(delay: number): number {
  const fans = [...fanById.values()];
  return fans.filter((f) => f.delay > delay).length / fans.length;
}

// ---------------------------------------------------------------- tick
let lastEpoch = -1;

export function tick(realDt: number, catchUp = false) {
  ensureMainViewer();
  const now = typeof performance !== "undefined" ? performance.now() : 0;
  const m = useMatch.getState();
  m.advance(realDt);
  const { T, epoch } = useMatch.getState();
  if (epoch !== lastEpoch) {
    lastEpoch = epoch;
    rebuildRoom(T, now);
    viewers.forEach(rebuildViewer);
    return;
  }
  emitBots(T, now);
  annotator.pump(now, catchUp);
  viewers.forEach((reg) => {
    autoEndForgottenAds(reg, T);
    updateViewer(reg, T, catchUp);
  });
}

/** Full reset of the demo (Director Panel / settings). */
export function resetDemo() {
  useRoom.getState().replaceAll([], 0);
  useRecap.getState().reset();
  useMatch.getState().reset();
  tick(0);
}

// ---------------------------------------------------------------- scheduler
export const TICK_MS = 250;
let rafId = 0;
let lastTickAt = 0;
let users = 0;

function frame(now: number) {
  if (now - lastTickAt >= TICK_MS) {
    const dt = (now - lastTickAt) / 1000;
    lastTickAt = now;
    tick(Math.min(dt, 1));
  }
  rafId = requestAnimationFrame(frame);
}

function onVisibility() {
  if (document.hidden) {
    cancelAnimationFrame(rafId);
  } else {
    // One batched catch-up pass for the time we were away: no animation flood.
    const now = performance.now();
    const dt = (now - lastTickAt) / 1000;
    lastTickAt = now;
    tick(dt, dt > 1);
    rafId = requestAnimationFrame(frame);
  }
}

/** Start the shared scheduler (ref-counted; call the returned function to stop). */
export function startScheduler(): () => void {
  users += 1;
  if (users === 1) {
    lastTickAt = performance.now();
    tick(0);
    rafId = requestAnimationFrame(frame);
    document.addEventListener("visibilitychange", onVisibility);
  }
  return () => {
    users -= 1;
    if (users === 0) {
      cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", onVisibility);
    }
  };
}

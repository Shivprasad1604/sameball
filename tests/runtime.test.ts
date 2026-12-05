import { beforeEach, describe, expect, it } from "vitest";
import {
  tick,
  resetDemo,
  registerViewer,
  resync,
  sendOwn,
  startAd,
  endManualAd,
} from "@/lib/runtime/runtime";
import { useMatch, END_T } from "@/lib/store/match";
import { useRoom } from "@/lib/store/room";
import { useSettings } from "@/lib/store/settings";
import { createViewerStore, mainViewer } from "@/lib/store/viewer";
import { ballById, balls, scriptedChat } from "@/lib/data";
import labelsJson from "@/data/scripted_chat.labels.json";

const labelById = new Map(labelsJson.labels.map((l) => [l.id, l]));

function runTo(T: number, step = 0.25) {
  const m = useMatch.getState();
  m.setPlaying(true);
  while (useMatch.getState().T < Math.min(T, END_T)) tick(step);
}

describe("runtime (fallback mode, whole match)", () => {
  beforeEach(() => {
    useSettings.getState().reset();
    useSettings
      .getState()
      .set({ mode: "screen", platform: "streaming", baseDelay: 40, onboarded: true });
    resetDemo();
  });

  it("main viewer never sees a labelled spoiler before its ball; naive viewer gets spoiled", () => {
    const naive = createViewerStore("naive-test", true, 40);
    registerViewer(naive, false, "streaming");
    const seenAt = new Map<string, number>();
    const m = useMatch.getState();
    m.setPlaying(true);
    while (useMatch.getState().T < END_T) {
      tick(0.25);
      const v = mainViewer.getState();
      for (const r of v.released) {
        if (seenAt.has(r.id)) continue;
        seenAt.set(r.id, v.P);
        const l = labelById.get(r.id);
        if (l?.isSpoiler && l.anchorBallId) {
          expect(v.P).toBeGreaterThanOrEqual(ballById.get(l.anchorBallId)!.t);
        }
      }
    }
    // All scripted messages released by the end.
    expect(seenAt.size).toBe(scriptedChat.length);
    const nv = naive.getState();
    expect(nv.stats.spoiled).toBeGreaterThan(20);
    expect(nv.stats.missed).toBe(3); // 17.5, 17.6, 18.1 in the streaming ad
    expect(mainViewer.getState().missedBallIds).toEqual(["17.5", "17.6", "18.1"]);
    expect(mainViewer.getState().stats.held).toBeGreaterThan(50);
  });

  it("pause ad during the strategic timeout grows the delay by 30s", () => {
    runTo(ballById.get("16.6")!.t + 40 + 12 + 5); // inside the pause ad on a 40s stream
    expect(mainViewer.getState().activeAd?.kind).toBe("pause");
    runTo(ballById.get("16.6")!.t + 40 + 12 + 40);
    expect(mainViewer.getState().activeAd).toBeNull();
    expect(mainViewer.getState().delay).toBe(70);
  });

  it("stadium mode: delay 0, everything others write is visible at once", () => {
    useSettings.getState().set({ mode: "stadium" });
    runTo(ballById.get("16.3")!.t + 10);
    const v = mainViewer.getState();
    expect(v.delay).toBe(0);
    expect(v.visibleIdx).toBe(balls.findIndex((b) => b.id === "16.3"));
  });

  it("re-sync to a smaller delay releases what is now due; shown messages stay", () => {
    runTo(ballById.get("16.3")!.t + 20);
    const before = mainViewer.getState().released.length;
    expect(mainViewer.getState().vault.length).toBeGreaterThan(0);
    useSettings.getState().set({ baseDelay: 5 });
    tick(0.25);
    const v = mainViewer.getState();
    expect(v.released.length).toBeGreaterThan(before);
    expect(v.released.some((r) => r.unlocked)).toBe(true);
    useSettings.getState().set({ baseDelay: 60 });
    tick(0.25);
    expect(mainViewer.getState().released.length).toBeGreaterThanOrEqual(v.released.length);
  });

  it("own messages show immediately and are idempotent", () => {
    runTo(50);
    sendOwn("come on India", "key-1");
    sendOwn("come on India", "key-1");
    tick(0.25);
    expect(useRoom.getState().messages.filter((m) => m.id === "key-1")).toHaveLength(1);
    expect(mainViewer.getState().released.some((r) => r.id === "key-1")).toBe(true);
  });

  it("manual AD button: balls during the ad are missed and messages about them wait", () => {
    const v = createViewerStore("manual-test", false, 10);
    registerViewer(v);
    runTo(ballById.get("16.3")!.t + 10 - 15); // P just before 16.3
    startAd(v, "replace", null, "manual");
    runTo(ballById.get("16.3")!.t + 10 + 20);
    expect(v.getState().activeAd).not.toBeNull();
    expect(v.getState().released.every((r) => labelById.get(r.id)?.anchorBallId !== "16.3")).toBe(
      true,
    );
    endManualAd(v);
    tick(0.25);
    expect(v.getState().missedBallIds).toContain("16.3");
    resync(v, 10);
  });

  it("jumping backwards rebuilds cleanly", () => {
    runTo(700);
    useMatch.getState().jumpToBall("16.3");
    tick(0);
    const v = mainViewer.getState();
    expect(useMatch.getState().T).toBe(ballById.get("16.3")!.t - 6);
    expect(useRoom.getState().messages.every((m) => m.writtenAt <= useMatch.getState().T)).toBe(
      true,
    );
    expect(v.visibleIdx).toBeLessThan(balls.findIndex((b) => b.id === "16.3"));
  });
});

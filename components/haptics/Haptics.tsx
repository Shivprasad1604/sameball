"use client";
/**
 * useHaptics: buzzes the phone when a ball reaches this fan's playhead (never
 * ahead). Catch-up passes only buzz for the latest ball, so a backlog never
 * turns into a long vibration. HapticLegend: on/off switch, the patterns,
 * and a "try it" button for each.
 */
import { useCallback, useEffect, useState } from "react";
import { useViewerEvents } from "@/lib/runtime/hooks";
import { useSettings } from "@/lib/store/settings";
import { ballById } from "@/lib/data";
import type { ViewerEvent } from "@/lib/store/viewer";
import { HAPTIC_LEGEND, buzz, canVibrate, hapticFor } from "@/lib/haptics";

export function useHaptics() {
  const on = useSettings((s) => s.hapticsOn);
  const onEvent = useCallback(
    (e: ViewerEvent) => {
      if (!on || !e.ballId || (e.kind !== "ball" && e.kind !== "catch-up")) return;
      const b = ballById.get(e.ballId);
      const k = b && hapticFor(b);
      if (k) buzz(k);
    },
    [on],
  );
  useViewerEvents(onEvent);
}

export function HapticLegend() {
  const on = useSettings((s) => s.hapticsOn);
  const set = useSettings((s) => s.set);
  const [supported, setSupported] = useState(true);
  useEffect(() => setSupported(canVibrate()), []);

  return (
    <section aria-label="Haptics" className="sticker p-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-extrabold">📳 Haptics</h2>
        <label className="flex min-h-10 items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            checked={on}
            onChange={(e) => set({ hapticsOn: e.target.checked })}
            className="size-5"
          />
          Vibrate on big moments
        </label>
      </div>
      {!supported && (
        <p className="mt-1 text-xs text-yellow" role="status">
          This device or browser can&apos;t vibrate (iPhones and most laptops can&apos;t). Try it on
          an Android phone.
        </p>
      )}
      <ul className="mt-2 grid grid-cols-2 gap-1.5 text-sm sm:grid-cols-3">
        {HAPTIC_LEGEND.map((h) => (
          <li key={h.kind}>
            <button
              onClick={() => buzz(h.kind)}
              disabled={!supported}
              className="flex min-h-11 w-full flex-col items-start rounded-xl border-2 border-black bg-surface-2 px-2 py-1 text-left disabled:opacity-60"
              aria-label={`${h.label}: ${h.feel}. Try it`}
            >
              <span className="font-semibold">{h.label}</span>
              <span className="text-xs text-muted">{h.feel}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

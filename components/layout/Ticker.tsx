"use client";
/** Slow marquee of funny, kind, situation-aware lines (facts only from the playhead). */
import { useMemo } from "react";
import { useSituation } from "@/lib/runtime/hooks";

const evergreen = [
  "Gilli is sweating 💦",
  "3 uncles have predicted a six 🧓",
  "Somebody's mum has started praying 🙏",
  "Snacks consumed this over: too many 🍿",
  "Remote control held hostage by dad 📺",
  "Your chat is synced to YOUR screen. Breathe. 🫁",
];

export function Ticker() {
  const s = useSituation();
  const lines = useMemo(() => {
    const out: string[] = [];
    if (s.won) out.push("WE WATCHED IT TOGETHER, AT OUR OWN MOMENTS 🎉");
    else if (s.requiredRate !== null) {
      out.push(`Need ${s.need} off ${s.ballsLeft} 🎯`);
      if (s.requiredRate > 9)
        out.push(`Required rate ${s.requiredRate.toFixed(2)}: higher than petrol prices ⛽`);
      else out.push(`Required rate ${s.requiredRate.toFixed(2)}: chill, beta 😎`);
    }
    if (s.isLastOver) out.push("LAST OVER. Hide the breakables. 🫣");
    return [...out, ...evergreen];
  }, [s.won, s.requiredRate, s.need, s.ballsLeft, s.isLastOver]);
  const text = lines.join("   ✦   ");
  return (
    <div className="overflow-hidden border-b-2 border-black bg-yellow text-ink" aria-hidden="true">
      <div className="marquee flex w-max gap-8 py-1 text-sm font-bold whitespace-nowrap">
        <span>{text}</span>
        <span>{text}</span>
      </div>
    </div>
  );
}

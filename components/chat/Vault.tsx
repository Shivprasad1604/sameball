"use client";
/**
 * The vault counter: ONLY a number. Never the content, author, emoji or emotion
 * of a held message (even "😭 x7" would be a spoiler).
 */
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Gilli } from "@/components/mascot/Gilli";
import { Sheet, Toggle, Button } from "@/components/ui/primitives";
import { useViewer } from "@/lib/runtime/hooks";
import { useSettings } from "@/lib/store/settings";
import { useToasts } from "@/lib/store/toasts";
import { balls } from "@/lib/data";
import { mainViewer, type ViewerStore } from "@/lib/store/viewer";

const lines = [
  "They're from the future 🔮",
  "Gilli's guarding them 🛡️",
  "Your screen hasn't caught up yet ⏳",
  "No peeking (unless you want to) 🙈",
];

export function VaultCounter({
  store = mainViewer,
  onOpen,
}: {
  store?: ViewerStore;
  onOpen?: () => void;
}) {
  const count = useViewer((s) => s.vault.length, store);
  const idx = useViewer((s) => s.visibleIdx, store);
  const reduced = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((x) => x + 1), 4000);
    return () => clearInterval(id);
  }, []);
  const current = balls[idx]?.id;
  const line =
    i % 5 === 4 && current
      ? `Patience, your screen is still on ${current}`
      : lines[i % lines.length];
  if (count === 0) return null;
  return (
    <motion.button
      onClick={onOpen}
      animate={reduced ? undefined : { scale: [1, 1.04, 1] }}
      transition={{ duration: 1.6, repeat: Infinity }}
      className="flex w-full items-center gap-2 rounded-xl border-2 border-black bg-pink px-3 py-2 text-left text-ink shadow-[3px_3px_0_#000]"
      aria-label={`${count} reactions waiting for your screen. Open vault info.`}
      data-testid="vault-counter"
    >
      <span className="text-xl" aria-hidden="true">
        🔒
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-extrabold">
          <span data-testid="vault-count">{count}</span> reaction{count === 1 ? "" : "s"} waiting
          for your screen
        </span>
        <span className="block truncate text-xs font-semibold opacity-80">{line}</span>
      </span>
    </motion.button>
  );
}

export function VaultSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const peek = useSettings((s) => s.peek);
  const set = useSettings((s) => s.set);
  const push = useToasts((s) => s.push);
  const report = (what: "early" | "late") => {
    set({ resyncNudge: true });
    push({ text: `Thanks! Chat feels ${what}: tap the delay pill to re-sync 🔁`, tone: "yellow" });
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title="The vault 🔒">
      <div className="flex items-start gap-3">
        <Gilli mood="guarding" size={72} />
        <p>
          These fans are ahead of you. You&apos;ll see their reactions the moment your screen
          catches up. Nothing in here is shown, not even who wrote it.
        </p>
      </div>
      <div className="mt-4 border-t border-white/10 pt-3">
        <Toggle
          checked={peek}
          onChange={(v) => set({ peek: v })}
          label="Peek mode 👀"
          description="Show everything instantly. Spoilers get a 👀 tag. You asked for it!"
        />
      </div>
      <p className="mt-4 text-sm font-semibold">Does the chat feel out of sync?</p>
      <div className="mt-2 flex gap-2">
        <Button onClick={() => report("early")}>Chat feels early</Button>
        <Button onClick={() => report("late")}>Chat feels late</Button>
      </div>
    </Sheet>
  );
}

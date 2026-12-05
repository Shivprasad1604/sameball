"use client";
/**
 * Message composer with a spoiler hint: if the (local, rule-based) classifier
 * thinks the draft is a spoiler and someone in the room is behind, we say so.
 * The message is still sent; the timeline engine holds it for slower fans.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { annotateLocally } from "@/lib/ai/annotator";
import { canSend, MAX_SEND } from "@/lib/chat/format";
import { sendOwn, shareOfRoomBehind } from "@/lib/runtime/runtime";
import { useMatch } from "@/lib/store/match";
import { useViewer } from "@/lib/runtime/hooks";

const newKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? `me-${crypto.randomUUID()}`
    : `me-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export function Composer({
  onSend,
  disabledReason,
}: {
  /** Override sending (e.g. Stadium offline outbox). */
  onSend?: (text: string, key: string) => void;
  disabledReason?: string;
}) {
  const [draft, setDraft] = useState("");
  const [debounced, setDebounced] = useState("");
  const keyRef = useRef(newKey());
  const sending = useRef(false);
  const delay = useViewer((s) => s.delay);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(draft), 300);
    return () => clearTimeout(id);
  }, [draft]);

  const hint = useMemo(() => {
    if (!debounced.trim()) return null;
    const a = annotateLocally({
      text: debounced,
      writtenAt: useMatch.getState().T,
      authorDelay: delay,
    });
    if (!a.isSpoiler) return null;
    const share = shareOfRoomBehind(delay);
    if (share <= 0) return null;
    return Math.round(share * 100);
  }, [debounced, delay]);

  const submit = () => {
    if (!canSend(draft) || sending.current) return;
    sending.current = true; // guard against double submits; the key also dedupes
    const text = draft.trim();
    const key = keyRef.current;
    if (onSend) onSend(text, key);
    else sendOwn(text, key);
    setDraft("");
    keyRef.current = newKey();
    setTimeout(() => (sending.current = false), 150);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex flex-col gap-1.5"
    >
      {hint !== null && (
        <p
          className="rounded-lg bg-yellow/15 px-2 py-1 text-sm font-semibold text-yellow"
          role="status"
        >
          Heads up: {hint}% of the room hasn&apos;t seen this yet. We&apos;ll hold it for them 🤐
        </p>
      )}
      <div className="flex gap-2">
        <label htmlFor="composer" className="sr-only">
          Message the room
        </label>
        <input
          id="composer"
          value={draft}
          onChange={(e) => setDraft(e.target.value.slice(0, MAX_SEND))}
          maxLength={MAX_SEND}
          placeholder={disabledReason ?? "Say something to the room…"}
          autoComplete="off"
          className="min-h-12 min-w-0 flex-1 rounded-xl border-2 border-black bg-surface-2 px-3 placeholder:text-muted"
        />
        <button
          type="submit"
          disabled={!canSend(draft)}
          className="min-h-12 rounded-xl border-2 border-black bg-lime px-4 font-bold text-ink shadow-[3px_3px_0_#000] disabled:opacity-40"
        >
          Send
        </button>
      </div>
    </form>
  );
}

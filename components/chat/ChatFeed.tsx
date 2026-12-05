"use client";
/**
 * Released chat for one viewer: virtualised, sticks to the bottom, collapses
 * big batches into "+N more reactions to 16.3", and announces new messages
 * politely to screen readers (never held ones).
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useRoom, type RoomMessage } from "@/lib/store/room";
import { mainViewer, type ReleasedEntry, type ViewerStore } from "@/lib/store/viewer";
import { useViewer } from "@/lib/runtime/hooks";
import { fanById } from "@/lib/data";
import { formatChat } from "@/lib/chat/format";
import { ChatMessage } from "./ChatMessage";
import { Gilli } from "@/components/mascot/Gilli";

type Row =
  | { kind: "msg"; entry: ReleasedEntry; msg: RoomMessage }
  | { kind: "group"; key: string; count: number; ballId: string | null };

export function ChatFeed({
  store = mainViewer,
  renderExtra,
  className = "",
}: {
  store?: ViewerStore;
  /** Inject cards (e.g. Referee verdicts) after a message. */
  renderExtra?: (msgId: string) => ReactNode;
  className?: string;
}) {
  const released = useViewer((s) => s.released, store);
  const messages = useRoom((s) => s.messages);
  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const parentRef = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const [unread, setUnread] = useState(0);
  const firstRender = useRef(released.length);

  const rows = useMemo(() => {
    const out: Row[] = [];
    const seen = new Set<string>();
    for (const entry of released) {
      const msg = byId.get(entry.id);
      if (!msg) continue;
      if (entry.group && !open.has(entry.group)) {
        if (seen.has(entry.group)) {
          const g = out.find((r) => r.kind === "group" && r.key === entry.group);
          if (g && g.kind === "group") g.count += 1;
          continue;
        }
        seen.add(entry.group);
        out.push({ kind: "group", key: entry.group, count: 1, ballId: entry.ballId ?? null });
        continue;
      }
      out.push({ kind: "msg", entry, msg });
    }
    return out;
  }, [released, byId, open]);

  const v = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 76,
    overscan: 8,
  });

  useEffect(() => {
    if (!rows.length) return;
    if (atBottom.current) {
      v.scrollToIndex(rows.length - 1, { align: "end" });
      setUnread(0);
    } else setUnread((u) => u + 1);
  }, [rows.length, v]);

  const onScroll = () => {
    const el = parentRef.current;
    if (!el) return;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (atBottom.current) setUnread(0);
  };

  // Polite announcement of the newest released message.
  const last = released[released.length - 1];
  const lastMsg = last ? byId.get(last.id) : undefined;
  const announce = lastMsg
    ? `${lastMsg.authorId === "me" ? "You" : (fanById.get(lastMsg.authorId)?.name ?? "Fan")}: ${formatChat(lastMsg.text).text}`
    : "";

  return (
    <div className={`relative flex min-h-0 flex-1 flex-col ${className}`}>
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announce}
      </div>
      <div
        ref={parentRef}
        onScroll={onScroll}
        className="min-h-0 flex-1 overflow-y-auto px-2"
        role="log"
        aria-label="Chat, synced to your screen"
      >
        {rows.length === 0 ? (
          <div className="grid h-full place-items-center p-6 text-center text-muted">
            <div>
              <Gilli mood="sleepy" size={64} className="mx-auto" />
              <p className="mt-2">Too quiet. Somebody say &lsquo;bas ek six chahiye&rsquo;.</p>
            </div>
          </div>
        ) : (
          <div style={{ height: v.getTotalSize(), position: "relative" }}>
            {v.getVirtualItems().map((vi) => {
              const row = rows[vi.index];
              return (
                <div
                  key={row.kind === "msg" ? row.msg.id : row.key}
                  data-index={vi.index}
                  ref={v.measureElement}
                  className="absolute inset-x-0"
                  style={{ transform: `translateY(${vi.start}px)` }}
                >
                  {row.kind === "msg" ? (
                    <>
                      <ChatMessage
                        msg={row.msg}
                        entry={row.entry}
                        animate={vi.index >= firstRender.current - 1}
                      />
                      {renderExtra?.(row.msg.id)}
                    </>
                  ) : (
                    <button
                      onClick={() => setOpen((o) => new Set(o).add(row.key))}
                      className="my-1 w-full rounded-xl border-2 border-dashed border-lime/60 py-2 text-sm font-bold text-lime"
                    >
                      +{row.count} more reactions{row.ballId ? ` to ${row.ballId}` : ""} · show
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      {unread > 0 && (
        <button
          onClick={() => {
            atBottom.current = true;
            v.scrollToIndex(rows.length - 1, { align: "end" });
            setUnread(0);
          }}
          className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full border-2 border-black bg-lime px-3 py-1 text-sm font-bold text-ink shadow-[2px_2px_0_#000]"
        >
          New messages ↓
        </button>
      )}
    </div>
  );
}

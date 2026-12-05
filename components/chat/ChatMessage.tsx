"use client";
import { memo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { fanById } from "@/lib/data";
import { avatarColor, formatChat, tiltFor } from "@/lib/chat/format";
import type { RoomMessage } from "@/lib/store/room";
import type { ReleasedEntry } from "@/lib/store/viewer";
import { RefereeBadge } from "./RefereeBadge";
import { findPlayer } from "@/lib/referee/verify";

export const ChatMessage = memo(function ChatMessage({
  msg,
  entry,
  animate,
}: {
  msg: RoomMessage;
  entry: ReleasedEntry;
  animate: boolean;
}) {
  const reduced = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const fan = fanById.get(msg.authorId);
  const own = msg.authorId === "me";
  const name = own ? "You" : (fan?.name ?? "Fan");
  const f = formatChat(msg.text);
  const tilt = reduced ? 0 : tiltFor(msg.id);
  const isSpoiler = msg.annotation?.isSpoiler;

  return (
    <motion.div
      initial={animate && !reduced ? { scale: 0.6, opacity: 0, y: 12 } : false}
      animate={{ scale: 1, opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 420, damping: 20 }}
      className={`flex gap-2 py-1 ${own ? "flex-row-reverse" : ""}`}
    >
      {!own && (
        <span
          aria-hidden="true"
          className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-black text-xs font-extrabold text-ink"
          style={{ background: avatarColor(fan?.avatarSeed ?? msg.authorId) }}
        >
          {name.slice(0, 1)}
        </span>
      )}
      <div
        className={`relative max-w-[85%] rounded-2xl border-2 border-black px-3 py-2 shadow-[3px_3px_0_#000] ${own ? "bg-lime/90 text-ink" : "bg-surface"} ${entry.unlocked && animate ? "unlocked-shimmer" : ""} ${entry.unlocked ? "outline-2 outline-lime/60" : ""}`}
        style={{ transform: `rotate(${tilt}deg)` }}
      >
        <p className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className={`font-bold ${own ? "text-ink" : "text-text"}`}>{name}</span>
          {fan?.badge === "HOST" && (
            <span className="rounded bg-pink px-1 text-[10px] font-extrabold text-ink">HOST</span>
          )}
          {msg.atGround && (
            <span className="rounded bg-blue px-1 text-[10px] font-bold text-white">
              🏟️ at the ground
            </span>
          )}
          {fan?.mode === "ears" && <span className="text-[10px] text-muted">🎧 listening</span>}
          {entry.unlocked && entry.ballId && (
            <span className="rounded-md border border-black bg-lime px-1 font-mono text-[10px] font-bold text-ink">
              🔓 {entry.ballId}
            </span>
          )}
          {entry.peeked && isSpoiler && <span title="Peeked early">👀</span>}
          {entry.earlyBy !== undefined && (
            <span className="rounded bg-[#ff5d5d] px-1 text-[10px] font-extrabold text-ink">
              SPOILED · {entry.earlyBy}s early
            </span>
          )}
          {msg.pending && <span className="text-[10px] text-muted">sending…</span>}
        </p>
        <p
          className={`mt-0.5 break-words ${own ? "text-ink" : ""}`}
          lang={/[ऀ-ॿ]/.test(f.text) ? "hi" : undefined}
        >
          {expanded ? f.full : f.text}
          {f.truncated && (
            <button
              className="ml-1 text-xs font-bold underline"
              onClick={() => setExpanded((e) => !e)}
              aria-expanded={expanded}
            >
              {expanded ? "less" : "more"}
            </button>
          )}
        </p>
        {/* Only claims about a player in the stats file: match-situation remarks
            ("48 needed off 30") are not the referee's business. */}
        {msg.annotation?.claim && (findPlayer(msg.annotation.claim) || findPlayer(msg.text)) && (
          <RefereeBadge claim={msg.annotation.claim} />
        )}
      </div>
    </motion.div>
  );
});

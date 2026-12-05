"use client";
/**
 * Gilli: an original mascot. A white T20 ball with googly eyes and its seam as
 * a stitched mouth. Pure SVG + Motion; every state has a reduced-motion version
 * (static pose, no looping movement).
 */
import { motion, useReducedMotion, type TargetAndTransition } from "motion/react";

export type GilliMood = "idle" | "nervous" | "shocked" | "party" | "sleepy" | "guarding" | "crying";

const BODY = "#FFF4E0";
const STITCH = "#FF3DA5";
const INK = "#0B0B12";

interface Props {
  mood?: GilliMood;
  size?: number;
  className?: string;
  /** Accessible label. Decorative by default. */
  label?: string;
}

const bodyMotion: Record<GilliMood, TargetAndTransition> = {
  idle: { y: [0, -3, 0], transition: { duration: 2.4, repeat: Infinity, ease: "easeInOut" } },
  nervous: { x: [0, -1.5, 1.5, -1, 0], transition: { duration: 0.35, repeat: Infinity } },
  shocked: { scale: [1, 1.12, 1], transition: { duration: 0.35 } },
  party: { rotate: [0, 360], transition: { duration: 1.6, repeat: Infinity, ease: "linear" } },
  sleepy: { y: [0, 1.5, 0], transition: { duration: 3.2, repeat: Infinity, ease: "easeInOut" } },
  guarding: { y: [0, -1.5, 0], transition: { duration: 1.8, repeat: Infinity, ease: "easeInOut" } },
  crying: { y: [0, 1, 0], transition: { duration: 0.6, repeat: Infinity } },
};

export function Gilli({ mood = "idle", size = 56, className, label }: Props) {
  const reduced = useReducedMotion();
  const eyesClosed = mood === "sleepy";
  const pupilR = mood === "shocked" ? 2.2 : 4.2;
  const eyeR = mood === "shocked" ? 11 : 9.5;

  return (
    <motion.svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={className}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      animate={reduced ? undefined : bodyMotion[mood]}
      style={{ overflow: "visible" }}
    >
      {/* shadow */}
      <ellipse cx="50" cy="96" rx="26" ry="4" fill="#000" opacity="0.35" />
      {/* ball */}
      <circle cx="50" cy="50" r="40" fill={BODY} stroke={INK} strokeWidth="4" />
      {/* seam: upper arc (decorative stitching) */}
      <path
        d="M18 34 Q50 22 82 34"
        fill="none"
        stroke={STITCH}
        strokeWidth="2.5"
        strokeDasharray="3 3"
      />

      {/* eyes */}
      {eyesClosed ? (
        <g stroke={INK} strokeWidth="3.5" strokeLinecap="round">
          <path d="M28 46 Q36 51 44 46" fill="none" />
          <path d="M56 46 Q64 51 72 46" fill="none" />
        </g>
      ) : (
        <g>
          <circle cx="36" cy="46" r={eyeR} fill="#fff" stroke={INK} strokeWidth="3" />
          <circle cx="64" cy="46" r={eyeR} fill="#fff" stroke={INK} strokeWidth="3" />
          <motion.g
            animate={
              reduced || mood !== "idle"
                ? undefined
                : { x: [0, 2, 0, -2, 0], transition: { duration: 4, repeat: Infinity } }
            }
          >
            <circle cx="37" cy="47" r={pupilR} fill={INK} />
            <circle cx="65" cy="47" r={pupilR} fill={INK} />
          </motion.g>
          {/* blink */}
          {!reduced && mood === "idle" && (
            <motion.g
              initial={{ scaleY: 0 }}
              animate={{ scaleY: [0, 0, 1, 0] }}
              transition={{ duration: 4, times: [0, 0.9, 0.95, 1], repeat: Infinity }}
              style={{ transformOrigin: "50px 46px" }}
            >
              <rect x="25" y="36" width="22" height="20" rx="10" fill={BODY} />
              <rect x="53" y="36" width="22" height="20" rx="10" fill={BODY} />
            </motion.g>
          )}
        </g>
      )}

      {/* mouth: the seam */}
      {mood === "shocked" ? (
        <ellipse cx="50" cy="70" rx="6" ry="8" fill={INK} />
      ) : mood === "crying" || mood === "nervous" ? (
        <path
          d="M34 74 Q50 64 66 74"
          fill="none"
          stroke={STITCH}
          strokeWidth="3.5"
          strokeLinecap="round"
        />
      ) : (
        <path
          d="M30 64 Q50 80 70 64"
          fill="none"
          stroke={STITCH}
          strokeWidth="3.5"
          strokeLinecap="round"
        />
      )}
      {/* stitch ticks on the mouth */}
      {mood !== "shocked" && (
        <g stroke={STITCH} strokeWidth="2" strokeLinecap="round">
          {[36, 43, 50, 57, 64].map((x) => (
            <line
              key={x}
              x1={x}
              y1={mood === "crying" || mood === "nervous" ? 66 : 67}
              x2={x}
              y2={mood === "crying" || mood === "nervous" ? 72 : 74}
            />
          ))}
        </g>
      )}

      {/* extras per mood */}
      {mood === "nervous" && (
        <motion.path
          d="M84 22 Q88 30 84 34 Q80 30 84 22 Z"
          fill="#7cc7ff"
          stroke={INK}
          strokeWidth="1.5"
          animate={reduced ? undefined : { y: [0, 6, 0], opacity: [1, 0.6, 1] }}
          transition={{ duration: 1.2, repeat: Infinity }}
        />
      )}
      {mood === "crying" && (
        <g fill="#7cc7ff" stroke={INK} strokeWidth="1.2">
          <motion.ellipse
            cx="30"
            cy="60"
            rx="3"
            ry="5"
            animate={reduced ? undefined : { y: [0, 14], opacity: [1, 0] }}
            transition={{ duration: 1, repeat: Infinity }}
          />
          <motion.ellipse
            cx="70"
            cy="60"
            rx="3"
            ry="5"
            animate={reduced ? undefined : { y: [0, 14], opacity: [1, 0] }}
            transition={{ duration: 1, repeat: Infinity, delay: 0.5 }}
          />
        </g>
      )}
      {mood === "party" && (
        <g>
          <rect x="22" y="38" width="26" height="14" rx="5" fill={INK} />
          <rect x="52" y="38" width="26" height="14" rx="5" fill={INK} />
          <rect x="46" y="42" width="8" height="3" fill={INK} />
          <path d="M26 41 L34 41" stroke="#C6FF3D" strokeWidth="2" />
        </g>
      )}
      {mood === "sleepy" && (
        <motion.text
          x="78"
          y="20"
          fontSize="16"
          fontWeight="800"
          fill="#C6FF3D"
          stroke={INK}
          strokeWidth="0.8"
          animate={reduced ? undefined : { y: [0, -6, 0], opacity: [1, 0.4, 1] }}
          transition={{ duration: 2.4, repeat: Infinity }}
        >
          z
        </motion.text>
      )}
      {mood === "guarding" && (
        <g transform="translate(58 58)">
          <rect
            x="0"
            y="10"
            width="26"
            height="22"
            rx="4"
            fill="#FF3DA5"
            stroke={INK}
            strokeWidth="3"
          />
          <path d="M5 11 V5 a8 8 0 0 1 16 0 V11" fill="none" stroke={INK} strokeWidth="3.5" />
          <circle cx="13" cy="21" r="3" fill={INK} />
        </g>
      )}
    </motion.svg>
  );
}

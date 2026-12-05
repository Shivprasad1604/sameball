/**
 * Zod schemas for every data file in /data. Data is validated at load time so a
 * malformed file fails loudly instead of showing a fan wrong facts.
 */
import { z } from "zod";

export const BallTag = z.enum([
  "dot",
  "single",
  "boundary",
  "six",
  "wicket",
  "dropped_catch",
  "milestone",
  "review",
  "pressure",
  "last_over",
  "extra",
  "result",
]);
export type BallTag = z.infer<typeof BallTag>;

export const TeamCode = z.enum(["IND", "AUS"]);
export type TeamCode = z.infer<typeof TeamCode>;

export const ReviewSchema = z.object({
  by: z.enum(["batting", "bowling"]),
  originalDecision: z.enum(["out", "not_out"]),
  outcome: z.enum(["upheld", "overturned"]),
  /** Evidence may be missing (e.g. tracking not yet available). */
  evidence: z
    .object({
      pitching: z.enum(["in_line", "outside_off", "outside_leg"]),
      impact: z.enum(["in_line", "outside", "umpires_call"]),
      wickets: z.enum(["hitting", "missing", "umpires_call"]),
      ultraedge: z.enum(["no_spike", "spike", "n/a"]),
    })
    .nullable(),
});
export type Review = z.infer<typeof ReviewSchema>;

export const DeliverySchema = z.object({
  id: z.string().regex(/^\d{1,2}\.\d(wd|nb)?$/),
  t: z.number().nonnegative(),
  over: z.number().int().min(0).max(19),
  ball: z.number().int().min(1).max(6),
  legal: z.boolean(),
  bowler: z.string(),
  striker: z.string(),
  nonStriker: z.string(),
  /** Runs off the bat. */
  runs: z.number().int().min(0).max(7),
  extras: z
    .object({ type: z.enum(["wide", "noball", "legbye", "bye"]), runs: z.number().int().min(1) })
    .nullable(),
  wicket: z
    .object({
      kind: z.enum(["lbw", "caught", "bowled", "runout", "stumped"]),
      batter: z.string(),
      fielder: z.string().optional(),
    })
    .nullable(),
  review: ReviewSchema.nullable(),
  delivery: z.object({
    line: z.enum(["off", "middle", "leg", "wide_off", "wide_leg"]),
    length: z.enum(["yorker", "full", "good", "short", "bouncer"]),
    pace: z.enum(["fast", "medium", "spin"]),
    speedKph: z.number().optional(),
  }),
  shot: z
    .object({
      angleDeg: z.number().min(0).max(360),
      distance: z.enum(["infield", "outfield", "boundary", "six"]),
      type: z.string(),
    })
    .nullable(),
  tags: z.array(BallTag),
  scoreAfter: z.object({ runs: z.number().int(), wickets: z.number().int().min(0).max(10) }),
  commentary: z.string().min(1),
});
export type Delivery = z.infer<typeof DeliverySchema>;

export const FieldChangeSchema = z.object({
  t: z.number(),
  beforeBallId: z.string(),
  team: TeamCode,
  change: z.string(),
  text: z.string(),
});
export type FieldChange = z.infer<typeof FieldChangeSchema>;

export const BowlingChangeSchema = z.object({
  t: z.number(),
  beforeOver: z.number().int(),
  bowler: z.string(),
  text: z.string(),
});
export type BowlingChange = z.infer<typeof BowlingChangeSchema>;

export const StoppageSchema = z.object({
  t: z.number(),
  kind: z.enum(["strategic_timeout", "drinks", "injury", "review", "sightscreen", "rain"]),
  durationSec: z.number().nullable(),
  text: z.string(),
});
export type Stoppage = z.infer<typeof StoppageSchema>;

export const MatchSchema = z.object({
  id: z.string(),
  title: z.string(),
  demo: z.literal(true),
  battingTeam: TeamCode,
  bowlingTeam: TeamCode,
  target: z.number().int(),
  totalOvers: z.number().int(),
  start: z.object({
    overs: z.number().int(),
    runs: z.number().int(),
    wickets: z.number().int(),
    batters: z.record(z.string(), z.object({ runs: z.number().int(), balls: z.number().int() })),
  }),
  deliveries: z.array(DeliverySchema).min(1),
  fieldChanges: z.array(FieldChangeSchema),
  bowlingChanges: z.array(BowlingChangeSchema),
  stoppages: z.array(StoppageSchema),
  squads: z.object({ IND: z.array(z.string()), AUS: z.array(z.string()) }),
  result: z.object({ t: z.number(), winner: TeamCode, text: z.string() }),
});
export type Match = z.infer<typeof MatchSchema>;

export const PlatformProfile = z.enum(["tv", "cable", "streaming", "stadium", "ears"]);
export type PlatformProfile = z.infer<typeof PlatformProfile>;

export const AdKind = z.enum(["replace", "pause"]);
export type AdKind = z.infer<typeof AdKind>;

/**
 * Ad breaks are expressed in *content* time (the fan playhead P), so the same
 * break covers the same deliveries no matter what the fan's delay is.
 */
export const AdBreakSchema = z.object({
  startT: z.number(),
  durationSec: z.number().positive(),
  kind: AdKind,
});
export type AdBreak = z.infer<typeof AdBreakSchema>;

export const AdBreaksFileSchema = z.object({
  note: z.string().optional(),
  profiles: z.record(PlatformProfile, z.array(AdBreakSchema)),
});

export const PlayerStatsSchema = z.object({
  id: z.string(),
  name: z.string(),
  team: TeamCode,
  aliases: z.array(z.string()),
  role: z.enum(["batter", "bowler", "allrounder"]),
  matches: z.number().int(),
  runs: z.number().int(),
  strikeRate: z.number(),
  chaseStrikeRate: z.number(),
  avgVsPace: z.number(),
  avgVsSpin: z.number(),
  fiftiesInChases: z.number().int(),
  wickets: z.number().int().nullable(),
  deathOverEconomy: z.number().nullable(),
  catchesDroppedThisSeason: z.number().int(),
  lbwDismissalsThisYear: z.number().int(),
});
export type PlayerStats = z.infer<typeof PlayerStatsSchema>;

export const PlayerStatsFileSchema = z.object({
  source: z.literal("demo dataset"),
  note: z.string(),
  players: z.record(z.string(), PlayerStatsSchema),
});
export type PlayerStatsFile = z.infer<typeof PlayerStatsFileSchema>;

export const FanMode = z.enum(["screen", "stadium", "ears"]);
export type FanMode = z.infer<typeof FanMode>;

export const FanStyle = z.enum([
  "hype",
  "analyst",
  "troll",
  "anxious",
  "meme",
  "aunty-ji",
  "uncle-ji",
]);

export const FanBotSchema = z.object({
  id: z.string(),
  name: z.string(),
  avatarSeed: z.string(),
  team: z.enum(["IND", "AUS", "neutral"]),
  mode: FanMode,
  platform: PlatformProfile,
  delay: z.number().min(0).max(120),
  style: FanStyle,
  language: z.string(),
  badge: z.enum(["HOST"]).optional(),
});
export type FanBot = z.infer<typeof FanBotSchema>;

export const ScriptedMessageSchema = z.object({
  id: z.string(),
  authorId: z.string(),
  writtenAt: z.number().nonnegative(),
  text: z.string(),
});
export type ScriptedMessage = z.infer<typeof ScriptedMessageSchema>;

export const ClaimTruth = z.enum(["TRUE", "FALSE", "MISLEADING", "UNVERIFIABLE"]);
export type ClaimTruth = z.infer<typeof ClaimTruth>;

export const MessageLabelSchema = z.object({
  id: z.string(),
  anchorBallId: z.string().nullable(),
  isSpoiler: z.boolean(),
  claim: z.object({ truth: ClaimTruth }).nullable(),
  toxic: z.boolean(),
});
export type MessageLabel = z.infer<typeof MessageLabelSchema>;

export const AnnotationSchema = z.object({
  anchorBallId: z.string().nullable(),
  isSpoiler: z.boolean(),
  confidence: z.number().min(0).max(1),
  emotion: z.enum(["joy", "despair", "anger", "tension", "humour", "neutral"]),
  team: z.enum(["IND", "AUS", "none"]),
  intensity: z.number().min(0).max(1),
  claim: z.string().nullable(),
  toxic: z.boolean(),
  source: z.enum(["ai", "fallback"]),
});

/** `/data/generated/anchors.json`, written by `npm run pregen`. */
export const AnchorsFileSchema = z.object({
  generatedBy: z.enum(["ai", "fallback"]),
  model: z.string().nullable(),
  createdAt: z.string(),
  annotations: z.record(z.string(), AnnotationSchema),
});
export type AnchorsFile = z.infer<typeof AnchorsFileSchema>;

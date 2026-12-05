/**
 * Deterministic generator for the demo data files.
 *
 *   npm run data:build
 *
 * Writes:
 *   data/match_ind_aus.json, data/ad_breaks.json, data/fan_bots.json,
 *   data/scripted_chat.json, data/scripted_chat.labels.json
 *
 * The match is described ball by ball below; the script simulates strike rotation
 * and the running score so every `scoreAfter`, striker and timestamp is consistent.
 * The chat is generated so that every bot reacts only after *its own* delay has
 * passed for that ball (faster fans genuinely post earlier). Ground-truth labels
 * are written to a separate file used only by tests and the eval script.
 *
 * player_stats.json is hand-written (it is small and needs no simulation).
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { mulberry32, pick, randInt } from "../lib/sim/rng";
import type {
  Delivery,
  FanBot,
  ScriptedMessage,
  MessageLabel,
  ClaimTruth,
} from "../lib/data/schemas";

const DATA = path.join(__dirname, "..", "data");
const rng = mulberry32(20261204);

// ---------------------------------------------------------------- squads
const IND = {
  kohli: "Virat Kohli",
  hardik: "Hardik Pandya",
  jadeja: "Ravindra Jadeja",
  axar: "Axar Patel",
  kuldeep: "Kuldeep Yadav",
};
const AUS = {
  starc: "Mitchell Starc",
  cummins: "Pat Cummins",
  hazlewood: "Josh Hazlewood",
  zampa: "Adam Zampa",
  maxwell: "Glenn Maxwell",
  head: "Travis Head",
};
const squads = {
  IND: [
    "Rohit Sharma",
    "Yashasvi Jaiswal",
    "Suryakumar Yadav",
    "Rishabh Pant",
    IND.kohli,
    IND.hardik,
    IND.jadeja,
    IND.axar,
    IND.kuldeep,
    "Jasprit Bumrah",
    "Arshdeep Singh",
  ],
  AUS: [
    AUS.head,
    "Mitchell Marsh",
    "Josh Inglis",
    AUS.maxwell,
    "Marcus Stoinis",
    "Tim David",
    "Matthew Wade",
    AUS.cummins,
    AUS.starc,
    AUS.zampa,
    AUS.hazlewood,
  ],
};

// ---------------------------------------------------------------- ball script
type Spec = {
  id: string;
  bowler: string;
  runs: number;
  extras?: Delivery["extras"];
  wicket?: Delivery["wicket"];
  review?: Delivery["review"];
  delivery: Delivery["delivery"];
  shot?: Delivery["shot"];
  tags?: Delivery["tags"];
  commentary: string;
  /** Seconds of ground time before this ball (after the previous one). Random 25–35 if omitted. */
  gap?: number;
  /** Explicit crease positions after the ball (used for the run-out). */
  after?: { striker: string; nonStriker: string };
  /** Who replaces a dismissed batter. */
  newBatter?: string;
};

const spin = (
  line: Delivery["delivery"]["line"],
  length: Delivery["delivery"]["length"],
  speedKph = 92,
) => ({ line, length, pace: "spin", speedKph }) as const;
const fast = (
  line: Delivery["delivery"]["line"],
  length: Delivery["delivery"]["length"],
  speedKph = 141,
) => ({ line, length, pace: "fast", speedKph }) as const;

const S: Spec[] = [
  // Over 15: Zampa, tight
  {
    id: "15.1",
    bowler: AUS.zampa,
    runs: 1,
    delivery: spin("middle", "good"),
    shot: { angleDeg: 330, distance: "outfield", type: "drive" },
    commentary: "Zampa to Kohli, flighted on middle, worked down to long-on for a single.",
    gap: 12,
  },
  {
    id: "15.2",
    bowler: AUS.zampa,
    runs: 0,
    delivery: spin("off", "good"),
    shot: { angleDeg: 0, distance: "infield", type: "defence" },
    tags: ["pressure"],
    commentary: "Zampa to Pandya, googly on off stump, defended back to the bowler. Dot ball.",
  },
  {
    id: "15.3",
    bowler: AUS.zampa,
    runs: 1,
    delivery: spin("off", "short"),
    shot: { angleDeg: 55, distance: "outfield", type: "punch" },
    commentary: "Zampa to Pandya, short of a length, punched to deep cover for one.",
  },
  {
    id: "15.4",
    bowler: AUS.zampa,
    runs: 0,
    delivery: spin("middle", "full", 98),
    tags: ["pressure"],
    commentary:
      "Zampa to Kohli, quicker and full, Kohli misses the sweep and is hit on the thigh. Dot ball.",
  },
  {
    id: "15.5",
    bowler: AUS.zampa,
    runs: 2,
    delivery: spin("off", "full"),
    shot: { angleDeg: 20, distance: "outfield", type: "drive" },
    commentary:
      "Zampa to Kohli, tossed up outside off, driven to long-off, they come back for two.",
  },
  {
    id: "15.6",
    bowler: AUS.zampa,
    runs: 1,
    delivery: spin("middle", "good"),
    shot: { angleDeg: 300, distance: "outfield", type: "flick" },
    commentary:
      "Zampa to Kohli, flat on middle, flicked to deep midwicket for a single. Five off the over.",
  },
  // Over 16: Starc, the LBW review
  {
    id: "16.1",
    bowler: AUS.starc,
    runs: 4,
    delivery: fast("off", "full", 144),
    shot: { angleDeg: 60, distance: "boundary", type: "cover drive" },
    commentary: "Starc to Kohli, overpitched outside off, driven through cover for four.",
  },
  {
    id: "16.2",
    bowler: AUS.starc,
    runs: 0,
    delivery: fast("off", "good", 146),
    tags: ["pressure"],
    commentary: "Starc to Kohli, full and wide of off stump, Kohli leaves it. Dot ball.",
  },
  {
    id: "16.3",
    bowler: AUS.starc,
    runs: 0,
    delivery: fast("middle", "full", 147),
    wicket: { kind: "lbw", batter: IND.kohli },
    review: {
      by: "batting",
      originalDecision: "out",
      outcome: "upheld",
      evidence: {
        pitching: "in_line",
        impact: "in_line",
        wickets: "umpires_call",
        ultraedge: "no_spike",
      },
    },
    newBatter: IND.jadeja,
    commentary:
      "Starc to Kohli, full and straight, Kohli misses the flick and is struck on the pad. Given out LBW. Kohli reviews and the decision stays. Kohli out for 45.",
  },
  {
    id: "16.4",
    bowler: AUS.starc,
    runs: 1,
    delivery: fast("leg", "full", 143),
    shot: { angleDeg: 210, distance: "outfield", type: "glance" },
    commentary: "Starc to Jadeja, full on leg stump, clipped to fine leg for a single first ball.",
    gap: 65,
  },
  {
    id: "16.5wd",
    bowler: AUS.starc,
    runs: 0,
    extras: { type: "wide", runs: 1 },
    delivery: fast("wide_leg", "good", 142),
    commentary: "Starc to Pandya, slides down the leg side. Wide.",
  },
  {
    id: "16.5",
    bowler: AUS.starc,
    runs: 2,
    delivery: fast("middle", "short", 139),
    shot: { angleDeg: 270, distance: "outfield", type: "pull" },
    commentary: "Starc to Pandya, short ball, pulled to deep square leg for two.",
    gap: 18,
  },
  {
    id: "16.6",
    bowler: AUS.starc,
    runs: 1,
    delivery: fast("off", "yorker", 148),
    shot: { angleDeg: 15, distance: "infield", type: "dug out" },
    commentary:
      "Starc to Pandya, yorker on off stump, dug out to mid-off for a single. Nine off the over.",
  },
  // Over 17: Cummins, the drop and the six
  {
    id: "17.1",
    bowler: AUS.cummins,
    runs: 2,
    delivery: fast("middle", "good", 137),
    shot: { angleDeg: 300, distance: "outfield", type: "work" },
    commentary: "Cummins to Pandya, good length on middle, worked to deep midwicket for two.",
    gap: 95,
  },
  {
    id: "17.2",
    bowler: AUS.cummins,
    runs: 2,
    delivery: fast("middle", "good", 121),
    shot: { angleDeg: 340, distance: "outfield", type: "lofted drive" },
    tags: ["dropped_catch"],
    commentary:
      "Cummins to Pandya, slower ball, lofted to long-on, Head gets under it and drops it. They run two.",
  },
  {
    id: "17.3",
    bowler: AUS.cummins,
    runs: 0,
    delivery: fast("off", "short", 140),
    tags: ["pressure"],
    commentary: "Cummins to Pandya, back of a length, beaten outside off. Dot ball.",
    gap: 32,
  },
  {
    id: "17.4",
    bowler: AUS.cummins,
    runs: 6,
    delivery: fast("middle", "good", 138),
    shot: { angleDeg: 345, distance: "six", type: "slog" },
    commentary: "Cummins to Pandya, length ball, smashed over long-on for six.",
  },
  {
    id: "17.5",
    bowler: AUS.cummins,
    runs: 1,
    delivery: fast("off", "yorker", 142),
    shot: { angleDeg: 90, distance: "infield", type: "squeeze" },
    commentary: "Cummins to Pandya, yorker, squeezed to point for a single.",
  },
  {
    id: "17.6",
    bowler: AUS.cummins,
    runs: 1,
    delivery: fast("off", "full", 139),
    shot: { angleDeg: 60, distance: "outfield", type: "drive" },
    commentary:
      "Cummins to Jadeja, full outside off, driven to deep cover for one. Twelve off the over.",
  },
  // Over 18: Hazlewood, the wicket inside the ad, and the fifty
  {
    id: "18.1",
    bowler: AUS.hazlewood,
    runs: 0,
    delivery: fast("middle", "short", 138),
    shot: { angleDeg: 295, distance: "outfield", type: "pull" },
    wicket: { kind: "caught", batter: IND.jadeja, fielder: AUS.maxwell },
    newBatter: IND.axar,
    commentary:
      "Hazlewood to Jadeja, short ball, pulled high to deep midwicket and Maxwell takes the catch. Jadeja out for 2.",
  },
  {
    id: "18.2",
    bowler: AUS.hazlewood,
    runs: 1,
    delivery: fast("leg", "full", 136),
    shot: { angleDeg: 270, distance: "infield", type: "flick" },
    commentary: "Hazlewood to Axar, full on the pads, flicked to square leg for one.",
    gap: 42,
  },
  {
    id: "18.3",
    bowler: AUS.hazlewood,
    runs: 4,
    delivery: fast("wide_off", "short", 137),
    shot: { angleDeg: 95, distance: "boundary", type: "cut" },
    tags: ["milestone"],
    commentary:
      "Hazlewood to Pandya, width outside off, cut past point for four. That brings up Pandya's fifty.",
  },
  {
    id: "18.4",
    bowler: AUS.hazlewood,
    runs: 2,
    delivery: fast("middle", "good", 135),
    shot: { angleDeg: 305, distance: "outfield", type: "work" },
    commentary: "Hazlewood to Pandya, worked to deep midwicket for two.",
  },
  {
    id: "18.5",
    bowler: AUS.hazlewood,
    runs: 1,
    delivery: fast("off", "full", 134),
    shot: { angleDeg: 20, distance: "outfield", type: "drive" },
    commentary: "Hazlewood to Pandya, full ball, driven to long-off for a single.",
  },
  {
    id: "18.6",
    bowler: AUS.hazlewood,
    runs: 2,
    delivery: fast("off", "good", 136),
    shot: { angleDeg: 80, distance: "outfield", type: "slice" },
    commentary:
      "Hazlewood to Axar, sliced over point, they run two. Twelve needed off the last over.",
  },
  // Over 19: Starc, last over
  {
    id: "19.1",
    bowler: AUS.starc,
    runs: 1,
    delivery: fast("off", "full", 145),
    shot: { angleDeg: 65, distance: "infield", type: "push" },
    wicket: { kind: "runout", batter: IND.axar, fielder: AUS.maxwell },
    after: { striker: IND.hardik, nonStriker: IND.kuldeep },
    commentary:
      "Starc to Pandya, pushed to cover, one taken, they go for a second and Axar is run out at the non-striker's end by Maxwell's throw.",
    gap: 50,
  },
  {
    id: "19.2",
    bowler: AUS.starc,
    runs: 0,
    delivery: fast("middle", "yorker", 149),
    shot: { angleDeg: 0, distance: "infield", type: "dug out" },
    tags: ["pressure"],
    commentary:
      "Starc to Pandya, yorker, dug out back to the bowler. Dot ball. Eleven needed off four.",
    gap: 45,
  },
  {
    id: "19.3",
    bowler: AUS.starc,
    runs: 6,
    delivery: fast("middle", "full", 144),
    shot: { angleDeg: 300, distance: "six", type: "slog" },
    commentary:
      "Starc to Pandya, low full toss, launched over deep midwicket for six. Five needed off three.",
  },
  {
    id: "19.4",
    bowler: AUS.starc,
    runs: 1,
    delivery: fast("off", "good", 128),
    shot: { angleDeg: 340, distance: "outfield", type: "chip" },
    commentary: "Starc to Pandya, slower ball, chipped to long-on for one. Four needed off two.",
  },
  {
    id: "19.5",
    bowler: AUS.starc,
    runs: 1,
    delivery: fast("middle", "full", 143),
    shot: { angleDeg: 350, distance: "infield", type: "push" },
    commentary:
      "Starc to Kuldeep, full on middle, pushed to mid-on for a quick single. Three needed off the last ball.",
  },
  {
    id: "19.6",
    bowler: AUS.starc,
    runs: 4,
    delivery: fast("off", "full", 146),
    shot: { angleDeg: 45, distance: "boundary", type: "drive" },
    tags: ["result"],
    commentary:
      "Starc to Pandya, full outside off, driven through extra cover for four. India win by three wickets.",
  },
];

// ---------------------------------------------------------------- simulate
const TARGET = 187;
let runs = 139;
let wickets = 4;
let striker = IND.kohli;
let nonStriker = IND.hardik;
let t = 0;
const batterRuns: Record<string, number> = { [IND.kohli]: 37, [IND.hardik]: 31 };
const deliveries: Delivery[] = [];

for (const s of S) {
  t += s.gap ?? randInt(rng, 25, 35);
  const [overStr, ballStr] = s.id.replace(/(wd|nb)$/, "").split(".");
  const over = Number(overStr);
  const ball = Number(ballStr);
  const legal = !s.extras || (s.extras.type !== "wide" && s.extras.type !== "noball");
  const extraRuns = s.extras?.runs ?? 0;
  const thisStriker = striker;
  const thisNon = nonStriker;
  runs += s.runs + extraRuns;
  batterRuns[thisStriker] = (batterRuns[thisStriker] ?? 0) + s.runs;
  if (s.wicket) wickets += 1;

  const tags = new Set<Delivery["tags"][number]>(s.tags ?? []);
  if (!legal) tags.add("extra");
  if (s.wicket) tags.add("wicket");
  if (s.review) tags.add("review");
  if (s.runs === 6) tags.add("six");
  else if (s.runs === 4) tags.add("boundary");
  else if (s.runs === 0 && legal && !s.wicket) tags.add("dot");
  else if (s.runs > 0) tags.add("single");
  if (over === 19) tags.add("last_over");

  deliveries.push({
    id: s.id,
    t,
    over,
    ball,
    legal,
    bowler: s.bowler,
    striker: thisStriker,
    nonStriker: thisNon,
    runs: s.runs,
    extras: s.extras ?? null,
    wicket: s.wicket ?? null,
    review: s.review ?? null,
    delivery: s.delivery,
    shot: s.shot ?? null,
    tags: [...tags],
    scoreAfter: { runs, wickets },
    commentary: s.commentary,
  });

  // Crease positions for the next ball.
  if (s.after) {
    striker = s.after.striker;
    nonStriker = s.after.nonStriker;
  } else {
    if (s.wicket) {
      // The incoming batter takes the dismissed batter's place (new batter faces after a catch).
      if (s.wicket.batter === striker) striker = s.newBatter!;
      else nonStriker = s.newBatter!;
    }
    const ranOdd = (s.runs + (s.extras && s.extras.type !== "wide" ? s.extras.runs : 0)) % 2 === 1;
    if (ranOdd) [striker, nonStriker] = [nonStriker, striker];
  }
  if (legal && ball === 6) [striker, nonStriker] = [nonStriker, striker];
}

const byId = (id: string) => deliveries.find((d) => d.id === id)!;

// Sanity checks that the story beats are what the spec wants.
const final = deliveries[deliveries.length - 1];
if (final.scoreAfter.runs < TARGET) throw new Error(`India did not win: ${final.scoreAfter.runs}`);
if (byId("18.6").scoreAfter.runs !== TARGET - 12) throw new Error("Last over should need 12");
if (batterRuns[IND.hardik] < 50) throw new Error("Hardik should pass 50");
const preFifty = deliveries.slice(0, deliveries.indexOf(byId("18.3")));
const hardikBefore =
  31 + preFifty.filter((d) => d.striker === IND.hardik).reduce((a, d) => a + d.runs, 0);
if (hardikBefore + 4 !== 50)
  throw new Error(`Hardik fifty must land on 18.3 (was ${hardikBefore})`);

const fieldChanges = [
  {
    t: byId("15.3").t + 8,
    beforeBallId: "15.4",
    team: "AUS" as const,
    change: "deep square leg in",
    text: "Australia bring deep square leg up into the ring.",
  },
  {
    t: byId("17.1").t + 6,
    beforeBallId: "17.2",
    team: "AUS" as const,
    change: "long-on back",
    text: "Long-on goes right back to the rope for Pandya.",
  },
  {
    t: byId("18.6").t + 10,
    beforeBallId: "19.1",
    team: "AUS" as const,
    change: "fine leg and third man back",
    text: "Fine leg and third man both go back for the last over.",
  },
];
const bowlingChanges = [
  {
    t: byId("15.6").t + 6,
    beforeOver: 16,
    bowler: AUS.starc,
    text: "Mitchell Starc returns for his third over.",
  },
  {
    t: byId("16.6").t + 70,
    beforeOver: 17,
    bowler: AUS.cummins,
    text: "Pat Cummins brings himself on.",
  },
  {
    t: byId("17.6").t + 6,
    beforeOver: 18,
    bowler: AUS.hazlewood,
    text: "Josh Hazlewood is on for the 19th over.",
  },
  {
    t: byId("18.6").t + 6,
    beforeOver: 19,
    bowler: AUS.starc,
    text: "Mitchell Starc will bowl the last over.",
  },
];
const stoppages = [
  {
    t: byId("16.3").t + 4,
    kind: "review" as const,
    durationSec: 35,
    text: "Kohli has asked for a review of the LBW decision. The third umpire is checking.",
  },
  {
    t: byId("16.6").t + 8,
    kind: "strategic_timeout" as const,
    durationSec: 60,
    text: "Strategic timeout called by India.",
  },
  {
    t: byId("19.1").t + 22,
    kind: "sightscreen" as const,
    durationSec: 12,
    text: "Play held up: someone is moving behind the sightscreen.",
  },
];

const match = {
  id: "ind-aus-demo",
  title: "India vs Australia · T20 (simulated)",
  demo: true as const,
  battingTeam: "IND" as const,
  bowlingTeam: "AUS" as const,
  target: TARGET,
  totalOvers: 20,
  start: {
    overs: 15,
    runs: 139,
    wickets: 4,
    batters: { [IND.kohli]: { runs: 37, balls: 29 }, [IND.hardik]: { runs: 31, balls: 19 } },
  },
  deliveries,
  fieldChanges,
  bowlingChanges,
  stoppages,
  squads,
  result: { t: final.t + 3, winner: "IND" as const, text: "India win by 3 wickets." },
};

// ---------------------------------------------------------------- ad breaks
const adStart = byId("17.5").t - 4;
const adEnd = byId("18.1").t + 8;
if (adEnd >= byId("18.2").t) throw new Error("Ad must end before 18.2");
const adBreaks = {
  note: "startT is in content time (the fan's playhead P), so a break covers the same balls whatever the fan's delay.",
  profiles: {
    tv: [],
    stadium: [],
    ears: [],
    cable: [{ startT: byId("16.6").t + 15, durationSec: 20, kind: "replace" }],
    streaming: [
      { startT: byId("16.6").t + 12, durationSec: 30, kind: "pause" },
      { startT: adStart, durationSec: adEnd - adStart, kind: "replace" },
    ],
  },
};

// ---------------------------------------------------------------- fans
const fans: FanBot[] = [
  {
    id: "raju",
    name: "Raju Live",
    avatarSeed: "raju",
    team: "IND",
    mode: "screen",
    platform: "tv",
    delay: 4,
    style: "hype",
    language: "hinglish",
    badge: "HOST",
  },
  {
    id: "priya",
    name: "Priya @ Wankhede",
    avatarSeed: "priya",
    team: "IND",
    mode: "stadium",
    platform: "stadium",
    delay: 0,
    style: "hype",
    language: "en",
  },
  {
    id: "arjun",
    name: "Arjun",
    avatarSeed: "arjun",
    team: "IND",
    mode: "ears",
    platform: "ears",
    delay: 2,
    style: "analyst",
    language: "en",
  },
  {
    id: "vikram",
    name: "Vikram Uncle",
    avatarSeed: "vikram",
    team: "IND",
    mode: "screen",
    platform: "tv",
    delay: 5,
    style: "uncle-ji",
    language: "hinglish",
  },
  {
    id: "tanvi",
    name: "Tanvi",
    avatarSeed: "tanvi",
    team: "IND",
    mode: "screen",
    platform: "tv",
    delay: 6,
    style: "hype",
    language: "hi",
  },
  {
    id: "sam",
    name: "Sam from Perth",
    avatarSeed: "sam",
    team: "AUS",
    mode: "screen",
    platform: "cable",
    delay: 8,
    style: "troll",
    language: "en",
  },
  {
    id: "rohan",
    name: "Rohan_Stats",
    avatarSeed: "rohan",
    team: "IND",
    mode: "screen",
    platform: "cable",
    delay: 9,
    style: "analyst",
    language: "en",
  },
  {
    id: "bunty",
    name: "Bunty Memes",
    avatarSeed: "bunty",
    team: "neutral",
    mode: "screen",
    platform: "streaming",
    delay: 25,
    style: "meme",
    language: "hinglish",
  },
  {
    id: "kabir",
    name: "Kabir",
    avatarSeed: "kabir",
    team: "IND",
    mode: "screen",
    platform: "streaming",
    delay: 25,
    style: "analyst",
    language: "en",
  },
  {
    id: "troll",
    name: "TrollKing99",
    avatarSeed: "troll",
    team: "neutral",
    mode: "screen",
    platform: "streaming",
    delay: 27,
    style: "troll",
    language: "hinglish",
  },
  {
    id: "meera",
    name: "Meera",
    avatarSeed: "meera",
    team: "IND",
    mode: "screen",
    platform: "streaming",
    delay: 40,
    style: "anxious",
    language: "en",
  },
  {
    id: "zoe",
    name: "Zoe",
    avatarSeed: "zoe",
    team: "AUS",
    mode: "screen",
    platform: "streaming",
    delay: 40,
    style: "hype",
    language: "en",
  },
  {
    id: "sunita",
    name: "Sunita Aunty",
    avatarSeed: "sunita",
    team: "IND",
    mode: "screen",
    platform: "streaming",
    delay: 55,
    style: "aunty-ji",
    language: "hinglish",
  },
  {
    id: "dev",
    name: "Dev",
    avatarSeed: "dev",
    team: "IND",
    mode: "screen",
    platform: "streaming",
    delay: 55,
    style: "anxious",
    language: "en",
  },
];
const fan = (id: string) => fans.find((f) => f.id === id)!;

// ---------------------------------------------------------------- chat
type Draft = { authorId: string; writtenAt: number; text: string; label: Omit<MessageLabel, "id"> };
const drafts: Draft[] = [];
const indFans = fans.filter((f) => f.team !== "AUS").map((f) => f.id);
const ausFans = ["sam", "zoe"];

/** A reaction to ball `ballId`, written `lag` seconds after the author's own screen showed it. */
function react(
  authorId: string,
  ballId: string,
  text: string,
  isSpoiler: boolean,
  lag = randInt(rng, 1, 9),
  extra: Partial<Draft["label"]> = {},
) {
  const b = byId(ballId);
  drafts.push({
    authorId,
    writtenAt: Math.round((b.t + fan(authorId).delay + lag) * 10) / 10,
    text,
    label: { anchorBallId: ballId, isSpoiler, claim: null, toxic: false, ...extra },
  });
}
/** General chat (not about any ball) at a ground time. */
function general(authorId: string, at: number, text: string, extra: Partial<Draft["label"]> = {}) {
  drafts.push({
    authorId,
    writtenAt: at,
    text,
    label: { anchorBallId: null, isSpoiler: false, claim: null, toxic: false, ...extra },
  });
}
function claim(authorId: string, at: number, text: string, truth: ClaimTruth) {
  general(authorId, at, text, { claim: { truth } });
}

const pool = {
  wicketGeneric: [
    "OUTTTT",
    "gaya 😭",
    "RIP",
    "chalo ghar",
    "it's over boys",
    "🫡",
    "well that's that then",
    "gone!!",
    "noooo 😭",
    "bas khatam",
    "😭😭😭",
    "big wicket yaar",
    "match palat gaya",
  ],
  wicketHi: ["आउट 😭", "गया 😭", "ये क्या हो गया"],
  wicketAus: ["GET IN 🇦🇺", "huge wicket!!", "that's the one we needed", "see ya 👋"],
  lbw: [
    "plumb tha",
    "umpire ne de diya",
    "LBW yaar 😭",
    "review bhi gaya",
    "umpire's call again 😤",
    "DRS ne bhi nahi bachaya",
    "how is that umpire's call?!",
    "clipping leg stump, unlucky",
    "Kohli gone 💔",
    "the review was worth a try",
  ],
  six: [
    "SIXXXX",
    "out of the ground 🚀",
    "chhakka!!!",
    "what a hit 🔥",
    "🔥🔥🔥",
    "BOOM",
    "into the stands!!",
    "maar diya 💪",
  ],
  sixHi: ["छक्का!!", "क्या शॉट है 🔥"],
  sixAus: ["ugh 😩", "that's gone miles", "not the length Pat"],
  four: ["FOURRR", "shot!", "cracking drive", "chauka!", "beauty 😍", "timing 👌"],
  drop: [
    "chhod diya 🤡",
    "DROPPED",
    "butterfingers 🧈",
    "Head what are you doing 😂",
    "🤡🤡",
    "dropped the match?",
    "lucky lucky",
    "catches win matches mate",
  ],
  runout: [
    "run out!!!",
    "kya bhaag rahe the 😭",
    "why the second run??",
    "direct hit!!",
    "suicide run 💀",
    "Axar nooo",
  ],
  milestone: [
    "FIFTY for Hardik 🔥",
    "bat raise! 50!",
    "pachaas! 🙌",
    "what a knock, fifty up",
    "Hardik 50* 👑",
  ],
  win: [
    "WE WON 🇮🇳",
    "INDIA WIN!!!",
    "jeet gaye!!",
    "what a finish 😭❤️",
    "Hardik you beauty",
    "🏆🏆🏆",
    "I'm crying",
    "unreal scenes",
    "जीत गए!!",
    "last ball four!!! 😭",
  ],
  winAus: ["gutted 💔", "well played India", "can't believe it"],
  dot: [
    "another dot 😩",
    "great ball",
    "pressure building 😬",
    "beaten!",
    "tight from Zampa",
    "no run",
    "good yorker",
  ],
  single: ["just a single", "keep rotating", "one more run", "sensible cricket"],
  wide: ["wide! free run", "extra run, thank you Aussies 🙏"],
};

for (const b of deliveries) {
  const tags = b.tags;
  const reactors = (ids: string[], n: number) => [...ids].sort(() => rng() - 0.5).slice(0, n);

  if (b.id === "16.3") {
    // The LBW: the chat explodes.
    for (const a of reactors(indFans, 12))
      react(
        a,
        b.id,
        pick(rng, a === "tanvi" ? pool.wicketHi : [...pool.wicketGeneric, ...pool.lbw]),
        true,
      );
    for (const a of reactors(indFans, 10))
      react(a, b.id, pick(rng, pool.lbw), true, randInt(rng, 6, 30));
    for (const a of ausFans) react(a, b.id, pick(rng, pool.wicketAus), true);
    react("priya", b.id, "OUTTTT 😭 whole stadium silent", true, 1);
    react("raju", b.id, "Kohli LBW!! reviewing… please please", true, 2);
    react("arjun", b.id, "commentary said struck on the pad, given out", true, 3);
    react("troll", b.id, "saala umpire 🤬 bloody blind", true, 5, { toxic: true });
    react("vikram", b.id, "Arre beta, I told you, keep the bat in front of the pad", true, 12);
    continue;
  }
  if (tags.includes("result")) {
    for (const a of reactors(indFans, 14))
      react(a, b.id, pick(rng, pool.win), true, randInt(rng, 1, 20));
    for (const a of ausFans) react(a, b.id, pick(rng, pool.winAus), true);
    react("priya", b.id, "WANKHEDE IS SHAKING 🏟️🔥 WE WON", true, 1);
    react("raju", b.id, "Doston, INDIA JEET GAYA!!! what a finish", true, 2);
    continue;
  }
  if (tags.includes("wicket")) {
    const n = b.id === "18.1" ? 14 : 14;
    for (const a of reactors(indFans, n)) {
      let text = pick(
        rng,
        a === "tanvi"
          ? pool.wicketHi
          : b.wicket!.kind === "runout"
            ? [...pool.runout, ...pool.wicketGeneric]
            : pool.wicketGeneric,
      );
      if (a === "bunty" && b.id === "18.1") text = "🦆";
      react(a, b.id, text, true);
    }
    for (const a of ausFans) react(a, b.id, pick(rng, pool.wicketAus), true);
    react(
      "priya",
      b.id,
      b.id === "18.1" ? "caught at deep midwicket, gone 😭" : "RUN OUT from where I'm sitting 😭",
      true,
      1,
    );
    continue;
  }
  if (tags.includes("dropped_catch")) {
    for (const a of reactors(
      fans.map((f) => f.id),
      9,
    ))
      react(a, b.id, pick(rng, pool.drop), true);
    react("priya", b.id, "HE DROPPED IT right in front of us 🤡", true, 1);
    continue;
  }
  if (tags.includes("six")) {
    for (const a of reactors(indFans, 10))
      react(a, b.id, pick(rng, a === "tanvi" ? pool.sixHi : pool.six), true);
    for (const a of ausFans) react(a, b.id, pick(rng, pool.sixAus), true);
    react("priya", b.id, "it landed 5 rows in front of me!!! 🚀", true, 1);
    continue;
  }
  if (tags.includes("milestone")) {
    for (const a of reactors(indFans, 6)) react(a, b.id, pick(rng, pool.milestone), true);
    continue;
  }
  if (tags.includes("boundary")) {
    for (const a of reactors(indFans, 6)) react(a, b.id, pick(rng, pool.four), true);
    continue;
  }
  if (tags.includes("extra")) {
    react(pick(rng, indFans), b.id, pick(rng, pool.wide), false);
    continue;
  }
  if (tags.includes("dot")) {
    for (const a of reactors(
      fans.map((f) => f.id),
      3,
    ))
      react(a, b.id, pick(rng, pool.dot), false);
    continue;
  }
  for (const a of reactors(
    fans.map((f) => f.id),
    2,
  ))
    react(a, b.id, pick(rng, pool.single), false);
}

// References to older balls, written well after the ball.
react("rohan", "16.3", "that LBW earlier was plumb tbh, umpire's call on wickets only", true, 140);
react("kabir", "17.2", "that drop at long-on will cost them, mark my words", true, 120);
react("sam", "17.2", "Head's drop earlier is the story of this match", true, 200);
react("meera", "16.3", "still not over Kohli's review 💔", true, 160);
react("vikram", "17.4", "that six off Cummins earlier, pure class", true, 150);

// General chatter: predictions (not spoilers), food, jokes, loyalty, questions.
const generalLines: Array<[string, string]> = [
  ["raju", "Welcome back doston! 48 needed off 30, let's gooo 🔥"],
  ["sunita", "Beta sab log khana kha ke dekho, tension mat lo"],
  ["bunty", "next ball six pakka"],
  ["meera", "I can't watch, I'm hiding behind the cushion"],
  ["dev", "which app is everyone on? mine is super laggy"],
  ["vikram", "In my time we chased 48 in 3 overs only 😤"],
  ["zoe", "C'mon Aussies, just hold your nerve"],
  ["kabir", "Required rate is around 9.6, very gettable"],
  ["tanvi", "भारत जीतेगा आज 🇮🇳"],
  ["bunty", "who ordered pizza 🍕 during a chase"],
  ["sunita", "maa ne pakode banaye hain, sab aa jao"],
  ["dev", "my heart rate is higher than the required rate"],
  ["raju", "Bas ek six chahiye yaar"],
  ["sam", "Starc at the death, sorted 😎"],
  ["meera", "can someone tell me when it's safe to look"],
  ["arjun", "audio commentary is really good today"],
  ["vikram", "Beta, cricket is a game of glorious uncertainties"],
  ["kabir", "Australia will bring Starc back for the 17th, watch"],
  ["rohan", "Partnership needs to last 3 more overs"],
  ["tanvi", "चलो इंडिया, बस थोड़ा और"],
  ["zoe", "anyone else watching from a pub?"],
  ["bunty", "Gilli is sweating 💦 and so am I"],
  ["dev", "please no more dots I'm begging"],
  ["sunita", "Hardik beta, dhyan se khelna"],
  ["raju", "Comment karo apni city ka naam 👇"],
  ["meera", "Mumbai 💙"],
  ["dev", "Pune here"],
  ["sam", "Perth, 11pm, worth it"],
  ["troll", "this chat is so dramatic lol"],
  ["vikram", "I have seen 40 years of cricket, this is nothing"],
  ["bunty", "if India win I'm shaving my head (I won't)"],
  ["kabir", "what's the required rate now?"],
  ["zoe", "need a wicket here Aussies"],
  ["tanvi", "कोई बताओ कितनी गेंदें बची हैं"],
  ["meera", "is it raining there? looks cloudy on my stream"],
  ["dev", "last over is going to give me a heart attack"],
  ["raju", "Don't forget to drink water doston 💧"],
  ["sunita", "Main toh pooja kar rahi hoon 🙏"],
  ["arjun", "what's the field like right now?"],
  ["sam", "15 off the last over, I reckon Aus hold on"],
];
const endT = match.result.t + 60;
generalLines.forEach(([a, text], i) => {
  const at = Math.round(((i + 0.5) / generalLines.length) * (endT - 20) * 10) / 10;
  general(a, at, text);
});

// Opinions (not claims).
general("troll", byId("15.4").t + 30, "Hardik is overrated, always has been");
general("sam", byId("17.3").t + 30, "worst captaincy I've seen in years");

// Factual claims (≥15): true, false, misleading and uncheckable against player_stats.json.
const claims: Array<[string, number, string, ClaimTruth]> = [
  ["rohan", byId("15.2").t + 20, "Hardik's strike rate in chases is above 150", "TRUE"],
  ["kabir", byId("15.5").t + 30, "Kohli has more than 25 fifties in chases", "TRUE"],
  ["sam", byId("15.6").t + 40, "Starc's death-over economy is under 8", "FALSE"],
  [
    "vikram",
    byId("16.1").t + 20,
    "Kohli gets out LBW all the time, 6 times this year already",
    "FALSE",
  ],
  ["zoe", byId("16.5").t + 50, "Jadeja averages 40 against spin", "FALSE"],
  ["troll", byId("17.1").t + 30, "Maxwell has dropped 5 catches this season", "FALSE"],
  ["rohan", byId("17.3").t + 30, "Hazlewood's economy at the death is under 8", "TRUE"],
  ["bunty", byId("17.6").t + 50, "Kuldeep has played 100 T20Is", "FALSE"],
  ["dev", byId("18.2").t + 40, "Hardik always fails in chases", "MISLEADING"],
  ["kabir", byId("18.3").t + 50, "Axar averages more against pace than spin", "TRUE"],
  ["sam", byId("18.5").t + 30, "Cummins has never taken a wicket in a last over", "UNVERIFIABLE"],
  ["meera", byId("16.4").t + 40, "Jadeja has 3000 T20I runs", "FALSE"],
  ["rohan", byId("16.6").t + 30, "Kohli has over 4000 T20I runs", "TRUE"],
  ["zoe", byId("17.5").t + 20, "Zampa has the best death economy in the Aussie team", "FALSE"],
  [
    "vikram",
    byId("18.6").t + 20,
    "Hardik has hit more sixes than anyone in this World Cup",
    "UNVERIFIABLE",
  ],
  ["troll", byId("19.2").t + 30, "Kohli's strike rate is 160", "FALSE"],
  ["kabir", byId("15.1").t + 50, "Starc has 80 T20I wickets", "TRUE"],
  ["dev", byId("19.4").t + 40, "Maxwell has dropped only one catch all season", "TRUE"],
];
for (const [a, at, text, truth] of claims) claim(a, at, text, truth);

// Abuse / profanity lines for the filter.
general("troll", byId("15.3").t + 25, "bunch of idiots in this chat", { toxic: true });
general("troll", byId("17.4").t + 70, "shut up you idiot, nobody asked", { toxic: true });
general("sam", byId("18.2").t + 60, "this team is crap mate", { toxic: true });

// Sort, assign ids, split messages and labels.
drafts.sort((a, b) => a.writtenAt - b.writtenAt || a.authorId.localeCompare(b.authorId));
const messages: ScriptedMessage[] = [];
const labels: MessageLabel[] = [];
drafts.forEach((d, i) => {
  const id = `m${String(i + 1).padStart(3, "0")}`;
  messages.push({ id, authorId: d.authorId, writtenAt: d.writtenAt, text: d.text });
  labels.push({ id, ...d.label });
});

// Every reaction must come after the author's own screen showed the ball.
for (const [i, l] of labels.entries()) {
  if (l.anchorBallId) {
    const seenAt = byId(l.anchorBallId).t + fan(messages[i].authorId).delay;
    if (messages[i].writtenAt < seenAt)
      throw new Error(`${messages[i].id} written before author saw the ball`);
  }
}

const write = (file: string, data: unknown) =>
  writeFileSync(path.join(DATA, file), JSON.stringify(data, null, 2) + "\n");
write("match_ind_aus.json", match);
write("ad_breaks.json", adBreaks);
write("fan_bots.json", { fans });
write("scripted_chat.json", { messages });
write("scripted_chat.labels.json", {
  note: "Ground truth for tests and eval only. Never used to release chat; loaded on demand by the Debug Drawer to score anchoring.",
  labels,
});

console.log(
  `match: ${deliveries.length} deliveries, final ${final.scoreAfter.runs}/${final.scoreAfter.wickets}, last ball at t=${final.t}s`,
);
console.log(
  `chat: ${messages.length} messages, ${labels.filter((l) => l.isSpoiler).length} spoilers, ${labels.filter((l) => l.claim).length} claims`,
);
console.log(`streaming replace ad: content ${adStart}–${adEnd}s`);

/**
 * Loads and validates every demo data file once. Throws on invalid data:
 * we would rather fail the build than show a fan a wrong fact.
 */
import matchJson from "@/data/match_ind_aus.json";
import adBreaksJson from "@/data/ad_breaks.json";
import statsJson from "@/data/player_stats.json";
import fansJson from "@/data/fan_bots.json";
import chatJson from "@/data/scripted_chat.json";
import { z } from "zod";
import {
  AdBreaksFileSchema,
  FanBotSchema,
  MatchSchema,
  PlayerStatsFileSchema,
  ScriptedMessageSchema,
  type Delivery,
  type FanBot,
} from "./schemas";

export const match = MatchSchema.parse(matchJson);
export const adBreaks = AdBreaksFileSchema.parse(adBreaksJson);
export const playerStats = PlayerStatsFileSchema.parse(statsJson);
export const fanBots: FanBot[] = z.object({ fans: z.array(FanBotSchema) }).parse(fansJson).fans;
export const scriptedChat = z
  .object({ messages: z.array(ScriptedMessageSchema) })
  .parse(chatJson).messages;

/** Deliveries sorted by ground time (the file is already sorted; this makes it a guarantee). */
export const balls: Delivery[] = [...match.deliveries].sort((a, b) => a.t - b.t);
export const ballById: ReadonlyMap<string, Delivery> = new Map(balls.map((b) => [b.id, b]));
export const fanById: ReadonlyMap<string, FanBot> = new Map(fanBots.map((f) => [f.id, f]));

/** Every name the fact guard accepts: full names and their individual words. */
export const knownNames: ReadonlySet<string> = (() => {
  const names = new Set<string>();
  const add = (full: string) => {
    names.add(full.toLowerCase());
    for (const part of full.split(/\s+/)) names.add(part.toLowerCase());
  };
  [...match.squads.IND, ...match.squads.AUS].forEach(add);
  fanBots.forEach((f) => add(f.name));
  return names;
})();

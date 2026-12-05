/**
 * Pre-generated AI output (from `npm run pregen`), validated at load time.
 * The demo plays the scripted chat and the scripted ad recaps from these, so
 * it works with no network.
 */
import anchorsJson from "@/data/generated/anchors.json";
import recapsJson from "@/data/generated/recaps.json";
import { AnchorsFileSchema } from "@/lib/data/schemas";
import { RecapsFileSchema } from "@/lib/recap/schema";

export const pregenAnchors = AnchorsFileSchema.parse(anchorsJson);
export const pregenRecaps = RecapsFileSchema.parse(recapsJson);

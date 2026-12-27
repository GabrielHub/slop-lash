// The Matchup Note's zod schema, for the server and tests. The browser reads
// modifiers.ts, which takes only the type, so it never ships zod.

import { z } from "zod";
import { NOTE_REASON_MAX } from "./constants";
import { MODIFIER_KEYS } from "./modifiers";

/** Model-facing: no numeric constraints (the decoder does not enforce them); code clamps. */
export const MatchupNoteSchema = z.object({
  side: z.enum(["A", "B"]),
  modifies: z.enum(MODIFIER_KEYS),
  value: z
    .number()
    .describe(
      "Power keys: points, -2 to 2. reach: -1 to 1. Multiplier keys (damageDealt, damageTaken, knockbackDealt, knockbackTaken, speed, staggerResist, hurtbox): percent change, -30 to 30. selfDamageOnHitTaken: HP per hit, -15 to 15. Immunity flags: 1",
    ),
  reason: z
    .string()
    .describe(`At most ${NOTE_REASON_MAX} characters, citing a trait, the item or the arena`),
});

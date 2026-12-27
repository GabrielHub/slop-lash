// The champion sheet's zod schemas, for the server and tests. The browser reads
// sheet.ts, which takes only types from here, so it never ships zod.
//
// The schemas are MODEL-FACING. Anthropic structured outputs enforce types,
// enums, nullability and property order, but not numeric ranges, string
// lengths or array counts, and the AI SDK validates the final output against
// the full zod schema. So the schemas only use what the decoder enforces
// (integers in range are enums), describe every other limit in text, and
// balanceChampion() enforces those limits in code. Property order is the
// streaming order: parts arrive before the name card.

import { z } from "zod";
import {
  BIO_MAX,
  MARKINGS_MAX,
  MIN_MOVE_TYPES,
  MOVE_COUNT,
  MOVE_NAME_MAX,
  NAME_MAX,
  NARRATION_LINE_MAX,
  PART_ID_MAX,
  PARTS_MAX,
  POWER_SUM,
  REJECTION_TEXT_MAX,
  STAT_SUM,
  TRAITS_MAX,
  TRAITS_MIN,
} from "./constants";
import { asRoot, normalizePart, PIPS, type Part } from "./sheet";
import {
  ANCHORS,
  BODY_PLANS,
  DELIVERIES,
  ELONGATIONS,
  EYE_STYLES,
  FINISHES,
  MARKING_KINDS,
  MOUTH_STYLES,
  MOVE_TYPES,
  PART_COLORS,
  PART_ROLES,
  PART_SHAPES,
  PART_SIZES,
  PROP_TAGS,
  TOY_COLORS,
  TRAITS,
} from "./vocab";

const PipSchema = z.literal(PIPS);

export const BodyPlanSchema = z.enum(BODY_PLANS);
export const ToyColorSchema = z.enum(TOY_COLORS);
export const TraitSchema = z.enum(TRAITS);
export const PropTagSchema = z.enum(PROP_TAGS);
export const AnchorSchema = z.enum(ANCHORS);

export const PartSchema = z.object({
  id: z
    .string()
    .describe(`Short unique id, at most ${PART_ID_MAX} characters, like "torso", "head", "leg1"`),
  role: z.enum(PART_ROLES),
  shape: z.enum(PART_SHAPES),
  size: z.enum(PART_SIZES),
  elongation: z.enum(ELONGATIONS),
  parent: z
    .string()
    .nullable()
    .describe("Id of an earlier part this one attaches to. Null only for the torso"),
  anchor: AnchorSchema.nullable().describe(
    "Where on the parent it attaches. Null only for the torso. Legs use leg1..leg8 and arms arm1..arm4 (odd left, even right, front to back)",
  ),
  color: z.enum(PART_COLORS),
  /** What it is made of; absent means vinyl (normalizePart drops "vinyl"). */
  finish: z.enum(FINISHES).optional(),
  mirror: z
    .boolean()
    .describe("True adds a mirrored copy across the midline. False on legN and armN anchors"),
});

export const MoveSchema = z.object({
  name: z.string().describe(`Move name, at most ${MOVE_NAME_MAX} characters`),
  type: z.enum(MOVE_TYPES),
  power: PipSchema.describe(`1-5; a champion's three powers sum to ${POWER_SUM}`),
  delivery: z.enum(DELIVERIES),
});

export const MarkingSchema = z.object({
  part: z.string().describe("Id of the part the marking is painted on"),
  kind: z.enum(MARKING_KINDS),
  color: z.enum(PART_COLORS).describe("Palette slot of the paint; never the part's own colour"),
});

const lines = (count: number, what: string) =>
  z
    .array(z.string())
    .describe(`Exactly ${count} lines ${what}, each at most ${NARRATION_LINE_MAX} characters`);

export const NarrationSchema = z.object({
  walkOn: lines(2, "for its walk-on"),
  landHit: lines(3, "for when it lands a hit"),
  takeHit: lines(2, "for when it takes a hit"),
  win: lines(2, "for when it wins"),
  lose: lines(2, "for when it loses"),
  ringOut: lines(2, "for when it is rung out"),
});

export const ChampionSchema = z.object({
  bodyPlan: BodyPlanSchema,
  palette: z.object({
    primary: ToyColorSchema,
    secondary: ToyColorSchema,
    accent: ToyColorSchema,
  }),
  parts: z
    .array(PartSchema)
    .describe(
      `1-${PARTS_MAX} parts: exactly one torso first, then head, legs, arms, extras. Every part after the torso names an earlier part as its parent`,
    ),
  markings: z
    .array(MarkingSchema)
    .optional()
    .describe(
      `Painted patterns: 0-${MARKINGS_MAX}, at most one per part, never in the part's own colour`,
    ),
  face: z.object({ eyes: z.enum(EYE_STYLES), mouth: z.enum(MOUTH_STYLES) }),
  item: PropTagSchema.nullable().describe("The held item, or null. An item part marks the grip"),
  stats: z
    .object({ heft: PipSchema, reach: PipSchema, chaos: PipSchema })
    .describe(`Each 1-5, summing to ${STAT_SUM}`),
  moves: z
    .array(MoveSchema)
    .describe(`Exactly ${MOVE_COUNT} moves covering at least ${MIN_MOVE_TYPES} types`),
  traits: z.array(TraitSchema).describe(`${TRAITS_MIN}-${TRAITS_MAX} different traits`),
  temperament: z
    .object({ aggression: z.number(), caution: z.number(), showboating: z.number() })
    .describe("Each between 0 and 1"),
  name: z.string().describe(`At most ${NAME_MAX} characters`),
  bio: z.string().describe(`One line, at most ${BIO_MAX} characters`),
  narration: NarrationSchema,
});

export const RejectionSchema = z.object({
  reason: z.string().describe(`A kind one-liner, at most ${REJECTION_TEXT_MAX} characters`),
  suggestion: z.string().describe(`What to try instead, at most ${REJECTION_TEXT_MAX} characters`),
});

/**
 * The champion as the model writes it: markings are required, so the model
 * weighs them every time and writes [] when there are none (and the decoder
 * never has to handle an optional property). Re-declaring the key keeps its
 * place right after the parts.
 */
export const ForgeChampionSchema = ChampionSchema.extend({
  markings: z
    .array(MarkingSchema)
    .describe(`0-${MARKINGS_MAX} painted markings, at most one per part; [] when none`),
});

export const ForgeResultSchema = z.object({
  verdict: z.enum(["FORGE", "REJECT"]),
  rejection: RejectionSchema.nullable().describe("Null exactly when the verdict is FORGE"),
  champion: ForgeChampionSchema.nullable().describe("Null exactly when the verdict is REJECT"),
});

// ---------------------------------------------------------------------------
// Live growth
// ---------------------------------------------------------------------------

/**
 * The longest prefix of streamed parts the stage can grow right now: a torso
 * first, then parts whose parent is already in the prefix. It stops at the
 * first part that is incomplete or does not fit (the final sheet fixes the
 * rest). Accepts a partial ForgeResult, a partial Champion, or a parts array.
 * A part counts once every field is present; `mirror` is the last property
 * in streaming order, so its arrival means the strings before it are closed.
 */
export function parsePartialParts(partial: unknown): Part[] {
  const parts = partsArrayOf(partial);
  const out: Part[] = [];
  const ids = new Set<string>();
  for (const raw of parts) {
    if (out.length >= PARTS_MAX) break;
    const parsed = PartSchema.safeParse(raw);
    if (!parsed.success) break;
    const normalized = normalizePart(parsed.data);
    const part = out.length === 0 ? asRoot(normalized) : normalized;
    if (!part.id || ids.has(part.id)) break;
    if (out.length === 0 ? part.role !== "torso" : part.role === "torso") break;
    if (out.length > 0 && (part.parent === null || !ids.has(part.parent) || !part.anchor)) break;
    out.push(part);
    ids.add(part.id);
  }
  return out;
}

function partsArrayOf(partial: unknown): unknown[] {
  if (Array.isArray(partial)) return partial;
  if (typeof partial !== "object" || partial === null) return [];
  const record = partial as Record<string, unknown>;
  if ("champion" in record) return partsArrayOf(record.champion ?? null);
  return Array.isArray(record.parts) ? record.parts : [];
}

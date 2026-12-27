// The zod schemas for drawings, for the server and tests. The browser reads
// strokes.ts, which takes only the types, so it never ships zod.

import { z } from "zod";
import { POINTS_PER_STROKE, STROKE_GRID, STROKES_PER_BATCH } from "./constants";
import { INKS } from "./vocab";

/** Palette index 0..5 (PHONE_PALETTE), 6 for the eraser, or 7..13 for a material ink (MATERIAL_INKS). */
export const StrokeColorSchema = z.literal(INKS.map((ink) => ink.index));

export const StrokeSchema = z.object({
  c: StrokeColorSchema,
  /** Brush: always 1, the one fixed brush (kept so a second brush can be added later). */
  w: z.literal(1),
  /** Flattened integer x, y pairs in 0..STROKE_GRID; one pair is a dot. */
  p: z
    .array(z.number().int().min(0).max(STROKE_GRID))
    .min(2)
    .max(POINTS_PER_STROKE * 2)
    .refine((points) => points.length % 2 === 0, "Points come in x, y pairs"),
});

/** One mutation's worth of strokes. */
export const StrokeBatchSchema = z.array(StrokeSchema).min(1).max(STROKES_PER_BATCH);

import { z } from 'zod';
import { spacingSchema, treeNodeSchema } from '../tree/schema.js';

/**
 * A beat plan is the vertical architecture of one frame: a thesis and a list of
 * shelves that split the frame by proportion. The plan never names coordinates
 * or colours; the compiler turns it into the layout tree.
 */

export const thesisSegmentSchema = z.object({
  text: z.string().min(1).max(28),
  accent: z.boolean().optional(),
});

export const thesisLineSchema = z
  .object({
    segments: z.array(thesisSegmentSchema).min(1).max(4),
    /** A per-line accent plate paints the line as a full-width pill. */
    plate: z.enum(['none', 'accent']).default('none'),
  })
  .superRefine((line, context) => {
    const length = line.segments.reduce((sum, segment) => sum + segment.text.length, 0);
    if (length > 28) {
      context.addIssue({
        code: 'custom',
        path: ['segments'],
        message: `thesis line is limited to 28 characters, got ${String(length)}`,
      });
    }
  });

export const thesisPlanSchema = z.object({
  lines: z.array(thesisLineSchema).min(1).max(3),
  align: z.enum(['center', 'left']).default('center'),
  /** Paint the whole thesis as a plate; `accent` is the lime pill of the reference. */
  plate: z.enum(['none', 'accent']).default('none'),
});

export const shelfRoleSchema = z.enum(['thesis', 'air', 'block']);

export const shelfSchema = z
  .object({
    /** Share of the vertical space; shelf heights are proportional to shares. */
    share: z.number().min(0.05).max(10),
    role: shelfRoleSchema,
    /** Cross-axis alignment inside a column shelf (horizontal). */
    align: z.enum(['start', 'center', 'end', 'stretch']).optional(),
    /** Main-axis alignment inside a column shelf (vertical). */
    justify: z.enum(['start', 'center', 'end', 'between']).optional(),
    padding: spacingSchema.optional(),
    paddingX: spacingSchema.optional(),
    paddingY: spacingSchema.optional(),
    block: treeNodeSchema.optional(),
  })
  .superRefine((shelf, context) => {
    if (shelf.role === 'block' && shelf.block === undefined) {
      context.addIssue({
        code: 'custom',
        path: ['block'],
        message: 'a block shelf needs a block',
      });
    }
    if (shelf.role !== 'block' && shelf.block !== undefined) {
      context.addIssue({
        code: 'custom',
        path: ['block'],
        message: `a ${shelf.role} shelf does not take a block`,
      });
    }
  });

export const beatPlanSchema = z
  .object({
    thesis: thesisPlanSchema,
    shelves: z.array(shelfSchema).min(2).max(9),
  })
  .superRefine((plan, context) => {
    const thesisShelves = plan.shelves.filter((shelf) => shelf.role === 'thesis');
    if (thesisShelves.length !== 1) {
      context.addIssue({
        code: 'custom',
        path: ['shelves'],
        message: `a beat plan needs exactly one thesis shelf, got ${String(thesisShelves.length)}`,
      });
    }
  });

export type ThesisLine = z.infer<typeof thesisLineSchema>;
export type ThesisPlan = z.infer<typeof thesisPlanSchema>;
export type ShelfPlan = z.infer<typeof shelfSchema>;
export type BeatPlan = z.infer<typeof beatPlanSchema>;

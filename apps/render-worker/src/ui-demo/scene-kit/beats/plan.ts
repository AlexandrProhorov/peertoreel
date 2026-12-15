import { z } from 'zod';
import { thesisPlanSchema } from '@peertoreel/contracts';
import { spacingSchema, treeNodeSchema } from '../tree/schema.js';

/**
 * A beat plan is the vertical architecture of one frame: a thesis and a list of
 * shelves that split the frame by proportion. The plan never names coordinates
 * or colours; the compiler turns it into the layout tree. Plan-level schemas
 * live in `@peertoreel/contracts`; the block tree stays renderer-internal.
 */

export { thesisLineSchema, thesisPlanSchema, thesisSegmentSchema } from '@peertoreel/contracts';
export type { ThesisLine, ThesisPlan } from '@peertoreel/contracts';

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

export type ShelfPlan = z.infer<typeof shelfSchema>;
export type BeatPlan = z.infer<typeof beatPlanSchema>;

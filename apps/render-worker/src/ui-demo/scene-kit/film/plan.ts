import { z } from 'zod';
import {
  chatSlotsSchema,
  comparisonSlotsSchema,
  pushListSlotsSchema,
} from '../frames/build.js';

const frameBase = {
  id: z.string().min(1).max(24),
  intent: z.string().min(1).max(160),
  narration: z.string().min(1).max(200),
};

/** What the model proposes: a frame type and its slots, never a layout. */
export const filmFrameSchema = z.discriminatedUnion('frame', [
  z.object({ ...frameBase, frame: z.literal('chat'), slots: chatSlotsSchema }),
  z.object({ ...frameBase, frame: z.literal('push-list'), slots: pushListSlotsSchema }),
  z.object({ ...frameBase, frame: z.literal('comparison'), slots: comparisonSlotsSchema }),
]);

export const filmPlanSchema = z.object({
  title: z.string().min(1).max(80),
  frames: z.array(filmFrameSchema).min(3).max(5),
});

export type FilmFramePlan = z.infer<typeof filmFrameSchema>;
export type FilmPlan = z.infer<typeof filmPlanSchema>;

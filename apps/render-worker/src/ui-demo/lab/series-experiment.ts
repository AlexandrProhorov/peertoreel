import { z } from 'zod';
import { FRAME_ZONES } from '../scene-kit/tree/zones.js';
import { frameChoiceSchema, FRAME_BRIEFS, type FrameBrief } from './frames-experiment.js';
import { frameIssues, type FrameSpec } from '../scene-kit/forms/frame-spec.js';
import { formIssues } from '../scene-kit/forms/validate.js';
import { frameSpot } from '../scene-kit/forms/series.js';

/** One content, ten frames: does the series read varied without adjacent twins? */

const seriesBrief = FRAME_BRIEFS.find((brief) => brief.id === 'sides');
if (seriesBrief === undefined) throw new Error('series brief "sides" is missing');

export const SERIES_BRIEF: FrameBrief = seriesBrief;
export const SERIES_LENGTH = 10;

export const seriesChoiceSchema = z.object({
  frames: z
    .array(
      z.preprocess((value: unknown) => {
        if (typeof value !== 'object' || value === null) return value;
        const frame = value as Record<string, unknown>;
        const placement = frame.placement;
        if (typeof placement !== 'object' || placement === null) return value;
        const flat = placement as Record<string, unknown>;
        if (flat.form !== undefined || flat.mode === undefined) return value;

        return {
          ...frame,
          placement: {
            form: { mode: flat.mode, ...(flat.zone === undefined ? {} : { zone: flat.zone }) },
            ...(flat.caption === undefined ? {} : { caption: flat.caption }),
          },
        };
      }, frameChoiceSchema),
    )
    .min(2)
    .max(SERIES_LENGTH),
});

export type SeriesChoice = z.infer<typeof seriesChoiceSchema>;

const ZONE_MENU = FRAME_ZONES.join(' | ');

export function seriesPrompt(brief: FrameBrief): { system: string; user: string } {
  return {
    system: `Ты собираешь серию из ${String(SERIES_LENGTH)} кадров для одного содержания.
Содержание фиксировано: заголовок и пункты менять нельзя. Каждый кадр — своя форма и своё место.

Данные:
${JSON.stringify(brief.slots, null, 2)}

Форма:
- entry: card | row (row требует value у каждого пункта)
- orientation: vertical | horizontal | grid
- connection: none | divider | rail (divider и rail только для vertical)
- distribution: start | center | end | between
- columns: 2 | 3 (только grid)
- ёмкость: vertical 2–8, horizontal 2–3, grid 2–6

Место:
- mode: full (форма на весь кадр) | portal (объект в клетке);
- zone: ${ZONE_MENU} — обязательна для portal, запрещена для full;
- caption.zone: ${ZONE_MENU} — подпись «${brief.caption}», только с portal и в другой клетке;
- портал: только vertical, 2–3 пункта, без grid.

Главное правило серии: соседние кадры не должны повторять mode + zone + caption.zone.
Не ставь middle-center подряд; используй разные клетки.

Ответ — только JSON:
{"frames":[{"composition":{"entry":"card","orientation":"vertical","connection":"divider","distribution":"start"},
 "placement":{"form":{"mode":"portal","zone":"middle-center"},"caption":{"zone":"bottom-center"}}}, ... ${String(SERIES_LENGTH)} штук]}
У full нет zone; у portal placement.form.zone обязательна.`,
    user: `Собери серию для «${brief.topic}».`,
  };
}

export function seriesFrameIssues(
  frames: readonly SeriesChoice['frames'][number][],
  slots: FrameBrief['slots'],
): string[][] {
  return frames.map((frame) => {
    const spec: FrameSpec = { composition: frame.composition, placement: frame.placement };
    const form = formIssues({ composition: frame.composition, slots }).map(
      (issue) => `${issue.code}: ${issue.message}`,
    );
    const placement = frameIssues(spec, slots).map(
      (issue) => `${issue.code}: ${issue.message}`,
    );

    return [...form, ...placement];
  });
}

export interface SeriesSummary {
  readonly requested: number;
  readonly valid: number;
  readonly uniqueSpots: number;
  readonly adjacentRepeats: number;
  readonly costUsd: number;
}

export function summarizeSeries(
  frames: readonly SeriesChoice['frames'][number][],
  costUsd: number,
): SeriesSummary {
  const specs = frames.map(
    (frame): FrameSpec => ({ composition: frame.composition, placement: frame.placement }),
  );
  const spots = specs.map((spec) => frameSpot(spec));
  const unique = new Set(spots);
  let repeats = 0;
  for (let index = 1; index < spots.length; index += 1) {
    if (spots[index] === spots[index - 1]) repeats += 1;
  }

  return {
    requested: SERIES_LENGTH,
    valid: frames.length,
    uniqueSpots: unique.size,
    adjacentRepeats: repeats,
    costUsd,
  };
}

import { z } from 'zod';
import {
  FORM_BRIEFS,
  formExperimentPrompt,
  summarizeForms,
  type FormBrief,
  type FormSample,
  type FormSummary,
} from './forms-experiment.js';
import { FRAME_ZONES } from '../scene-kit/tree/zones.js';
import {
  frameIssues,
  framePlacementSchema,
  type FrameSpec,
} from '../scene-kit/forms/frame-spec.js';
import { formCompositionSchema } from '../scene-kit/forms/spec.js';
import { formIssues } from '../scene-kit/forms/validate.js';

/**
 * Frame experiment: the model chooses the form AND where it lives.
 *
 * Same content, two more axes: full frame vs portal in a cell, plus an optional
 * caption cell. This is the first run where the frame, not the form, is the
 * subject.
 */

export interface FrameBrief extends FormBrief {
  readonly caption: string;
}

export const FRAME_BRIEFS: readonly FrameBrief[] = FORM_BRIEFS.map((brief) => ({
  ...brief,
  caption:
    brief.id === 'receipt'
      ? 'Списание за месяц'
      : brief.id === 'news'
        ? 'Что изменилось'
        : brief.id === 'sides'
          ? 'Два подхода'
          : 'Что входит',
}));

export const frameChoiceSchema = z.object({
  composition: formCompositionSchema,
  placement: framePlacementSchema,
});

export type FrameChoice = z.infer<typeof frameChoiceSchema>;

const ZONE_MENU = FRAME_ZONES.join(' | ');

export function framePrompt(brief: FrameBrief): { system: string; user: string } {
  const base = formExperimentPrompt(brief);

  return {
    system: `${base.system}

Теперь реши, где живёт кадр:
- placement.form.mode: full (форма на весь кадр) | portal (форма как объект в клетке);
- placement.form.zone: ${ZONE_MENU} — обязательна для portal, запрещена для full;
- placement.caption.zone: ${ZONE_MENU} — необязательная подпись «${brief.caption}»;
  только для portal и только в другой клетке; с full подпись не сочетается.
- портал показывает только vertical-список из 2–3 пунктов; grid и 5+ пунктов в портал нельзя;
- zone — только из списка выше, других значений нет.

Ответ — только JSON:
{"composition":{"entry":"...","orientation":"...","connection":"...","distribution":"...","columns":2},
 "placement":{"form":{"mode":"portal","zone":"middle-center"},"caption":{"zone":"bottom-center"}}}`,
    user: `Собери кадр «${brief.topic}».`,
  };
}

export function frameExperimentIssues(choice: FrameChoice, slots: FormBrief['slots']): string[] {
  const form = formIssues({ composition: choice.composition, slots }).map(
    (issue) => `${issue.code}: ${issue.message}`,
  );
  const spec: FrameSpec = { composition: choice.composition, placement: choice.placement };

  return [...form, ...frameIssues(spec, slots).map((issue) => `${issue.code}: ${issue.message}`)];
}

export interface FrameSample extends FormSample {
  readonly placement: FrameChoice['placement'] | null;
}

export function summarizeFrames(
  samples: readonly FrameSample[],
  costUsd: number,
  budgetExceeded: boolean,
): FormSummary {
  return summarizeForms(samples, costUsd, budgetExceeded);
}

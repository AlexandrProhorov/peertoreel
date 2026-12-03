import { z } from 'zod';
import {
  DIALOGUE_AXIS_VALUES,
  DIALOGUE_PRESET_IDS,
  composeDialogue,
  dialogueContract,
  dialogueCompositionSchema,
  validateDialogueComposition,
  type DialogueComposition,
  type DialoguePresetId,
  type DialogueSlots,
} from '../scene-kit/relations/dialogue.js';
import { treeIssues, type TreeNode } from '../scene-kit/tree/schema.js';
import { TREE_PRESETS } from '../scene-kit/tree/style.js';

/**
 * R2 experiment: one fixed dialogue, several compositions.
 *
 * The model never sees or edits the content; it only chooses a composition and
 * a preset. Two baselines are fixed in code, the third frame is the model's
 * choice and must differ from both.
 */

export const R2_SLOTS: DialogueSlots = {
  title: 'Спор о списании',
  messages: [
    { from: 'client', text: 'Почему списали 990 ₽?' },
    { from: 'support', text: 'Первый месяц был бесплатным' },
    { from: 'support', text: 'Это уже второй месяц', emphasis: true },
    { from: 'client', text: 'Как отменить?' },
  ],
};

/** Three replies: horizontal becomes legal, so the choice space changes. */
export const R2_SLOTS_SHORT: DialogueSlots = {
  title: 'Отмена подписки',
  messages: [
    { from: 'client', text: 'Почему списали 990 ₽?' },
    { from: 'support', text: 'Это уже второй месяц', emphasis: true },
    { from: 'client', text: 'Как отменить?' },
  ],
};

/** Five replies: the upper vertical bound, with a two-reply speaker run. */
export const R2_SLOTS_FIVE: DialogueSlots = {
  title: 'Спор о списании',
  messages: [
    { from: 'client', text: 'Почему списали 990 ₽?' },
    { from: 'support', text: 'Первый месяц был бесплатным' },
    { from: 'support', text: 'Это уже второй месяц', emphasis: true },
    { from: 'client', text: 'Как отменить?' },
    { from: 'support', text: 'До 5 числа, без списаний' },
  ],
};

/** A different topic: two tariffs, four replies, two numbers to preserve. */
export const R2_SLOTS_TARIFFS: DialogueSlots = {
  title: 'Два тарифа',
  messages: [
    { from: 'client', text: 'Сколько стоит Базовый?' },
    { from: 'support', text: 'Базовый — 490 ₽ в месяц' },
    { from: 'client', text: 'А Pro?' },
    { from: 'support', text: 'Pro — 990 ₽, в него входит Базовый', emphasis: true },
  ],
};

/** The richer dialogue from the R2 revision: 8 replies, runs, long and short lines. */
export const R2_SLOTS_RICH: DialogueSlots = {
  title: 'Спор о списании',
  messages: [
    { from: 'client', text: 'Почему списали 990 ₽? Я думал, первый месяц бесплатный.' },
    { from: 'support', text: 'Первый месяц действительно бесплатный.' },
    { from: 'client', text: 'Тогда откуда списание?' },
    { from: 'support', text: 'Бесплатный период закончился 12 ноября.' },
    { from: 'support', text: 'Сейчас у вас активна подписка Pro.' },
    { from: 'client', text: 'Я не собирался её продлевать.' },
    {
      from: 'support',
      text: 'Могу помочь отменить подписку. После отмены доступ сохранится до конца оплаченного периода.',
      emphasis: true,
    },
    { from: 'client', text: 'Хорошо, отменяйте.' },
  ],
};

export const CONTENT_SLOTS = {
  long: R2_SLOTS,
  short: R2_SLOTS_SHORT,
  five: R2_SLOTS_FIVE,
  tariffs: R2_SLOTS_TARIFFS,
  rich: R2_SLOTS_RICH,
} as const;

export type ContentId = keyof typeof CONTENT_SLOTS;

export interface DialogueChoice {
  readonly composition: DialogueComposition;
  readonly preset: DialoguePresetId;
}

export const dialogueChoiceSchema = z.object({
  composition: dialogueCompositionSchema,
  preset: z.enum(DIALOGUE_PRESET_IDS),
});

/**
 * A — alternating chat with the support participant highlighted; B — grouped
 * chronological feed. The third family (single stream with participant focus)
 * is left to the model.
 */
export const BASELINES: readonly DialogueChoice[] = [
  {
    preset: 'bubble',
    composition: {
      orientation: 'vertical',
      grouping: 'individual',
      connection: 'none',
      distribution: 'alternating',
      speakerHighlight: 'support',
    },
  },
  {
    preset: 'card',
    composition: {
      orientation: 'vertical',
      grouping: 'speaker-runs',
      connection: 'line',
      distribution: 'single-track',
      speakerHighlight: 'none',
    },
  },
];

export function compositionKey(choice: DialogueChoice): string {
  const { orientation, grouping, connection, distribution, speakerHighlight } =
    choice.composition;

  return `${choice.preset}:${orientation}/${grouping}/${connection}/${distribution}/${speakerHighlight}`;
}

export type CompositionFamily = 'alternating' | 'grouped' | 'focus' | 'single-track';

/**
 * The three readings the experiment cares about are structural, not stylistic:
 * alternation, grouping, and a single stream that highlights one participant.
 * Style is excluded; a family may contain several keys.
 */
export function compositionFamily(choice: DialogueChoice): CompositionFamily {
  const { composition } = choice;

  if (composition.distribution === 'alternating') return 'alternating';
  if (composition.grouping === 'speaker-runs') return 'grouped';
  if (composition.speakerHighlight !== 'none') return 'focus';

  return 'single-track';
}

/** Capacity, compatibility and affordance checks, as typed reasons. */
export function choiceIssues(choice: DialogueChoice, slots: DialogueSlots = R2_SLOTS): string[] {
  return validateDialogueComposition(slots, choice.composition, TREE_PRESETS[choice.preset]).map(
    (issue) => `${issue.code}: ${issue.message}`,
  );
}

/** Composition rules plus the experiment rule: do not repeat a baseline. */
export function experimentIssues(
  choice: DialogueChoice,
  slots: DialogueSlots = R2_SLOTS,
): string[] {
  const issues = choiceIssues(choice, slots);

  if (BASELINES.some((baseline) => compositionKey(baseline) === compositionKey(choice))) {
    issues.push('incompatible: choose a composition different from the two baselines');
  }

  return issues;
}

export interface BuiltFrame {
  readonly tree: TreeNode;
  readonly structural: string[];
}

export function buildFrame(choice: DialogueChoice, slots: DialogueSlots = R2_SLOTS): BuiltFrame {
  const { tree } = composeDialogue(slots, choice.composition, choice.preset);

  return { tree, structural: [...treeIssues(tree), ...dialogueContract(tree)] };
}

const AXIS_MENU = Object.entries(DIALOGUE_AXIS_VALUES)
  .map(([axis, values]) => `- ${axis}: ${values.join(' | ')}`)
  .join('\n');

const BASELINE_TEXT = BASELINES.map(
  (baseline, index) => `${index === 0 ? 'A' : 'B'}: ${compositionKey(baseline)}`,
).join('\n');

/** The model sees the content and the menu, never the tree or the content fields. */
export function buildPrompt(slots: DialogueSlots = R2_SLOTS): { system: string; user: string } {
  return {
    system: `Ты выбираешь композицию для одного и того же диалога. Содержание фиксировано:
менять реплики, порядок, заголовок и emphasis нельзя. Ты выбираешь только способ показа.

Диалог:
${JSON.stringify(slots, null, 2)}

Оси композиции:
${AXIS_MENU}
- preset: ${DIALOGUE_PRESET_IDS.join(' | ')}

Не смешивай три вещи:
- side (кто написал) — уже задан в содержании;
- speakerHighlight — визуально выделяет ВСЕ реплики выбранного участника;
- emphasis — содержательный акцент на ОДНУ реплику, уже задан в содержании.

Ограничения (код отклонит невалидную комбинацию):
- horizontal — только 2–3 реплики; vertical — 2–8;
- horizontal несовместим с alternating, line и speaker-runs;
- speaker-runs склеивает только подряд идущие реплики одного спикера;
- emphasis нельзя убрать или продублировать.

Три разных способа прочтения:
- чередование в две стороны;
- лента с группировкой соседних реплик;
- единый поток с фокусом на участнике (speakerHighlight ≠ none).

Два базовых кадра уже написаны в коде, их повторять нельзя:
${BASELINE_TEXT}

Выбери третий кадр: другую валидную комбинацию, желательно из третьего семейства —
единый поток с фокусом на участнике.

Ответ — только JSON:
{"composition": {"orientation": "...", "grouping": "...", "connection": "...", "distribution": "...", "speakerHighlight": "none" | "client" | "support"}, "preset": "..."}`,
    user: 'Выбери третью композицию для этого диалога.',
  };
}

export interface SampleRecord {
  readonly index: number;
  readonly choice: DialogueChoice | null;
  readonly valid: boolean;
  readonly issues: string[];
  readonly retries: number;
}

export interface ExperimentSummary {
  readonly runs: number;
  readonly valid: number;
  readonly invalid: number;
  readonly retries: number;
  readonly unique: number;
  readonly frequency: Record<string, number>;
  /** Structural readings: alternation, grouping, focus, plain single track. */
  readonly families: Record<string, number>;
  readonly uniqueFamilies: number;
  /** Share of valid samples taken by the most frequent composition. */
  readonly dominantShare: number;
  readonly collapsed: boolean;
  readonly costUsd: number;
}

export function summarize(
  samples: readonly SampleRecord[],
  costUsd: number,
): ExperimentSummary {
  const valid = samples.filter(
    (sample): sample is SampleRecord & { choice: DialogueChoice } =>
      sample.valid && sample.choice !== null,
  );
  const frequency: Record<string, number> = {};
  const families: Record<string, number> = {};

  for (const sample of valid) {
    const key = compositionKey(sample.choice);
    frequency[key] = (frequency[key] ?? 0) + 1;
    const family = compositionFamily(sample.choice);
    families[family] = (families[family] ?? 0) + 1;
  }

  const unique = Object.keys(frequency).length;
  const counts = Object.values(frequency);
  const dominantShare =
    valid.length === 0 || counts.length === 0 ? 0 : Math.max(...counts) / valid.length;

  return {
    runs: samples.length,
    valid: valid.length,
    invalid: samples.length - valid.length,
    retries: samples.reduce((total, sample) => total + sample.retries, 0),
    unique,
    frequency,
    families,
    uniqueFamilies: Object.keys(families).length,
    dominantShare,
    collapsed: unique < 2,
    costUsd,
  };
}

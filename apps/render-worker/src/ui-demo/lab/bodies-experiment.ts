import { z } from 'zod';
import { composeComparison, type ComparisonSlots } from '../scene-kit/relations/comparison.js';
import { compileForm } from '../scene-kit/forms/compile.js';
import { formSpecSchema, type FormSpec, type FormSlots } from '../scene-kit/forms/spec.js';
import type { TreeNode } from '../scene-kit/tree/schema.js';

/**
 * Body matrix, first six: comparison, set and sequence each choose two bodies
 * from a small menu. Full frame only; zones are a separate slice.
 */

export const BODY_UNITS = ['comparison', 'set', 'sequence'] as const;
export type BodyUnit = (typeof BODY_UNITS)[number];

export const BODY_MENU: Record<BodyUnit, readonly string[]> = {
  comparison: ['table', 'bars', 'plot'],
  set: ['feed', 'grid', 'row'],
  sequence: ['receipt', 'rows'],
};

export const bodyChoiceSchema = z.object({
  choices: z
    .array(
      z.object({
        unit: z.enum(BODY_UNITS),
        bodies: z.array(z.string().min(1).max(12)).length(2),
      }),
    )
    .length(BODY_UNITS.length),
});

export type BodyChoice = z.infer<typeof bodyChoiceSchema>;

const COMPARISON: ComparisonSlots = {
  title: 'Тарифы',
  objects: [
    { id: 'start', label: 'Старт' },
    { id: 'base', label: 'Базовый' },
    { id: 'pro', label: 'Pro' },
  ],
  criteria: [
    { id: 'price', label: 'Цена', kind: 'quantitative', unit: '₽', direction: 'lower' },
    { id: 'features', label: 'Функции', kind: 'quantitative', unit: 'шт.', direction: 'higher' },
  ],
  cells: [
    { objectId: 'start', criterionId: 'price', value: 0 },
    { objectId: 'base', criterionId: 'price', value: 490 },
    { objectId: 'pro', criterionId: 'price', value: 990 },
    { objectId: 'start', criterionId: 'features', value: 3 },
    { objectId: 'base', criterionId: 'features', value: 10 },
    { objectId: 'pro', criterionId: 'features', value: 50 },
  ],
  reference: [{ criterionId: 'price', objectId: 'base' }],
};

const SET: FormSlots = {
  title: 'Что входит',
  items: [
    { id: 'speed', label: 'Скорость', body: '1 Гбит/с' },
    { id: 'backup', label: 'Бэкап', body: '24 часа' },
    { id: 'access', label: 'Доступ', body: 'из любой страны' },
  ],
};

const SEQUENCE: FormSlots = {
  title: 'Списание',
  items: [
    { id: 'plan', label: 'Подписка', value: '490 ₽' },
    { id: 'seats', label: 'Места', value: '1 470 ₽' },
    { id: 'discount', label: 'Скидка', value: '−20%' },
    { id: 'total', label: 'Итого', value: '1 568 ₽' },
  ],
};

export function bodyPrompt(): { system: string; user: string } {
  return {
    system: `Ты выбираешь, каким телом показать три содержания. Кадр — полный, место не выбираешь.
Для каждой единицы выбери ДВА разных тела из меню.

Содержания:
1. comparison — тарифы: ${JSON.stringify(COMPARISON, null, 1)}
2. set — что входит: ${JSON.stringify(SET, null, 1)}
3. sequence — списание: ${JSON.stringify(SEQUENCE, null, 1)}

Меню тел:
${BODY_UNITS.map((unit) => `- ${unit}: ${BODY_MENU[unit].join(' | ')}`).join('\n')}

Ограничения: ровно 2 тела на единицу, без повторов; тела только из меню этой единицы.
Ответ — только JSON:
{"choices":[{"unit":"comparison","bodies":["table","bars"]},{"unit":"set","bodies":["feed","grid"]},{"unit":"sequence","bodies":["receipt","rows"]}]}`,
    user: 'Выбери тела для трёх содержаний.',
  };
}

export function bodyIssues(choice: BodyChoice): string[] {
  const issues: string[] = [];
  const seen = new Set<string>();

  for (const entry of choice.choices) {
    if (seen.has(entry.unit)) issues.push(`unit ${entry.unit} appears twice`);
    seen.add(entry.unit);

    const allowed = BODY_MENU[entry.unit];
    if (new Set(entry.bodies).size !== entry.bodies.length) {
      issues.push(`unit ${entry.unit} repeats a body`);
    }
    for (const body of entry.bodies) {
      if (!allowed.includes(body)) {
        issues.push(`body ${body} is not available for ${entry.unit}`);
      }
    }
  }

  for (const unit of BODY_UNITS) {
    if (!seen.has(unit)) issues.push(`unit ${unit} is missing`);
  }

  return issues;
}

function comparisonTree(body: string): TreeNode {
  if (body === 'bars') {
    return composeComparison(COMPARISON, {
      view: 'table',
      orientation: 'criteria-rows',
      valueEncoding: 'bar',
    }).tree;
  }
  if (body === 'plot') {
    return composeComparison(COMPARISON, { view: 'tradeoff' }).tree;
  }

  return composeComparison(COMPARISON, { view: 'table', orientation: 'criteria-rows' }).tree;
}

function formSpec(body: string): FormSpec {
  if (body === 'grid') {
    return formSpecSchema.parse({
      composition: {
        entry: 'card',
        orientation: 'grid',
        connection: 'none',
        distribution: 'start',
        columns: 2,
      },
      slots: SET,
    });
  }
  if (body === 'row') {
    return formSpecSchema.parse({
      composition: {
        entry: 'card',
        orientation: 'horizontal',
        connection: 'none',
        distribution: 'between',
      },
      slots: SET,
    });
  }
  if (body === 'rows') {
    return formSpecSchema.parse({
      composition: {
        entry: 'row',
        orientation: 'vertical',
        connection: 'none',
        distribution: 'start',
      },
      slots: SEQUENCE,
    });
  }
  if (body === 'receipt') {
    return formSpecSchema.parse({
      composition: {
        entry: 'row',
        orientation: 'vertical',
        connection: 'divider',
        distribution: 'start',
      },
      slots: SEQUENCE,
    });
  }

  return formSpecSchema.parse({
    composition: {
      entry: 'card',
      orientation: 'vertical',
      connection: 'divider',
      distribution: 'start',
    },
    slots: SET,
  });
}

export function buildBody(unit: BodyUnit, body: string): TreeNode {
  if (unit === 'comparison') return comparisonTree(body);

  const spec = formSpec(body);
  const slots = unit === 'sequence' ? SEQUENCE : SET;

  return compileForm({ ...spec, slots }).tree;
}

export interface BodyFrame {
  readonly unit: BodyUnit;
  readonly body: string;
  readonly tree: TreeNode;
}

export function buildBodyFrames(choice: BodyChoice): BodyFrame[] {
  return choice.choices.flatMap((entry) =>
    entry.bodies.map((body) => ({
      unit: entry.unit,
      body,
      tree: buildBody(entry.unit, body),
    })),
  );
}

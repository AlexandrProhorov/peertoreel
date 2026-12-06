import { z } from 'zod';
import {
  FORM_CONNECTIONS,
  FORM_DISTRIBUTIONS,
  FORM_ENTRIES,
  FORM_ORIENTATIONS,
  formCompositionSchema,
  formKey,
  type FormComposition,
  type FormSlots,
} from '../scene-kit/forms/spec.js';
import { compileForm, planForm } from '../scene-kit/forms/compile.js';
import { treeIssues, type TreeNode } from '../scene-kit/tree/schema.js';

/**
 * Forms experiment: content is fixed, the model writes the composition spec.
 *
 * This is the opposite of C0 (where the model chose content). Here we ask one
 * question: does the model explore the form space, or collapse to one skeleton?
 */

export interface FormBrief {
  readonly id: string;
  readonly topic: string;
  readonly slots: FormSlots;
}

export const FORM_BRIEFS: readonly FormBrief[] = [
  {
    id: 'news',
    topic: 'Новости продукта',
    slots: {
      title: 'Что нового',
      items: [
        { id: 'a', label: 'Новый тариф', body: '490 ₽ в месяц', meta: 'сегодня' },
        { id: 'b', label: 'Поддержка 24/7', body: 'Ответ за две минуты', meta: '2 мин' },
        { id: 'c', label: 'Пробный период', body: '14 дней бесплатно' },
        { id: 'd', label: 'Экспорт данных', body: 'CSV и JSON' },
        { id: 'e', label: 'Аудит доступа', body: 'Журнал входов' },
      ],
    },
  },
  {
    id: 'receipt',
    topic: 'Чек списания',
    slots: {
      title: 'Списание',
      items: [
        { id: 'plan', label: 'Подписка', value: '490 ₽' },
        { id: 'seats', label: 'Места, 3 шт.', value: '1 470 ₽' },
        { id: 'discount', label: 'Скидка', value: '−20%' },
        { id: 'total', label: 'Итого', value: '1 568 ₽' },
      ],
    },
  },
  {
    id: 'sides',
    topic: 'Два подхода',
    slots: {
      title: 'До и после',
      items: [
        { id: 'before', label: 'Вручную', body: 'Час на отчёт' },
        { id: 'after', label: 'Автоматически', body: 'Минута на отчёт' },
      ],
    },
  },
  {
    id: 'features',
    topic: 'Что входит',
    slots: {
      title: 'Что входит',
      items: [
        { id: 'speed', label: 'Скорость', body: 'До 1 Гбит/с' },
        { id: 'backup', label: 'Бэкап', body: 'Каждые 24 часа' },
        { id: 'access', label: 'Доступ', body: 'Из любой страны' },
        { id: 'support', label: 'Поддержка', body: 'Круглосуточно' },
        { id: 'audit', label: 'Аудит', body: 'Журнал входов' },
        { id: 'export', label: 'Экспорт', body: 'CSV и JSON' },
      ],
    },
  },
];

export const formChoiceSchema = z.object({
  composition: formCompositionSchema,
});

export type FormChoice = z.infer<typeof formChoiceSchema>;

const MENU = `- entry: ${FORM_ENTRIES.join(' | ')} (row требует value у каждого пункта)
- orientation: ${FORM_ORIENTATIONS.join(' | ')}
- connection: ${FORM_CONNECTIONS.join(' | ')} (divider и rail только для vertical)
- distribution: ${FORM_DISTRIBUTIONS.join(' | ')}
- columns: 2 | 3 (только grid)`;

export function formExperimentPrompt(brief: FormBrief): { system: string; user: string } {
  return {
    system: `Ты выбираешь, как собрать кадр из готовых деталей. Содержание фиксировано:
заголовок и пункты менять нельзя. Ты выбираешь только композицию.

Тема: ${brief.topic}

Данные:
${JSON.stringify(brief.slots, null, 2)}

Меню (код отклонит нелегальную комбинацию):
${MENU}

Ёмкость: vertical 2–8, horizontal 2–3, grid 2–6 пунктов.

Выбери одну комбинацию, которая лучше всего показывает ЭТО содержание.
Не пиши null и пустые строки: неиспользуемые поля опускай.

Ответ — только JSON:
{"composition":{"entry":"...","orientation":"...","connection":"...","distribution":"...","columns":2}}`,
    user: `Собери кадр «${brief.topic}».`,
  };
}

export function formExperimentIssues(choice: FormChoice, slots: FormSlots): string[] {
  return planForm({ composition: choice.composition, slots }).issues;
}

export interface FormSample {
  readonly brief: string;
  readonly composition: FormComposition | null;
  readonly valid: boolean;
  readonly issues: string[];
  readonly rejections: string[];
  readonly retries: number;
}

export interface FormBuilt {
  readonly brief: string;
  readonly key: string;
  readonly tree: TreeNode;
  readonly issues: string[];
}

export function buildForm(choice: FormChoice, slots: FormSlots): FormBuilt {
  const built = compileForm({ composition: choice.composition, slots });

  return {
    brief: '',
    key: built.key,
    tree: built.tree,
    issues: treeIssues(built.tree),
  };
}

export interface FormSummary {
  readonly runs: number;
  readonly valid: number;
  readonly invalid: number;
  readonly retries: number;
  readonly unique: number;
  readonly keys: Record<string, number>;
  readonly costUsd: number;
  readonly budgetExceeded: boolean;
}

export function summarizeForms(
  samples: readonly FormSample[],
  costUsd: number,
  budgetExceeded: boolean,
): FormSummary {
  const valid = samples.filter(
    (sample): sample is FormSample & { composition: FormComposition } =>
      sample.valid && sample.composition !== null,
  );
  const keys: Record<string, number> = {};
  for (const sample of valid) {
    const key = formKey(sample.composition);
    keys[key] = (keys[key] ?? 0) + 1;
  }

  return {
    runs: samples.length,
    valid: valid.length,
    invalid: samples.length - valid.length,
    retries: samples.reduce((total, sample) => total + sample.retries, 0),
    unique: Object.keys(keys).length,
    keys,
    costUsd,
    budgetExceeded,
  };
}

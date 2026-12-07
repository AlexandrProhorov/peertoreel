import { z } from 'zod';
import { assemblySpecSchema, type AssemblySpec } from '../scene-kit/assemblies/assembly.js';
import { compileAssembly, planAssembly } from '../scene-kit/assemblies/compile.js';
import {
  MATERIALS,
  countsLabel,
  type MaterialName,
  type MaterialSlots,
} from '../scene-kit/assemblies/material.js';
import { describeAssembly } from '../scene-kit/assemblies/series.js';
import {
  DEFAULT_UNIT_FORMS,
  FOCAL_UNIT_FORMS,
} from '../scene-kit/assemblies/unit-forms.js';
import { visualKey } from '../scene-kit/assemblies/variants.js';
import { COMPOSITION_AXES } from '../scene-kit/forms/composition.js';
import { treeIssues, type TreeNode } from '../scene-kit/tree/schema.js';

/**
 * Series experiment: ten contents, two arms. The model picks one assembly per
 * frame; the code arm assigns legal records with a seeded series rule. Both
 * arms use the same contents and the same compiler.
 */

export interface SeriesBrief {
  readonly id: string;
  readonly topic: string;
  readonly material: MaterialName;
  readonly slots: MaterialSlots;
}

export const SERIES_BRIEFS: readonly SeriesBrief[] = [
  {
    id: 'features',
    topic: 'Что входит в тариф',
    material: 'set',
    slots: {
      title: 'Что входит',
      items: [
        { title: 'Скорость', note: '1 Гбит/с', meta: 'в тарифе' },
        { title: 'Бэкап', note: 'каждые 24 часа' },
        { title: 'Доступ', note: 'из любой страны' },
        { title: 'Поддержка', note: 'круглосуточно' },
      ],
    },
  },
  {
    id: 'billing',
    topic: 'Списание за месяц',
    material: 'sequence',
    slots: {
      title: 'Списание',
      items: [
        { title: 'Подписка', note: '490 ₽' },
        { title: 'Места, 3 шт.', note: '1 470 ₽' },
        { title: 'Скидка за год', note: '−20%' },
        { title: 'Итого', note: '1 568 ₽', meta: 'оплачено' },
      ],
    },
  },
  {
    id: 'updates',
    topic: 'Обновление 2.4',
    material: 'set',
    slots: {
      title: 'Что нового',
      items: [
        { title: 'Новый тариф', note: '490 ₽', meta: 'с сегодня' },
        { title: 'Поддержка', note: '2 минуты' },
        { title: 'Пробный период', note: '14 дней' },
        { title: 'Экспорт', note: 'CSV и JSON' },
      ],
    },
  },
  {
    id: 'launch',
    topic: 'Запуск за четыре шага',
    material: 'sequence',
    slots: {
      title: 'Запуск',
      items: [
        { title: 'Заявка', note: '5 минут' },
        { title: 'Проверка', note: '1 день' },
        { title: 'Настройка', note: '2 дня' },
        { title: 'Запуск', note: 'готово' },
      ],
    },
  },
  {
    id: 'devices',
    topic: 'Где работает сервис',
    material: 'set',
    slots: {
      title: 'Где работает',
      items: [
        { title: 'Телефон', note: 'iPhone и Android' },
        { title: 'Браузер', note: 'Chrome и Safari' },
        { title: 'Планшет', note: 'iPad' },
        { title: 'Часы', note: 'Apple Watch' },
      ],
    },
  },
  {
    id: 'refund',
    topic: 'Как вернуть деньги',
    material: 'sequence',
    slots: {
      title: 'Возврат',
      items: [
        { title: 'Заявка', note: 'в чате' },
        { title: 'Проверка', note: 'до 3 дней' },
        { title: 'Решение', note: 'письмом' },
        { title: 'Деньги', note: 'до 10 дней' },
      ],
    },
  },
  {
    id: 'security',
    topic: 'Защита аккаунта',
    material: 'set',
    slots: {
      title: 'Защита',
      items: [
        { title: 'Двухфакторка', note: 'включена' },
        { title: 'Журнал входов', note: '30 дней' },
        { title: 'Пароли', note: 'в менеджере' },
        { title: 'Выход', note: 'на всех устройствах' },
      ],
    },
  },
  {
    id: 'onboarding',
    topic: 'Первые дни в сервисе',
    material: 'sequence',
    slots: {
      title: 'Первые дни',
      items: [
        { title: 'Регистрация', note: 'минута' },
        { title: 'Команда', note: '2 минуты' },
        { title: 'Первый проект', note: 'день' },
        { title: 'Отчёт', note: 'неделя' },
      ],
    },
  },
  {
    id: 'limits',
    topic: 'Лимиты тарифа',
    material: 'set',
    slots: {
      title: 'Лимиты',
      items: [
        { title: 'Места', note: '3' },
        { title: 'Проекты', note: '50' },
        { title: 'Экспорт', note: 'без лимита' },
        { title: 'История', note: '12 месяцев' },
      ],
    },
  },
  {
    id: 'incident',
    topic: 'Что было со сбоем',
    material: 'sequence',
    slots: {
      title: 'Сбой',
      items: [
        { title: 'Обнаружили', note: '09:10' },
        { title: 'Локализовали', note: '09:40' },
        { title: 'Починили', note: '10:15' },
        { title: 'Отчёт', note: '11:00' },
      ],
    },
  },
];

export const seriesChoiceSchema = z.object({
  assembly: assemblySpecSchema,
});

export type SeriesChoice = z.infer<typeof seriesChoiceSchema>;

function menu(): string {
  return [
    `- orientation: ${COMPOSITION_AXES.orientation.join(' | ')} (sequence читается только вертикально)`,
    `- connection: ${COMPOSITION_AXES.connection.join(' | ')} (divider и rail только vertical; horizontal и grid без связки)`,
    `- distribution: ${COMPOSITION_AXES.distribution.join(' | ')} (grid всегда start)`,
    '- columns: 2 | 3 (только grid, обязателен)',
    `- defaultForm: ${DEFAULT_UNIT_FORMS.join(' | ')} — форма единицы для всех элементов; stat только для значения с числом`,
    `- focal: {"index": 0..N-1, "form": ${FOCAL_UNIT_FORMS.join(' | ')}} — один фокусный элемент; форма отличается от defaultForm; stat только для значения с числом`,
    '- numbered: true (только sequence)',
  ].join('\n');
}

export function seriesPrompt(
  brief: SeriesBrief,
  previous: AssemblySpec | undefined,
): { system: string; user: string } {
  const material = MATERIALS[brief.material];
  const reading =
    material.reading === 'equal'
      ? 'равные факты, порядок не важен'
      : 'порядок — смысл, элементы читаются сверху вниз';
  const previousLine =
    previous === undefined
      ? ''
      : `\nПредыдущий кадр серии: ${describeAssembly(previous)}. Не повторяй его форму.\n`;

  return {
    system: `Ты выбираешь форму одного кадра. Содержание и материал фиксированы:
текст менять нельзя, ты выбираешь только форму.

Тема: ${brief.topic}
Материал: ${brief.material} — ${reading}; допустимо ${countsLabel(material.counts)} элементов.

Данные:
${JSON.stringify(brief.slots, null, 2)}

Оси и формы единиц (код отклонит нелегальную комбинацию):
${menu()}
Ёмкость ориентации: vertical 2–8, horizontal 2–3, grid 2–6.

Выбери одну запись, которая лучше показывает это содержание.
${previousLine}
Ответ — только JSON:
{"assembly":{"material":"${brief.material}","orientation":"...","connection":"...","distribution":"...","defaultForm":"...","focal":{"index":0,"form":"..."}}}`,
    user: `Собери кадр «${brief.topic}».`,
  };
}

export function seriesChoiceIssues(choice: SeriesChoice, brief: SeriesBrief): string[] {
  const issues: string[] = [];

  if (choice.assembly.material !== brief.material) {
    issues.push(
      `material ${choice.assembly.material} does not match ${brief.material}`,
    );
  }
  issues.push(...planAssembly(choice.assembly, brief.slots).issues);

  return issues;
}

export interface SeriesFrame {
  readonly brief: string;
  readonly spec: AssemblySpec;
  readonly key: string;
  readonly visual: string;
  readonly tree: TreeNode;
  readonly issues: string[];
}

export function buildSeriesFrame(brief: SeriesBrief, spec: AssemblySpec): SeriesFrame {
  const built = compileAssembly(spec, brief.slots);

  return {
    brief: brief.id,
    spec,
    key: built.key,
    visual: visualKey(spec),
    tree: built.tree,
    issues: treeIssues(built.tree),
  };
}

import { z } from 'zod';
import { assemblyKey, assemblySpecSchema } from '../scene-kit/assemblies/assembly.js';
import {
  DEFAULT_UNIT_FORMS,
  FOCAL_UNIT_FORMS,
} from '../scene-kit/assemblies/unit-forms.js';
import { compileAssembly, planAssembly } from '../scene-kit/assemblies/compile.js';
import {
  MATERIALS,
  countsLabel,
  type MaterialName,
  type MaterialSlots,
} from '../scene-kit/assemblies/material.js';
import { COMPOSITION_AXES } from '../scene-kit/forms/composition.js';
import { treeIssues, type TreeNode } from '../scene-kit/tree/schema.js';

/**
 * Assemblies experiment: content and material are fixed; the model writes the
 * assembly record from the engine's bricks. There is no catalogue to pick from —
 * the model chooses orientation, connection, distribution, cards and the one
 * live unit itself, and the compiler accepts or rejects the record.
 */

export interface AssemblyBrief {
  readonly id: string;
  readonly topic: string;
  readonly material: MaterialName;
  readonly slots: MaterialSlots;
}

export const ASSEMBLY_BRIEFS: readonly AssemblyBrief[] = [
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
];

export const assemblyChoiceSchema = z.object({
  assemblies: z.array(assemblySpecSchema).length(2),
});

export type AssemblyChoice = z.infer<typeof assemblyChoiceSchema>;

function menu(): string {
  return [
    `- orientation: ${COMPOSITION_AXES.orientation.join(' | ')}`,
    `- connection: ${COMPOSITION_AXES.connection.join(' | ')} (divider и rail только vertical; horizontal и grid без связки)`,
    `- distribution: ${COMPOSITION_AXES.distribution.join(' | ')} (grid всегда start)`,
    '- columns: 2 | 3 (только grid, обязателен)',
    `- defaultForm: ${DEFAULT_UNIT_FORMS.join(' | ')} — форма единицы для всех элементов; stat только для значения с числом`,
    `- focal: {"index": 0..N-1, "form": ${FOCAL_UNIT_FORMS.join(' | ')}} — один фокусный элемент; форма отличается от defaultForm; stat только для значения с числом`,
    '- numbered: true (только sequence)',
  ].join('\n');
}

export function assemblyPrompt(brief: AssemblyBrief): { system: string; user: string } {
  const material = MATERIALS[brief.material];
  const reading =
    material.reading === 'equal'
      ? 'равные факты, порядок не важен'
      : 'порядок — смысл, элементы читаются сверху вниз';

  return {
    system: `Ты собираешь кадр из готовых деталей. Содержание и материал фиксированы:
текст менять нельзя, ты выбираешь только форму.

Тема: ${brief.topic}
Материал: ${brief.material} — ${reading}; допустимо ${countsLabel(material.counts)} элементов.

Данные:
${JSON.stringify(brief.slots, null, 2)}

Доступные оси и формы единиц (код отклонит нелегальную комбинацию):
${menu()}
Ёмкость ориентации: vertical 2–8, horizontal 2–3, grid 2–6.

Собери ДВЕ разные сборки одного содержания: различия в ориентации, связке,
распределении или карточках. Не переписывай текст и не добавляй элементы.
Не пиши null и пустые строки: неиспользуемые поля опускай.

Ответ — только JSON:
{"assemblies":[{"material":"${brief.material}","orientation":"...","connection":"...","distribution":"...","defaultForm":"...","focal":{"index":0,"form":"..."}},{"material":"${brief.material}","orientation":"...","connection":"...","distribution":"...","defaultForm":"...","focal":{"index":0,"form":"..."}}]}`,
    user: `Собери две разные формы для содержания «${brief.topic}».`,
  };
}

export function choiceIssues(choice: AssemblyChoice, brief: AssemblyBrief): string[] {
  const issues: string[] = [];
  const keys: string[] = [];
  const count = brief.slots.items.length;

  for (const [index, assembly] of choice.assemblies.entries()) {
    const label = `assembly ${String(index + 1)}`;

    if (assembly.material !== brief.material) {
      issues.push(
        `${label}: material ${assembly.material} does not match ${brief.material}`,
      );
    }

    issues.push(...planAssembly(assembly, brief.slots).issues.map((issue) => `${label}: ${issue}`));
    keys.push(assemblyKey(assembly, count));
  }

  if (keys[0] === keys[1]) {
    issues.push('the two assemblies are the same: change orientation, layout or cards');
  }

  return issues;
}

export interface AssemblyFrame {
  readonly brief: string;
  readonly index: number;
  readonly key: string;
  readonly tree: TreeNode;
  readonly texts: string[];
  readonly issues: string[];
}

const textsOf = (node: TreeNode): string[] => {
  if (node.type === 'text') return [node.value];
  if (!('children' in node)) return [];

  return node.children.flatMap((child) => textsOf(child));
};

export function buildAssemblyFrames(
  choice: AssemblyChoice,
  brief: AssemblyBrief,
): AssemblyFrame[] {
  return choice.assemblies.map((assembly, index) => {
    const built = compileAssembly(assembly, brief.slots);

    return {
      brief: brief.id,
      index,
      key: built.key,
      tree: built.tree,
      texts: textsOf(built.tree).sort(),
      issues: treeIssues(built.tree),
    };
  });
}

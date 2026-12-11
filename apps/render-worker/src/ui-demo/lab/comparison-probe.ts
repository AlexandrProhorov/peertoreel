import { badge, card, grid, row, stack, text, title } from '../scene-kit/frames/blocks.js';
import {
  treeIssues,
  treeNodeSchema,
  type TreeNode,
} from '../scene-kit/tree/schema.js';

/**
 * Capability probe for `comparison`, built with today's blocks only.
 *
 * It is not a relation and not an API: the point is to see which readings are
 * expressible now, which are partial and where the engine has a real gap.
 */

export type ProbeVerdict = 'yes' | 'partial' | 'no';

export interface ProbeCase {
  readonly id: string;
  readonly family: string;
  readonly verdict: ProbeVerdict;
  readonly note: string;
  readonly tree: TreeNode;
}

const tableCell = (value: string, header = false): TreeNode =>
  card([text(value, header ? 'caption' : 'card', header ? { color: 'muted' } : {})], {
    width: 'fill',
    padding: 12,
    radius: 12,
    fill: header ? 'none' : 'surface',
  });

function root(children: readonly TreeNode[]): TreeNode {
  return stack([title('Сравнение', 'left'), ...children], { grow: 1, padding: 24, gap: 16 });
}

function duel(): TreeNode {
  return root([
    row(
      [
        card([text('Базовый', 'body'), text('490 ₽', 'headline')], {
          width: 'fill',
          fill: 'surface',
          padding: 16,
          radius: 16,
        }),
        card([text('Pro', 'body'), text('990 ₽', 'headline')], {
          width: 'fill',
          fill: 'accent',
          padding: 16,
          radius: 16,
        }),
      ],
      { gap: 16, align: 'stretch' },
    ),
  ]);
}

/** 2 objects × 4 criteria as a real table: header + one row per criterion. */
function table(): TreeNode {
  const rows: Array<[string, string, string]> = [
    ['Цена', '490 ₽', '990 ₽'],
    ['Функции', '10', '50'],
    ['Поддержка', 'e-mail', '24/7'],
    ['Хранение', '5 ГБ', '100 ГБ'],
  ];

  return root([
    grid(
      [
        tableCell('Критерий', true),
        tableCell('Базовый', true),
        tableCell('Pro', true),
        ...rows.flatMap(([criterion, base, pro]) => [
          tableCell(criterion, true),
          tableCell(base),
          tableCell(pro),
        ]),
      ],
      { columns: 3, gap: 8, align: 'start' },
    ),
  ]);
}

/** 4 prices, sorted, with rank badges. Order is visible; magnitude is not. */
function ranking(): TreeNode {
  const prices: Array<[string, string, string]> = [
    ['1', 'Старт', '0 ₽'],
    ['2', 'Базовый', '490 ₽'],
    ['3', 'Pro', '990 ₽'],
    ['4', 'Team', '1 990 ₽'],
  ];

  return root(
    prices.map(([rank, name, price]) =>
      row(
        [
          badge(rank, 'accent'),
          text(name, 'body'),
          text(price, 'card', { align: 'end' }),
        ],
        { gap: 12, align: 'center', padding: 8 },
      ),
    ),
  );
}

/** Baseline + signed deltas as text: the geometry of the change is missing. */
function delta(): TreeNode {
  const rows: Array<[string, string, string, 'accent' | 'surface']> = [
    ['Сейчас', '990 ₽', '+500 ₽', 'accent'],
    ['Будет', '1 490 ₽', '−200 ₽', 'surface'],
  ];

  return root(
    rows.map(([label, value, change, tone]) =>
      row(
        [text(label, 'body'), text(value, 'card'), badge(change, tone)],
        { gap: 12, align: 'center', padding: 8 },
      ),
    ),
  );
}

/** Three objects × two criteria as a table. A real trade-off map needs axes. */
function tradeoff(): TreeNode {
  const rows: Array<[string, string, string]> = [
    ['Старт', '0 ₽', '3'],
    ['Базовый', '490 ₽', '10'],
    ['Pro', '990 ₽', '50'],
  ];

  return root([
    grid(
      [
        tableCell('Критерий', true),
        tableCell('Цена', true),
        tableCell('Функции', true),
        ...rows.flatMap(([name, price, features]) => [
          tableCell(name, true),
          tableCell(price),
          tableCell(features),
        ]),
      ],
      { columns: 3, gap: 8, align: 'start' },
    ),
  ]);
}

export function buildComparisonProbe(): ProbeCase[] {
  const cases: ProbeCase[] = [
    {
      id: 'duel',
      family: 'дуэль',
      verdict: 'yes',
      note: 'Две карточки с одним значением — это уже умеет текущий comparison.',
      tree: duel(),
    },
    {
      id: 'table',
      family: 'таблица 2×4',
      verdict: 'yes',
      note: 'grid даёт таблицу, но контракт comparison не знает критериев и единиц.',
      tree: table(),
    },
    {
      id: 'ranking',
      family: 'рейтинг 4×1',
      verdict: 'partial',
      note: 'Порядок виден по рангам; длина/шкала для величины отсутствует.',
      tree: ranking(),
    },
    {
      id: 'delta',
      family: 'эталон и дельта',
      verdict: 'partial',
      note: 'Дельта живёт как текст/бейдж; стрелки, базы и геометрии изменения нет.',
      tree: delta(),
    },
    {
      id: 'tradeoff',
      family: 'компромисс 3×2',
      verdict: 'no',
      note: 'Таблицу собрать можно, карту компромисса с осями — нет: координат в дереве нет.',
      tree: tradeoff(),
    },
  ];

  for (const entry of cases) {
    const issues = treeIssues(entry.tree);
    if (issues.length > 0) throw new Error(`${entry.id}: ${issues.join('; ')}`);
    if (!treeNodeSchema.safeParse(entry.tree).success) {
      throw new Error(`${entry.id}: tree does not match the schema`);
    }
  }

  return cases;
}

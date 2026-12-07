import { mkdir, writeFile } from 'node:fs/promises';
import { SCENE_FPS } from '../../video-target.js';
import { emojiIcon, frameTitle, portal, stack, text } from '../scene-kit/frames/blocks.js';
import { composeComparison, type ComparisonSlots } from '../scene-kit/relations/comparison.js';
import { composeBubbles, type DialogueSlots } from '../scene-kit/relations/dialogue.js';
import { compileForm, compileFormBody } from '../scene-kit/forms/compile.js';
import { composeFrameRoot } from '../scene-kit/forms/frame-root.js';
import { formSpecSchema } from '../scene-kit/forms/spec.js';
import { FEED_FORM, GRID_FORM, RECEIPT_FORM } from '../scene-kit/forms/fixtures.js';
import { treeIssues, type TreeNode } from '../scene-kit/tree/schema.js';
import type { UiThemeId } from '../scene-kit/themes.js';

/**
 * Reference frames, assembled by hand: everything the engine has, at its best.
 * Forms, comparison, dialogue, portal, rows, themes and display type.
 */

const OUT = 'out/lab-reference';
const DURATION_SEC = 3;
const SCENE_FRAMES = DURATION_SEC * SCENE_FPS;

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

const COMPARISON_PAIR: ComparisonSlots = {
  ...COMPARISON,
  objects: COMPARISON.objects.filter((object) => object.id !== 'base'),
  cells: COMPARISON.cells.filter((cell) => cell.objectId !== 'base'),
  reference: [{ criterionId: 'price', objectId: 'start' }],
};

const DIALOGUE: DialogueSlots = {
  title: 'Поддержка',
  messages: [
    { from: 'client', text: 'Почему списали 990 ₽?' },
    { from: 'support', text: 'Это второй месяц подписки.' },
    { from: 'client', text: 'Я думал, будет 490.' },
    { from: 'support', text: 'Вернём разницу сегодня.', emphasis: true },
  ],
};

const RECEIPT_TWO = formSpecSchema.parse({
  composition: {
    entry: 'row',
    orientation: 'vertical',
    connection: 'divider',
    distribution: 'start',
  },
  slots: {
    items: [
      { id: 'plan', label: 'Подписка', value: '490 ₽' },
      { id: 'total', label: 'Итого', value: '1 568 ₽' },
    ],
  },
});

const feed = compileForm(FEED_FORM).tree;
const grid = compileForm(GRID_FORM).tree;
const comparisonTable = composeComparison(COMPARISON, {
  view: 'table',
  orientation: 'criteria-rows',
}).tree;
const comparisonBars = composeComparison(COMPARISON_PAIR, {
  view: 'table',
  orientation: 'criteria-rows',
  valueEncoding: 'bar',
}).tree;
const dialogue = composeBubbles(DIALOGUE);
const receiptPortal = portal([compileFormBody(RECEIPT_TWO).tree], { label: 'portal' });
const receiptFourBody = compileFormBody(RECEIPT_FORM).tree;
const comparisonPlot = composeComparison(COMPARISON_PAIR, { view: 'tradeoff' }).tree;

const frame = (
  space: 'fill' | 'object',
  children: Array<{ node: TreeNode; role: 'focus' | 'support' | 'anchor' }>,
  padding = 24,
  gap = 16,
): TreeNode => composeFrameRoot({ space, children, padding, gap }).tree;

interface ReferenceCase {
  readonly id: string;
  readonly themeId: UiThemeId;
  readonly tree: TreeNode;
}

const CASES: readonly ReferenceCase[] = [
  { id: 'full-feed', themeId: 'studio-dark', tree: frame('fill', [{ node: feed, role: 'focus' }], 0, 0) },
  { id: 'full-grid', themeId: 'studio-dark', tree: frame('fill', [{ node: grid, role: 'focus' }], 0, 0) },
  {
    id: 'full-comparison',
    themeId: 'studio-dark',
    tree: frame('fill', [{ node: comparisonTable, role: 'focus' }], 0, 0),
  },
  {
    id: 'anchored-middle',
    themeId: 'studio-dark',
    tree: frame('object', [
      { node: frameTitle('Списание за списанием!!!', 'left'), role: 'anchor' },
      { node: portal([receiptFourBody], { label: 'portal', width: 'fill', maxWidth: 75 }), role: 'focus' },
    ]),
  },
  {
    id: 'explained-block',
    themeId: 'studio-dark',
    tree: frame('object', [
      { node: frameTitle('Списание за списанием!!!', 'left'), role: 'anchor' },
      { node: portal([receiptFourBody], { label: 'portal', width: 'fill', maxWidth: 75 }), role: 'focus' },
      {
        node: text('каждый платёж — отдельная строка', 'caption', { color: 'muted' }),
        role: 'anchor',
      },
    ]),
  },
  {
    id: 'story-column',
    themeId: 'studio-dark',
    tree: frame(
      'fill',
      [
        { node: frameTitle('Следи за финансами', 'left'), role: 'support' },
        { node: receiptPortal, role: 'support' },
        { node: comparisonPlot, role: 'focus' },
      ],
      24,
      24,
    ),
  },
  {
    id: 'object-with-caption',
    themeId: 'studio-dark',
    tree: frame('object', [
      { node: portal([comparisonBars], { label: 'portal', width: 'fill', maxWidth: 75 }), role: 'focus' },
      {
        node: text('разница в цене', 'caption', { color: 'muted', align: 'end' }),
        role: 'anchor',
      },
    ]),
  },
  {
    id: 'full-dialogue',
    themeId: 'studio-dark',
    tree: frame('fill', [{ node: dialogue, role: 'focus' }], 0, 0),
  },
  {
    id: 'number-lime',
    themeId: 'studio-lime',
    tree: frame(
      'fill',
      [
        {
          role: 'focus',
          node: stack(
            [
              text('подписка', 'caption', { color: 'muted' }),
              text('1 568 ₽', 'display', { color: 'ink' }),
              text('в месяц, без скрытых платежей', 'body', { color: 'ink' }),
            ],
            { grow: 1, padding: 64, gap: 16, justify: 'end' },
          ),
        },
      ],
      0,
      0,
    ),
  },
  {
    id: 'rocket-dark',
    themeId: 'studio-dark',
    tree: frame(
      'fill',
      [
        {
          role: 'focus',
          node: stack(
            [
              emojiIcon('🚀', 320),
              text('моушн-графики', 'display', { color: 'ink', align: 'center' }),
              text('реверс-инжиниринг в три шага', 'body', { color: 'muted', align: 'center' }),
            ],
            { grow: 1, padding: 64, gap: 24, justify: 'center', align: 'center' },
          ),
        },
      ],
      0,
      0,
    ),
  },
  {
    id: 'quote-light',
    themeId: 'studio-light',
    tree: frame(
      'fill',
      [
        {
          role: 'focus',
          node: stack(
            [
              text('«Сделали за минуту»', 'display', { color: 'ink', align: 'center' }),
              text('клиент, вторник', 'caption', { color: 'muted', align: 'center' }),
            ],
            { grow: 1, padding: 64, gap: 24, justify: 'center', align: 'center' },
          ),
        },
      ],
      0,
      0,
    ),
  },
];

async function main(): Promise<void> {
  await mkdir(OUT, { recursive: true });

  const scenes = CASES.map((entry) => ({
    id: entry.id,
    device: 'tree' as const,
    anchor: 'auto' as const,
    scale: 'full' as const,
    align: 'start' as const,
    durationSec: DURATION_SEC,
    revealSec: 0.4,
    narration: entry.id,
    themeId: entry.themeId,
    tree: entry.tree,
  }));

  const stills = CASES.map(
    (_, index) => index * SCENE_FRAMES + Math.round(SCENE_FRAMES * 0.75),
  );
  const broken = CASES.flatMap((entry) =>
    treeIssues(entry.tree).map((issue) => `${entry.id}: ${issue}`),
  );

  await writeFile(
    `${OUT}/episode.json`,
    `${JSON.stringify(
      { schemaVersion: 1, themeId: 'studio-dark', captions: false, speech: [], scenes },
      null,
      2,
    )}\n`,
    'utf8',
  );

  await writeFile(
    `${OUT}/summary.json`,
    `${JSON.stringify(
      {
        cases: CASES.map((entry) => ({
          id: entry.id,
          theme: entry.themeId,
          issues: treeIssues(entry.tree),
        })),
        stills,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(`reference: ${String(CASES.length)} cases, ${String(broken.length)} broken`);
  console.log(`lint: pnpm --filter @peertoreel/render-worker ui:lint -- --input ${OUT}/episode.json`);
  console.log(
    `stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${OUT}/episode.json --out ${OUT}/render --stills ${stills.join(',')} --stills-only`,
  );

  if (broken.length > 0) throw new Error(broken.join(' | '));
}

void main();

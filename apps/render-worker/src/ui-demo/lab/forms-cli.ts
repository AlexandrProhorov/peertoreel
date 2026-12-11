import { mkdir, writeFile } from 'node:fs/promises';
import { SCENE_FPS } from '../../video-target.js';
import { portal, stack, text } from '../scene-kit/frames/blocks.js';
import { zoneGrid } from '../scene-kit/tree/zones.js';
import type { FrameAnchor } from '../scene-kit/tree/anchor.js';
import type { FrameAlign, FrameScale } from '../scene-kit/tree/placement.js';
import { treeIssues, type TreeNode } from '../scene-kit/tree/schema.js';
import { compileForm } from '../scene-kit/forms/compile.js';
import { FEED_FORM, GRID_FORM, RECEIPT_FORM } from '../scene-kit/forms/fixtures.js';
import { formSpecSchema } from '../scene-kit/forms/spec.js';

const OUT = 'out/lab-forms';
const DURATION_SEC = 3;
const SCENE_FRAMES = DURATION_SEC * SCENE_FPS;

const SHORT_FEED = formSpecSchema.parse({
  composition: {
    entry: 'card',
    orientation: 'vertical',
    connection: 'divider',
    distribution: 'start',
  },
  slots: {
    title: 'Сервис',
    items: [
      { id: 'speed', label: 'Скорость' },
      { id: 'backup', label: 'Бэкап' },
      { id: 'access', label: 'Доступ' },
    ],
  },
});

const SHORT_SPLIT = formSpecSchema.parse({
  composition: {
    entry: 'card',
    orientation: 'horizontal',
    connection: 'none',
    distribution: 'between',
  },
  slots: {
    items: [
      { id: 'before', label: 'Вручную', body: 'час' },
      { id: 'after', label: 'Автоматически', body: 'минута' },
    ],
  },
});

interface Placement {
  readonly anchor: FrameAnchor;
  readonly scale: FrameScale;
  readonly align: FrameAlign;
}

interface Case extends Placement {
  readonly id: string;
  readonly label: string;
  readonly key: string;
  readonly tree: TreeNode;
}

const FORM_CASES: ReadonlyArray<Placement & { readonly id: string; readonly label: string }> = [
  { id: 'feed-top', label: 'лента сверху', anchor: 'top', scale: 'full', align: 'start' },
  { id: 'feed-middle', label: 'лента по центру', anchor: 'middle', scale: 'full', align: 'start' },
  { id: 'feed-bottom', label: 'лента снизу', anchor: 'bottom', scale: 'full', align: 'start' },
  { id: 'feed-half-center', label: 'лента, половина по центру', anchor: 'middle', scale: 'half', align: 'center' },
  { id: 'feed-third-bottom', label: 'объект в нижней трети', anchor: 'bottom', scale: 'third', align: 'center' },
  { id: 'receipt-half', label: 'чек, половина по центру', anchor: 'middle', scale: 'half', align: 'center' },
  { id: 'grid-half', label: 'сетка, половина по центру', anchor: 'middle', scale: 'half', align: 'center' },
];

function formSpecOf(id: string): typeof FEED_FORM {
  switch (id) {
    case 'split-half':
      return SHORT_SPLIT;
    case 'receipt-half':
      return RECEIPT_FORM;
    case 'grid-half':
      return GRID_FORM;
    case 'feed-third-bottom':
      return SHORT_FEED;
    default:
      return FEED_FORM;
  }
}

function formCases(): Case[] {
  return FORM_CASES.map((entry) => {
    const built = compileForm(formSpecOf(entry.id));

    return { ...entry, key: built.key, tree: built.tree };
  });
}

function portalCases(): Case[] {
  const receipt = compileForm(RECEIPT_FORM).tree;
  const shortSplit = compileForm(SHORT_SPLIT).tree;
  const placement: Placement = { anchor: 'middle', scale: 'half', align: 'center' };

  return [
    {
      id: 'portal-receipt',
      label: 'портал: чек',
      ...placement,
      key: 'portal/receipt/reflow',
      tree: portal([receipt], { label: 'portal' }),
    },
    {
      id: 'portal-caption',
      label: 'портал: сплит и подпись',
      ...placement,
      key: 'portal/split/caption',
      tree: stack(
        [
          portal([shortSplit], { label: 'portal' }),
          text('Два подхода к отчёту', 'caption', { color: 'muted' }),
        ],
        { grow: 1, justify: 'between', gap: 16 },
      ),
    },
    {
      id: 'zone-portal-caption',
      label: 'зона: портал по центру, подпись снизу',
      anchor: 'auto',
      scale: 'full',
      align: 'start',
      key: 'zone/portal+caption',
      tree: zoneGrid({
        'middle-center': stack(
          [
            portal([text('1 568 ₽', 'headline', { align: 'center' })], {
              label: 'portal',
            }),
          ],
          { justify: 'center', align: 'center' },
        ),
        'bottom-center': stack(
          [text('Списание за месяц', 'caption', { color: 'muted', align: 'center' })],
          { justify: 'end' },
        ),
      }, { padding: 24 }),
    },
    {
      id: 'zone-portal-corner',
      label: 'зона: портал слева сверху, подпись справа снизу',
      anchor: 'auto',
      scale: 'full',
      align: 'start',
      key: 'zone/portal+corner',
      tree: zoneGrid({
        'top-start': stack(
          [
            portal(
              [
                text('Проверка', 'body'),
                text('за минуту', 'caption', { color: 'muted' }),
              ],
              { label: 'portal' },
            ),
          ],
          { justify: 'start' },
        ),
        'bottom-end': stack(
          [text('Два подхода к отчёту', 'caption', { color: 'muted', align: 'end' })],
          { justify: 'end' },
        ),
      }, { padding: 24 }),
    },
  ];
}

async function main(): Promise<void> {
  const cases = [...formCases(), ...portalCases()];
  await mkdir(OUT, { recursive: true });

  const scenes = cases.map((entry) => ({
    id: entry.id,
    device: 'tree' as const,
    anchor: entry.anchor,
    scale: entry.scale,
    align: entry.align,
    durationSec: DURATION_SEC,
    revealSec: 0.4,
    narration: entry.label,
    themeId: 'studio-dark',
    tree: entry.tree,
  }));

  const stills = cases.map(
    (_, index) => index * SCENE_FRAMES + Math.round(SCENE_FRAMES * 0.75),
  );
  const broken = cases.flatMap((entry) =>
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
        cases: cases.map((entry) => ({
          id: entry.id,
          key: entry.key,
          anchor: entry.anchor,
          scale: entry.scale,
          align: entry.align,
          issues: treeIssues(entry.tree),
        })),
        stills,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(`forms lab: ${String(cases.length)} cases, ${String(broken.length)} broken`);
  console.log(`lint: pnpm --filter @peertoreel/render-worker ui:lint -- --input ${OUT}/episode.json`);
  console.log(
    `stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${OUT}/episode.json --out ${OUT}/render --stills ${stills.join(',')} --stills-only`,
  );

  if (broken.length > 0) throw new Error(broken.join(' | '));
}

void main();

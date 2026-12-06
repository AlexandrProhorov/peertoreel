import { mkdir, writeFile } from 'node:fs/promises';
import { SCENE_FPS } from '../../video-target.js';
import type { FrameAnchor } from '../scene-kit/tree/anchor.js';
import type { FrameAlign, FrameScale } from '../scene-kit/tree/placement.js';
import { treeIssues } from '../scene-kit/tree/schema.js';
import { compileForm } from '../scene-kit/forms/compile.js';
import {
  FEED_FORM,
  GRID_FORM,
  RECEIPT_FORM,
} from '../scene-kit/forms/fixtures.js';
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

interface PlacementCase {
  readonly id: string;
  readonly label: string;
  readonly anchor: FrameAnchor;
  readonly scale: FrameScale;
  readonly align: FrameAlign;
  readonly spec: typeof FEED_FORM;
}

const CASES: readonly PlacementCase[] = [
  { id: 'feed-top', label: 'лента сверху', anchor: 'top', scale: 'full', align: 'start', spec: FEED_FORM },
  { id: 'feed-middle', label: 'лента по центру', anchor: 'middle', scale: 'full', align: 'start', spec: FEED_FORM },
  { id: 'feed-bottom', label: 'лента снизу', anchor: 'bottom', scale: 'full', align: 'start', spec: FEED_FORM },
  { id: 'feed-half-center', label: 'лента, половина по центру', anchor: 'middle', scale: 'half', align: 'center', spec: FEED_FORM },
  { id: 'feed-half-start', label: 'лента, половина слева', anchor: 'middle', scale: 'half', align: 'start', spec: FEED_FORM },
  { id: 'feed-half-end', label: 'лента, половина справа', anchor: 'middle', scale: 'half', align: 'end', spec: FEED_FORM },
  { id: 'feed-third-bottom', label: 'объект в нижней трети', anchor: 'bottom', scale: 'third', align: 'center', spec: SHORT_FEED },
  { id: 'split-half', label: 'сплит, половина по центру', anchor: 'middle', scale: 'half', align: 'center', spec: SHORT_SPLIT },
  { id: 'receipt-half', label: 'чек, половина по центру', anchor: 'middle', scale: 'half', align: 'center', spec: RECEIPT_FORM },
  { id: 'grid-half', label: 'сетка, половина по центру', anchor: 'middle', scale: 'half', align: 'center', spec: GRID_FORM },
];

async function main(): Promise<void> {
  const cases = CASES.map((entry) => ({
    ...entry,
    built: compileForm(entry.spec),
  }));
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
    tree: entry.built.tree,
  }));

  const stills = cases.map(
    (_, index) => index * SCENE_FRAMES + Math.round(SCENE_FRAMES * 0.75),
  );
  const broken = cases.flatMap((entry) =>
    treeIssues(entry.built.tree).map((issue) => `${entry.id}: ${issue}`),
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
          key: entry.built.key,
          anchor: entry.anchor,
          scale: entry.scale,
          align: entry.align,
          issues: treeIssues(entry.built.tree),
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

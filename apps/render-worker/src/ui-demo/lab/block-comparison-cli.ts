import { mkdir, writeFile } from 'node:fs/promises';
import { SCENE_FPS } from '../../video-target.js';
import { StorySpecError, compileFrame } from '../scene-kit/stories/compile.js';
import type { FrameRequest } from '../scene-kit/stories/schema.js';
import { treeIssues } from '../scene-kit/tree/schema.js';

/**
 * S2: a comparison block inside a frame body. The relation owns the meaning
 * (objects × criteria, units, deltas); the block only exposes it.
 */

const OUT = 'out/lab-comparison-block';
const DURATION_SEC = 3;
const SCENE_FRAMES = DURATION_SEC * SCENE_FPS;

const OBJECTS = [
  { id: 'start', label: 'Старт' },
  { id: 'pro', label: 'Pro' },
  { id: 'team', label: 'Команда' },
];

const CRITERIA = [
  { id: 'price', label: 'Цена', kind: 'quantitative', unit: '₽', direction: 'lower' },
  { id: 'projects', label: 'Проекты', kind: 'quantitative', unit: 'шт', direction: 'higher' },
  {
    id: 'support',
    label: 'Канал',
    kind: 'categorical',
    categories: ['чат', 'чат+тел', '24/7'],
  },
];

const CELLS = [
  { objectId: 'start', criterionId: 'price', value: 0 },
  { objectId: 'pro', criterionId: 'price', value: 490 },
  { objectId: 'team', criterionId: 'price', value: 990 },
  { objectId: 'start', criterionId: 'projects', value: 1 },
  { objectId: 'pro', criterionId: 'projects', value: 50 },
  { objectId: 'team', criterionId: 'projects', value: 200 },
  { objectId: 'start', criterionId: 'support', value: 'чат' },
  { objectId: 'pro', criterionId: 'support', value: 'чат+тел' },
  { objectId: 'team', criterionId: 'support', value: '24/7' },
];

const TABLE_SLOTS = {
  title: 'Сравнение',
  objects: OBJECTS,
  criteria: CRITERIA,
  cells: CELLS,
};

const DUEL_SLOTS = {
  title: 'Цена',
  objects: OBJECTS.slice(0, 2),
  criteria: [CRITERIA[0]],
  cells: [
    { objectId: 'start', criterionId: 'price', value: 0 },
    { objectId: 'pro', criterionId: 'price', value: 490 },
  ],
};

const frame = (slots: unknown, view: string, valueEncoding: string): FrameRequest => ({
  frameTitle: 'Тарифы рядом',
  footer: 'данные тарифа',
  forms: [
    {
      blocks: [{ block: 'comparison', params: { view, valueEncoding, preset: 'plate' } }],
      slots: { comparison: slots },
    },
  ],
});

const FRAMES: ReadonlyArray<{ id: string; label: string; request: FrameRequest }> = [
  { id: 'comparison-table', label: 'таблица 3×3', request: frame(TABLE_SLOTS, 'table', 'text') },
  { id: 'comparison-duel', label: 'дуэль с барами', request: frame(DUEL_SLOTS, 'duel', 'bar') },
];

async function main(): Promise<void> {
  await mkdir(OUT, { recursive: true });

  const built = FRAMES.map((item) => {
    try {
      return { frame: item, built: compileFrame(item.request) };
    } catch (error: unknown) {
      if (error instanceof StorySpecError) {
        throw new Error(
          `${item.id}: ${error.issues.map((issue) => `${issue.code}: ${issue.message}`).join('; ')}`,
        );
      }
      throw error;
    }
  });

  const scenes = built.map(({ frame: item, built: result }) => ({
    id: item.id,
    device: 'tree' as const,
    anchor: result.placement.anchor,
    scale: result.placement.width,
    zoom: result.placement.zoom ?? 1,
    align: result.placement.align,
    durationSec: DURATION_SEC,
    revealSec: 0.4,
    narration: result.key,
    themeId: 'studio-dark',
    tree: result.tree,
  }));

  const stills = built.map(
    (_, index) => index * SCENE_FRAMES + Math.round(SCENE_FRAMES * 0.75),
  );
  const broken = built.flatMap(({ frame: item, built: result }) =>
    treeIssues(result.tree).map((issue) => `${item.id}: ${issue}`),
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

  console.log(`comparison block: ${String(built.length)} frames, ${String(broken.length)} broken`);
  for (const { frame: item, built: result } of built) {
    console.log(`  ${item.id}: ${result.key}`);
  }
  console.log(`lint: pnpm --filter @peertoreel/render-worker ui:lint -- --input ${OUT}/episode.json`);
  console.log(
    `stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${OUT}/episode.json --out ${OUT}/render --stills ${stills.join(',')} --stills-only`,
  );

  if (broken.length > 0) throw new Error(broken.join(' | '));
}

void main();

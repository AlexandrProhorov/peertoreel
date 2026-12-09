import { mkdir, writeFile } from 'node:fs/promises';
import { SCENE_FPS } from '../../video-target.js';
import { treeIssues } from '../scene-kit/tree/schema.js';
import { StorySpecError, compileStory } from '../scene-kit/stories/compile.js';
import type { StoryRequest } from '../scene-kit/stories/schema.js';

const OUT = 'out/lab-stories';
const DURATION_SEC = 3;
const SCENE_FRAMES = DURATION_SEC * SCENE_FPS;

const REQUESTS: readonly StoryRequest[] = [
  {
    story: 'hero',
    variant: 'number',
    slots: {
      eyebrow: 'Что входит',
      value: '1 Гбит/с',
      note: 'скорость в тарифе',
      details: ['Бэкап — 24 часа', 'Доступ — из любой страны', 'Поддержка — круглосуточно'],
    },
  },
  {
    story: 'settings',
    variant: 'list',
    slots: {
      frameTitle: 'Что входит',
      title: 'Настройки',
      rows: [
        { emoji: '🔔', label: 'Уведомления', value: 'вкл', toggle: true },
        { emoji: '⚡', label: 'Скорость', value: '1 Гбит/с' },
        { emoji: '💾', label: 'Бэкап', value: '24 часа' },
        { emoji: '🎧', label: 'Поддержка', value: '24/7' },
        { emoji: '🚪', label: 'Выйти', value: '›' },
      ],
      footer: 'изменения сохраняются автоматически',
    },
  },
  {
    story: 'table',
    variant: 'sections',
    slots: {
      frameTitle: 'Что входит',
      title: 'Сравнение',
      headers: ['Функция', 'Старт', 'Pro'],
      sections: [
        {
          title: 'Возможности',
          rows: [
            ['Места', '1', '3'],
            ['Проекты', '1', '50'],
          ],
        },
        {
          title: 'Бэкап',
          rows: [
            ['Частота', '—', '24 часа'],
            ['История', '7 дней', '30 дней'],
          ],
        },
        {
          title: 'Поддержка',
          rows: [
            ['Канал', 'чат', 'чат и телефон'],
            ['Время', '24/7', '24/7'],
          ],
        },
      ],
      footer: 'данные тарифа',
    },
  },
  {
    story: 'gallery',
    variant: 'grid',
    slots: {
      frameTitle: 'Что входит',
      title: 'Галерея',
      tiles: [
        { emoji: '⚡', label: 'Скорость' },
        { emoji: '💾', label: 'Бэкап' },
        { emoji: '🎧', label: 'Поддержка' },
        { emoji: '🌍', label: 'Доступ' },
        { emoji: '📱', label: 'Устройства' },
        { emoji: '🔒', label: 'Защита' },
      ],
      footer: 'всё в одном тарифе',
    },
  },
];

async function main(): Promise<void> {
  await mkdir(OUT, { recursive: true });

  const built = REQUESTS.map((request) => {
    try {
      return compileStory(request);
    } catch (error: unknown) {
      if (error instanceof StorySpecError) {
        throw new Error(
          `${request.story}/${request.variant}: ${error.issues.map((issue) => `${issue.code}: ${issue.message}`).join('; ')}`,
        );
      }
      throw error;
    }
  });

  const scenes = built.map((story) => ({
    id: `${story.story}-${story.variant}`,
    device: 'tree' as const,
    anchor: story.placement.anchor,
    scale: story.placement.width,
    zoom: story.placement.zoom ?? 1,
    align: story.placement.align,
    durationSec: DURATION_SEC,
    revealSec: 0.4,
    narration: story.key,
    themeId: 'studio-dark',
    tree: story.tree,
  }));

  const stills = built.map(
    (_, index) => index * SCENE_FRAMES + Math.round(SCENE_FRAMES * 0.75),
  );
  const broken = built.flatMap((story) =>
    treeIssues(story.tree).map((issue) => `${story.key}: ${issue}`),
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
        stories: built.map((story) => ({
          story: story.story,
          variant: story.variant,
          key: story.key,
          unitScale: story.unitScale,
          fit: story.fit,
          count: story.count,
          placement: story.placement,
          issues: treeIssues(story.tree),
        })),
        stills,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(`stories: ${String(built.length)} frames, ${String(broken.length)} broken`);
  console.log(`lint: pnpm --filter @peertoreel/render-worker ui:lint -- --input ${OUT}/episode.json`);
  console.log(
    `stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${OUT}/episode.json --out ${OUT}/render --stills ${stills.join(',')} --stills-only`,
  );

  if (broken.length > 0) throw new Error(broken.join(' | '));
}

void main();

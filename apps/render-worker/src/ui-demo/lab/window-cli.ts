import { mkdir, writeFile } from 'node:fs/promises';
import { SCENE_FPS } from '../../video-target.js';
import { bar, emojiIcon, portal, stack, text } from '../scene-kit/frames/blocks.js';
import { buildFrame, caption } from '../scene-kit/stories/frame.js';
import { compileStory } from '../scene-kit/stories/compile.js';
import { treeIssues, type TreeNode } from '../scene-kit/tree/schema.js';

/**
 * Window demo: the portal is dressed as a working window — a title bar with
 * three controls and a body that hosts any content (photo, video, article,
 * form). No new tree nodes: the chrome is part of the portal renderer.
 */

const OUT = 'out/lab-window';
const DURATION_SEC = 3;
const SCENE_FRAMES = DURATION_SEC * SCENE_FPS;

interface WindowFrame {
  readonly id: string;
  readonly label: string;
  readonly frameTitle: string;
  readonly footer: string;
  readonly window: TreeNode;
}

const settingsForm = compileStory({
  story: 'settings',
  variant: 'list',
  slots: {
    title: 'Настройки',
    rows: [
      { emoji: '🔔', label: 'Уведомления', value: 'вкл', toggle: true },
      { emoji: '⚡', label: 'Скорость', value: '1 Гбит/с' },
      { emoji: '💾', label: 'Бэкап', value: '30 дней' },
      { emoji: '🎧', label: 'Поддержка', value: '24/7' },
      { emoji: '🚪', label: 'Выйти', value: '›' },
    ],
  },
}).form;

const FRAMES: readonly WindowFrame[] = [
  {
    id: 'window-photo',
    label: 'фото',
    frameTitle: 'Фото в кадре',
    footer: 'источник: приложение Pro',
    window: portal(
      [
        stack([emojiIcon('🌄', 340)], { grow: 1, justify: 'center', align: 'center' }),
        caption('Скриншот из приложения Pro'),
      ],
      {
        label: 'Фото · pro.jpg',
        width: 'fill',
        grow: 1,
      },
    ),
  },
  {
    id: 'window-video',
    label: 'видео',
    frameTitle: 'Видео в кадре',
    footer: 'обзор за 42 секунды',
    window: portal(
      [
        stack([emojiIcon('▶️', 190), text('Обзор тарифа Pro', 'body', { align: 'center' })], {
          gap: 16,
          align: 'center',
          grow: 1,
          justify: 'center',
        }),
        stack([bar({ ratio: 0.35, thickness: 10 }), caption('0:42 из 2:00')], { gap: 8 }),
      ],
      { label: 'Видео · pro.mp4', width: 'fill', grow: 1 },
    ),
  },
  {
    id: 'window-article',
    label: 'статья',
    frameTitle: 'Статья в кадре',
    footer: 'журнал Pro',
    window: portal(
      [
        text('Что нового в Pro', 'headline', { maxLines: 2 }),
        stack(
          [
            text('Скорость выросла в десять раз: вместо 100 Мбит/с — гигабит.', 'body', {
              color: 'muted',
              maxLines: 2,
            }),
            text('Бэкап теперь ежедневный, история хранится 30 дней.', 'body', {
              color: 'muted',
              maxLines: 2,
            }),
            text('Поддержка отвечает круглосуточно, в чате и по телефону.', 'body', {
              color: 'muted',
              maxLines: 2,
            }),
          ],
          { gap: 8 },
        ),
      ],
      { label: 'Статья · novoe-v-pro', width: 'fill', grow: 1 },
    ),
  },
  {
    id: 'window-form',
    label: 'форма',
    frameTitle: 'Форма в кадре',
    footer: 'любой контент — внутри окна',
    window: portal([settingsForm], { label: 'Настройки Pro', width: 'fill', grow: 1 }),
  },
];

async function main(): Promise<void> {
  await mkdir(OUT, { recursive: true });

  const scenes = FRAMES.map((frame) => ({
    id: frame.id,
    device: 'tree' as const,
    anchor: 'auto' as const,
    scale: 'full' as const,
    zoom: 1,
    align: 'center' as const,
    durationSec: DURATION_SEC,
    revealSec: 0.4,
    narration: frame.label,
    themeId: 'studio-dark',
    tree: buildFrame(frame.frameTitle, frame.window, frame.footer),
  }));

  const stills = FRAMES.map(
    (_, index) => index * SCENE_FRAMES + Math.round(SCENE_FRAMES * 0.75),
  );
  const broken = scenes.flatMap((scene) =>
    treeIssues(scene.tree).map((issue) => `${scene.id}: ${issue}`),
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

  console.log(`window: ${String(FRAMES.length)} frames, ${String(broken.length)} broken`);
  console.log(`lint: pnpm --filter @peertoreel/render-worker ui:lint -- --input ${OUT}/episode.json`);
  console.log(
    `stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${OUT}/episode.json --out ${OUT}/render --stills ${stills.join(',')} --stills-only`,
  );

  if (broken.length > 0) throw new Error(broken.join(' | '));
}

void main();

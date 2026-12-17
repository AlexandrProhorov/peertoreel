import { mkdir, writeFile } from 'node:fs/promises';
import { SCENE_FPS } from '../../video-target.js';
import { treeIssues } from '../scene-kit/tree/schema.js';
import { StorySpecError, compileFrame, planFrame } from '../scene-kit/stories/compile.js';
import type { FrameRequest } from '../scene-kit/stories/schema.js';

const OUT = 'out/lab-mzb';
const DURATION_SEC = 3;
const SCENE_FRAMES = DURATION_SEC * SCENE_FPS;

const row = (emoji: string, label: string, value: string): { emoji: string; label: string; value: string } => ({
  emoji,
  label,
  value,
});

const settings = (title: string, rows: ReturnType<typeof row>[]): FrameRequest['forms'][number] => ({
  story: 'settings',
  variant: 'list',
  slots: { title, rows },
});

const TABLE_HEADERS = ['Функция', 'Старт', 'Pro'] as const;

const table = (
  title: string,
  section: string,
  rows: Array<[string, string, string]>,
): FrameRequest['forms'][number] => ({
  story: 'table',
  variant: 'sections',
  slots: { title, headers: [...TABLE_HEADERS], sections: [{ title: section, rows }] },
});

const gallery = (title: string, tiles: Array<{ emoji: string; label: string }>): FrameRequest['forms'][number] => ({
  story: 'gallery',
  variant: 'grid',
  slots: { title, tiles },
});

interface DemoFrame {
  readonly id: string;
  readonly label: string;
  readonly request: FrameRequest;
}

const FRAMES: readonly DemoFrame[] = [
  {
    id: 'columns-settings',
    label: 'две формы в колонки',
    request: {
      frameTitle: 'Сравните тарифы',
      footer: 'данные тарифа',
      forms: [
        settings('Старт', [
          row('⚡', 'Скорость', '100 Мбит/с'),
          row('💾', 'Бэкап', '7 дней'),
          row('👤', 'Места', '1'),
        ]),
        settings('Pro', [
          row('⚡', 'Скорость', '1 Гбит/с'),
          row('💾', 'Бэкап', '30 дней'),
          row('👤', 'Места', '3'),
        ]),
      ],
    },
  },
  {
    id: 'rows-table',
    label: 'две таблицы в строки',
    request: {
      frameTitle: 'Что входит',
      footer: 'данные тарифа',
      forms: [
        table('Возможности', 'Лимиты', [
          ['Места', '1', '3'],
          ['Проекты', '1', '50'],
        ]),
        table('Бэкап', 'Копии', [
          ['Частота', '—', '24 часа'],
          ['История', '7 дней', '30 дней'],
        ]),
      ],
    },
  },
  {
    id: 'rows-three',
    label: 'три формы в строки',
    request: {
      frameTitle: 'Три опоры',
      footer: 'всё в одном тарифе',
      forms: [
        settings('Скорость', [
          row('⚡', 'Канал', '1 Гбит/с'),
          row('📶', 'Wi-Fi', '6E'),
          row('📱', 'Мобильный', '5G'),
        ]),
        settings('Бэкап', [
          row('💾', 'Частота', '24 часа'),
          row('🗂️', 'История', '30 дней'),
          row('☁️', 'Копии', '3'),
        ]),
        settings('Поддержка', [
          row('🎧', 'Канал', 'чат'),
          row('⏱️', 'Ответ', '5 мин'),
          row('🌍', 'Языки', '3'),
        ]),
      ],
    },
  },
  {
    id: 'grid-four',
    label: 'четыре формы в 2×2',
    request: {
      frameTitle: 'Четыре тарифа',
      footer: 'выберите свой',
      forms: [
        settings('Старт', [
          row('👤', 'Места', '1'),
          row('📁', 'Проекты', '1'),
          row('💾', 'Бэкап', '7 дней'),
        ]),
        settings('Pro', [
          row('👤', 'Места', '3'),
          row('📁', 'Проекты', '50'),
          row('💾', 'Бэкап', '30 дней'),
        ]),
        settings('Команда', [
          row('👤', 'Места', '10'),
          row('📁', 'Проекты', '∞'),
          row('💾', 'Бэкап', '90 дней'),
        ]),
        settings('Бизнес', [
          row('👤', 'Места', '50'),
          row('📁', 'Проекты', '∞'),
          row('💾', 'Бэкап', '1 год'),
        ]),
      ],
    },
  },
  {
    id: 'rows-gallery',
    label: 'две галереи в строки',
    request: {
      frameTitle: 'Две коллекции',
      footer: 'иконки и подписи',
      forms: [
        gallery('Связь', [
          { emoji: '📞', label: 'Звонки' },
          { emoji: '✉️', label: 'Почта' },
          { emoji: '💬', label: 'Чат' },
          { emoji: '📹', label: 'Видео' },
        ]),
        gallery('Файлы', [
          { emoji: '📁', label: 'Папки' },
          { emoji: '🗂️', label: 'Архив' },
          { emoji: '🖼️', label: 'Фото' },
          { emoji: '🎬', label: 'Видео' },
        ]),
      ],
    },
  },
];

/** A frame the engine must refuse, not render. */
const REFUSAL: FrameRequest = {
  frameTitle: 'Три таблицы',
  forms: [
    table('Раз', 'Лимиты', [['Места', '1', '3']]),
    table('Два', 'Бэкап', [['История', '7', '30']]),
    table('Три', 'Поддержка', [['Канал', 'чат', 'чат']]),
  ],
};

async function main(): Promise<void> {
  await mkdir(OUT, { recursive: true });

  const refused = planFrame(REFUSAL).issues;
  if (refused.length === 0) throw new Error('the refusal frame was accepted');

  const built = FRAMES.map((frame) => {
    try {
      return { frame, built: compileFrame(frame.request) };
    } catch (error: unknown) {
      if (error instanceof StorySpecError) {
        throw new Error(
          `${frame.id}: ${error.issues.map((issue) => `${issue.code}: ${issue.message}`).join('; ')}`,
        );
      }
      throw error;
    }
  });

  const scenes = built.map(({ frame, built: result }) => ({
    id: frame.id,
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
  const broken = built.flatMap(({ built: result }) =>
    treeIssues(result.tree).map((issue) => `${result.key}: ${issue}`),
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
        frames: built.map(({ frame, built: result }) => ({
          id: frame.id,
          label: frame.label,
          key: result.key,
          layout: result.layout,
          forms: result.forms.map((form) => ({
            key: form.key,
            unitScale: form.unitScale,
            count: form.count,
          })),
          placement: result.placement,
          issues: treeIssues(result.tree),
        })),
        refused: { frameTitle: REFUSAL.frameTitle, issues: refused },
        stills,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(
    `mzb: ${String(built.length)} frames (${built.map((item) => item.built.layout.kind).join(', ')}), ${String(broken.length)} broken`,
  );
  console.log(`refused: ${refused.join(' | ')}`);
  console.log(`lint: pnpm --filter @peertoreel/render-worker ui:lint -- --input ${OUT}/episode.json`);
  console.log(
    `stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${OUT}/episode.json --out ${OUT}/render --stills ${stills.join(',')} --stills-only`,
  );

  if (broken.length > 0) throw new Error(broken.join(' | '));
}

void main();

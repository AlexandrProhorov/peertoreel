import {
  badge,
  bar,
  card,
  emojiIcon,
  grid,
  line,
  row,
  stack,
  text,
} from '../scene-kit/frames/blocks.js';
import type { TreeNode } from '../scene-kit/tree/schema.js';
import type { FrameScale } from '../scene-kit/tree/placement.js';
import { caption, search, skeleton, type GalleryFrame } from './gallery-batch.js';

/**
 * Batch 2: more structures on the same content, with the 75% scale as the
 * close-up default. Profile, settings, gallery, pricing, table, poll; two
 * controls at the new scale. No model, no new primitives.
 */

type BatchFrame = GalleryFrame;

const profileStat = (value: string, label: string): TreeNode =>
  card(
    [
      text(value, 'headline', { align: 'center', maxLines: 1 }),
      text(label, 'caption', { color: 'muted', align: 'center', maxLines: 1 }),
    ],
    { fill: 'surface', radius: 12, padding: 12, gap: 4, width: 'fill', align: 'center' },
  );

const profileListRow = (label: string, value: string): TreeNode =>
  row([text(label, 'body', { maxLines: 1 }), text(value, 'body', { maxLines: 1 })], {
    justify: 'between',
    gap: 8,
  });

const profileContent = stack(
  [
    card(
      [
        row(
          [
            emojiIcon('🙂', 72),
            stack(
              [
                text('Анна', 'headline', { maxLines: 1 }),
                text('тариф Pro', 'caption', { color: 'muted' }),
              ],
              { gap: 4, grow: 1 },
            ),
            badge('Pro', 'accent'),
          ],
          { gap: 16, align: 'center' },
        ),
      ],
      { fill: 'surface', radius: 16, padding: 16 },
    ),
    row([profileStat('3', 'места'), profileStat('50', 'проекты'), profileStat('12', 'месяцев')], {
      gap: 8,
      align: 'stretch',
    }),
    card(
      [
        profileListRow('Скорость', '1 Гбит/с'),
        line({ color: 'muted', thickness: 1 }),
        profileListRow('Бэкап', '24 часа'),
        line({ color: 'muted', thickness: 1 }),
        profileListRow('Поддержка', '24/7'),
      ],
      { fill: 'surface', radius: 16, padding: 16, gap: 8 },
    ),
  ],
  { gap: 16, width: 'fill' },
);

const profile = stack(
  [
    stack([text('Профиль', 'headline'), profileContent], { gap: 16, width: 'fill' }),
    row([caption('аккаунт с 2024'), badge('Выйти', 'surface')], {
      justify: 'between',
      align: 'center',
    }),
  ],
  { grow: 1, width: 'fill', padding: 32, gap: 16, justify: 'between' },
);

const settingRow = (
  emoji: string,
  label: string,
  value: string,
  accent = false,
): TreeNode =>
  row(
    [
      row([emojiIcon(emoji, 40), text(label, 'card', { maxLines: 1 })], {
        gap: 8,
        align: 'center',
      }),
      accent
        ? badge(value, 'accent')
        : text(value, 'card', { color: 'muted', maxLines: 1 }),
    ],
    { justify: 'between', align: 'center', gap: 8 },
  );

const settingsGroup = stack(
  [
    text('Настройки', 'headline'),
    card(
      [
        settingRow('🔔', 'Уведомления', 'вкл', true),
        line({ color: 'muted', thickness: 1 }),
        settingRow('⚡', 'Скорость', '1 Гбит/с'),
        line({ color: 'muted', thickness: 1 }),
        settingRow('💾', 'Бэкап', '24 часа'),
        line({ color: 'muted', thickness: 1 }),
        settingRow('🎧', 'Поддержка', '24/7'),
        line({ color: 'muted', thickness: 1 }),
        settingRow('🚪', 'Выйти', '›'),
      ],
      { fill: 'surface', radius: 16, padding: 24, gap: 16 },
    ),
  ],
  { gap: 16, width: 'fill' },
);

const settings = stack(
  [settingsGroup, caption('изменения сохраняются автоматически', 'center')],
  { grow: 1, width: 'fill', padding: 32, gap: 16, justify: 'between' },
);

const galleryTile = (emoji: string, label: string): TreeNode =>
  card(
    [
      emojiIcon(emoji, 72),
      text(label, 'body', { align: 'center', maxLines: 1 }),
    ],
    { fill: 'surface', radius: 16, padding: 16, gap: 8, align: 'center' },
  );

const gallery = stack(
  [
    text('Галерея', 'headline'),
    grid(
      [
        galleryTile('⚡', 'Скорость'),
        galleryTile('💾', 'Бэкап'),
        galleryTile('🎧', 'Поддержка'),
        galleryTile('🌍', 'Доступ'),
        galleryTile('📱', 'Устройства'),
        galleryTile('🔒', 'Защита'),
      ],
      { columns: 2, gap: 12 },
    ),
    caption('всё в одном тарифе', 'center'),
  ],
  { grow: 1, width: 'fill', padding: 32, gap: 16, justify: 'between' },
);

const tier = (
  name: string,
  price: string,
  features: readonly string[],
  accent = false,
): TreeNode => {
  const ink = accent ? 'accentInk' : 'ink';
  const muted = accent ? 'accentInk' : 'muted';

  return card(
    [
      ...(accent ? [badge('Хит', 'surface')] : []),
      text(name, 'body', { color: ink, maxLines: 1 }),
      text(price, 'headline', { color: ink, maxLines: 1 }),
      ...features.map((feature) =>
        text(feature, 'caption', { color: muted, maxLines: 1 }),
      ),
    ],
    {
      fill: accent ? 'accent' : 'surface',
      radius: 16,
      padding: 16,
      gap: 8,
      width: 'fill',
    },
  );
};

const pricing = stack(
  [
    text('Тарифы', 'headline'),
    row(
      [
        tier('Старт', '0 ₽', ['1 проект', '1 место']),
        tier('Pro', '490 ₽', ['50 проектов', '3 места'], true),
        tier('Команда', '990 ₽', ['∞ проектов', '10 мест']),
      ],
      { gap: 12, align: 'stretch' },
    ),
    caption('без скрытых платежей', 'center'),
  ],
  { grow: 1, width: 'fill', padding: 48, gap: 24, justify: 'between' },
);

const tableHeader = (label: string, first: string, second: string): TreeNode =>
  grid(
    [
      text(label, 'caption', { color: 'muted' }),
      text(first, 'caption', { color: 'muted' }),
      text(second, 'caption', { color: 'muted' }),
    ],
    { columns: 3, gap: 8 },
  );

const tableRow = (
  label: string,
  first: string,
  second: string,
  accent = false,
): TreeNode =>
  grid(
    [
      text(label, 'body', { maxLines: 1 }),
      text(first, 'body', { maxLines: 1 }),
      text(second, 'body', { maxLines: 1, ...(accent ? { color: 'accent' } : {}) }),
    ],
    { columns: 3, gap: 8 },
  );

const tableSection = (
  title: string,
  rows: ReadonlyArray<readonly [string, string, string]>,
): TreeNode =>
  card(
    [
      text(title, 'body', { maxLines: 1 }),
      tableHeader('Функция', 'Старт', 'Pro'),
      line({ color: 'muted', thickness: 1 }),
      ...rows.flatMap(([label, first, second], index) => {
        const row = tableRow(label, first, second);
        return index === rows.length - 1
          ? [row]
          : [row, line({ color: 'muted', thickness: 1 })];
      }),
    ],
    { fill: 'surface', radius: 16, padding: 16, gap: 8 },
  );

const dataTable = stack(
  [
    text('Сравнение', 'headline'),
    stack(
      [
        tableSection('Возможности', [
          ['Места', '1', '3'],
          ['Проекты', '1', '50'],
        ]),
        tableSection('Бэкап', [
          ['Частота', '—', '24 часа'],
          ['История', '7 дней', '30 дней'],
        ]),
        tableSection('Поддержка', [
          ['Канал', 'чат', 'чат и телефон'],
          ['Время', '24/7', '24/7'],
        ]),
      ],
      { gap: 16, width: 'fill' },
    ),
    caption('данные тарифа', 'center'),
  ],
  { grow: 1, width: 'fill', padding: 48, gap: 24, justify: 'between' },
);

const pollOption = (label: string, percent: number, accent = false): TreeNode =>
  stack(
    [
      row(
        [
          text(label, 'body', { maxLines: 1 }),
          text(`${String(percent)}%`, 'body', { maxLines: 1 }),
        ],
        { justify: 'between', gap: 8 },
      ),
      bar({ ratio: percent / 100, thickness: 12, color: accent ? 'accent' : 'muted' }),
    ],
    { gap: 8 },
  );

const pollGroup = stack(
  [
    text('Что важнее?', 'headline'),
    text('Что для вас важнее в тарифе?', 'body', { color: 'muted', maxLines: 2 }),
    stack(
      [pollOption('Скорость', 52, true), pollOption('Бэкап', 28), pollOption('Поддержка', 20)],
      { gap: 24 },
    ),
  ],
  { gap: 16, width: 'fill' },
);

const poll = stack(
  [pollGroup, caption('опрос, 128 ответов', 'center')],
  { grow: 1, width: 'fill', padding: 48, gap: 24, justify: 'between' },
);

const frame = (
  id: string,
  story: string,
  variant: string,
  label: string,
  tree: TreeNode,
  scale: FrameScale = 'three-quarters',
  zoom = 1,
): BatchFrame => ({
  id,
  story,
  variant,
  label,
  themeId: 'studio-dark',
  anchor: 'auto',
  scale,
  zoom,
  align: 'center',
  tree,
});

export const GALLERY_BATCH_2: readonly BatchFrame[] = [
  frame('search-75', 'ui-panel', 'search-75', 'поиск, 75%', search),
  frame('skeleton-75', 'ui-panel', 'skeleton-75', 'скелетон, 75%', skeleton),
  frame('ui-profile', 'ui-profile', 'profile', 'профиль', profile),
  frame('ui-settings', 'ui-settings', 'settings', 'настройки', settings),
  frame('ui-gallery', 'ui-gallery', 'grid', 'галерея', gallery),
  frame('pricing', 'pricing', 'tiers', 'три тарифа', pricing, 'full'),
  frame('data-table', 'table', 'data', 'таблица', dataTable, 'full'),
  frame('poll', 'poll', 'bars', 'опрос', poll),
];

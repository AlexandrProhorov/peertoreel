import {
  badge,
  bar,
  card,
  emojiIcon,
  grid,
  icon,
  line,
  row,
  stack,
  text,
} from '../scene-kit/frames/blocks.js';
import type { TreeNode } from '../scene-kit/tree/schema.js';
import type { FrameAnchor } from '../scene-kit/tree/anchor.js';
import type { FrameAlign, FrameScale } from '../scene-kit/tree/placement.js';
import type { UiThemeId } from '../scene-kit/themes.js';
import { REFERENCE_VARIANTS } from './reference-variants.js';

/**
 * Batch 1: discovery. Five known structures plus five new ones over the same
 * content. No model, no new primitives: the point is to find where the layout
 * and the vocabulary fail before the story schema exists.
 */

export interface GalleryFrame {
  readonly id: string;
  readonly story: string;
  readonly variant: string;
  readonly label: string;
  readonly themeId: UiThemeId;
  readonly anchor: FrameAnchor;
  readonly scale: FrameScale;
  readonly zoom?: number;
  readonly align: FrameAlign;
  readonly tree: TreeNode;
}

const control = (id: string, story: string, variant: string): GalleryFrame => {
  const found = REFERENCE_VARIANTS.find((entry) => entry.id === id);
  if (found === undefined) throw new Error(`unknown reference variant ${id}`);

  return { ...found, story, variant };
};

const searchResult = (emoji: string, title: string, note: string): TreeNode =>
  card(
    [
      row(
        [
          emojiIcon(emoji, 36),
          stack(
            [
              text(title, 'body', { maxLines: 1 }),
              text(note, 'caption', { color: 'muted', maxLines: 1 }),
            ],
            { gap: 4, grow: 1 },
          ),
          text('›', 'body', { color: 'muted' }),
        ],
        { gap: 12, align: 'center' },
      ),
    ],
    { fill: 'surface', radius: 12, padding: 12 },
  );

export const search = stack(
  [
    text('Поиск', 'headline', { maxLines: 1 }),
    card(
      [
        row(
          [
            emojiIcon('🔍', 32),
            text('тариф', 'body', { maxLines: 1 }),
            line({ axis: 'y', thickness: 2, color: 'accent' }),
            badge('Отмена', 'surface'),
          ],
          { gap: 8, align: 'center' },
        ),
      ],
      { fill: 'background', radius: 16, padding: 12 },
    ),
    caption('3 результата'),
    stack(
      [
        searchResult('⚡', 'Скорость', '1 Гбит/с'),
        searchResult('💾', 'Бэкап', 'каждые 24 часа'),
        searchResult('🎧', 'Поддержка', 'круглосуточно'),
      ],
      { gap: 8 },
    ),
  ],
  { grow: 1, width: 'fill', padding: 32, gap: 16, justify: 'start' },
);

const pushCard = (avatar: TreeNode, title: string, body: string, time: string): TreeNode =>
  card(
    [
      row(
        [
          avatar,
          stack(
            [
              row(
                [
                  text(title, 'body', { maxLines: 1 }),
                  text(time, 'caption', { color: 'muted' }),
                ],
                { justify: 'between', gap: 8 },
              ),
              text(body, 'caption', { color: 'muted', maxLines: 2 }),
            ],
            { gap: 4, grow: 1 },
          ),
        ],
        { gap: 12, align: 'start' },
      ),
    ],
    { fill: 'surface', radius: 18, padding: 16 },
  );

const pushGroup = stack(
  [
    pushCard(
      emojiIcon('📡', 44),
      'Тариф Pro',
      '1 Гбит/с, бэкап и поддержка',
      'сейчас',
    ),
    pushCard(icon('coin', 44), 'Оплата', '1 568 ₽ списано за месяц', '09:40'),
  ],
  { gap: 8, width: 'fill' },
);

const push = stack(
  [
    text('09:41', 'poster', { align: 'center' }),
    caption('среда, 9 декабря', 'center'),
    pushGroup,
    caption('Проведите вверх', 'center'),
  ],
  { grow: 1, width: 'fill', padding: 32, gap: 16, justify: 'between' },
);

const skeletonLine = (maxWidth: number, color: 'surface' | 'background'): TreeNode =>
  stack([line({ thickness: 8, color })], { maxWidth });

const skeletonCard = (): TreeNode =>
  card(
    [skeletonLine(100, 'background'), skeletonLine(75, 'background')],
    { fill: 'surface', radius: 12, padding: 12, gap: 8 },
  );

const skeletonListRow = (): TreeNode =>
  card(
    [
      row(
        [
          card([text(' ', 'caption')], {
            fill: 'background',
            radius: 8,
            padding: 16,
            width: 'fit',
          }),
          stack([skeletonLine(75, 'background'), skeletonLine(50, 'background')], {
            gap: 8,
            grow: 1,
          }),
        ],
        { gap: 12, align: 'center' },
      ),
    ],
    { fill: 'surface', radius: 12, padding: 12 },
  );

export const skeleton = stack(
  [
    caption('Загрузка', 'center'),
    row(
      [
        card([text(' ', 'caption')], {
          fill: 'surface',
          radius: 24,
          padding: 24,
          width: 'fit',
        }),
        stack([skeletonLine(75, 'surface'), skeletonLine(50, 'surface')], {
          gap: 8,
          grow: 1,
        }),
      ],
      { gap: 12, align: 'center' },
    ),
    card([skeletonLine(100, 'background'), skeletonLine(75, 'background')], {
      fill: 'surface',
      radius: 16,
      padding: 16,
      gap: 8,
    }),
    grid([skeletonCard(), skeletonCard(), skeletonCard()], { columns: 3, gap: 12 }),
    stack([skeletonListRow(), skeletonListRow(), skeletonListRow()], { gap: 8 }),
  ],
  { grow: 1, width: 'fill', padding: 32, gap: 16, justify: 'start' },
);

const statRow = (value: string, label: string, ratio: number): TreeNode =>
  stack(
    [
      row(
        [
          text(value, 'card', { maxLines: 1 }),
          text(label, 'caption', { color: 'muted' }),
        ],
        { justify: 'between', align: 'end', gap: 8 },
      ),
      bar({ ratio, thickness: 12, color: 'accent' }),
    ],
    { gap: 8 },
  );

const statBars = stack(
  [
    text('Цифры тарифа', 'headline', { maxLines: 1 }),
    stack(
      [
        statRow('1 Гбит/с', 'скорость', 1),
        statRow('24 часа', 'бэкап', 0.6),
        statRow('24/7', 'поддержка', 0.9),
      ],
      { gap: 24 },
    ),
    caption('данные тарифа', 'center'),
  ],
  { grow: 1, width: 'fill', padding: 48, gap: 24, justify: 'between' },
);

const quotePoster = stack(
  [
    text('«Всё это — один тариф»', 'poster', { align: 'center', maxLines: 3 }),
    text('без доплат и скрытых условий', 'body', { color: 'muted', align: 'center' }),
    line({ color: 'accent', thickness: 4 }),
    row([badge('Pro', 'accent')], { justify: 'center' }),
  ],
  { grow: 1, width: 'fill', padding: 64, gap: 24, justify: 'center', align: 'center' },
);

export function caption(
  value: string,
  align: 'left' | 'center' | 'right' = 'left',
): TreeNode {
  return text(value, 'caption', { color: 'muted', maxLines: 2, align });
}

export const GALLERY_FRAMES: readonly GalleryFrame[] = [
  control('hero-number', 'hero', 'number'),
  control('object-split', 'split', 'object-list'),
  control('hub', 'hub', 'corners'),
  control('route', 'storyline', 'zigzag'),
  control('comment-composer', 'ui-panel', 'composer'),
  {
    id: 'ui-search',
    story: 'ui-panel',
    variant: 'search',
    label: 'поиск по тарифам',
    themeId: 'studio-dark',
    anchor: 'auto',
    scale: 'two-thirds',
    align: 'center',
    tree: search,
  },
  {
    id: 'ui-push',
    story: 'ui-screen',
    variant: 'push',
    label: 'push-уведомления на локскрине',
    themeId: 'studio-dark',
    anchor: 'auto',
    scale: 'full',
    align: 'center',
    tree: push,
  },
  {
    id: 'ui-skeleton',
    story: 'ui-panel',
    variant: 'skeleton',
    label: 'скелетон приложения',
    themeId: 'studio-dark',
    anchor: 'auto',
    scale: 'two-thirds',
    align: 'center',
    tree: skeleton,
  },
  {
    id: 'stat-bars',
    story: 'stats',
    variant: 'bars',
    label: 'три цифры с барами',
    themeId: 'studio-dark',
    anchor: 'auto',
    scale: 'full',
    align: 'start',
    tree: statBars,
  },
  {
    id: 'quote-poster',
    story: 'quote',
    variant: 'poster',
    label: 'цитата на весь кадр',
    themeId: 'studio-dark',
    anchor: 'auto',
    scale: 'full',
    align: 'center',
    tree: quotePoster,
  },
];

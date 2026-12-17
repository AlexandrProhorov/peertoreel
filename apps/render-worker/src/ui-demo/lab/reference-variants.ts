import {
  badge,
  card,
  emojiIcon,
  grid,
  icon,
  line,
  row,
  stack,
  text,
  title,
} from '../scene-kit/frames/blocks.js';
import { zoneGrid } from '../scene-kit/tree/zones.js';
import type { TreeNode } from '../scene-kit/tree/schema.js';
import type { FrameAnchor } from '../scene-kit/tree/anchor.js';
import type { FrameAlign, FrameScale } from '../scene-kit/tree/placement.js';
import type { UiThemeId } from '../scene-kit/themes.js';

/**
 * Seven hand-built frames over one content. The goal is structural difference,
 * not different labels: a hero number, a route, an object+list split, a zone
 * hub, a quote+ledger split, a poster and a chat composer. Only existing
 * primitives are used; nothing here adds a renderer feature.
 */

export type FrameStory = 'hero' | 'split' | 'hub' | 'route' | 'ui-panel';

export interface ReferenceVariant {
  readonly id: string;
  readonly story: FrameStory;
  readonly variant: string;
  readonly label: string;
  readonly themeId: UiThemeId;
  readonly anchor: FrameAnchor;
  readonly scale: FrameScale;
  readonly align: FrameAlign;
  readonly tree: TreeNode;
}

const caption = (
  value: string,
  align: 'left' | 'center' | 'right' = 'left',
): TreeNode => text(value, 'caption', { color: 'muted', maxLines: 2, align });

interface FactOptions {
  readonly textAlign?: 'start' | 'end';
  readonly justify?: 'start' | 'end';
}

const fact = (label: string, value: string, options: FactOptions = {}): TreeNode => {
  const align = options.textAlign ?? 'start';

  return stack(
    [
      text(label, 'body', { maxLines: 1, align }),
      text(value, 'caption', { color: 'muted', maxLines: 2, align }),
    ],
    {
      gap: 4,
      ...(options.textAlign === undefined ? {} : { align: options.textAlign }),
      ...(options.justify === undefined ? {} : { justify: options.justify }),
    },
  );
};

const hero = stack(
  [
    caption('Что входит', 'center'),
    stack(
      [
        text('1 Гбит/с', 'poster', { color: 'ink', align: 'center' }),
        text('скорость в тарифе', 'body', { color: 'muted', align: 'center' }),
        line({ color: 'muted', thickness: 1 }),
      ],
      { gap: 16, align: 'center' },
    ),
    stack(
      [
        caption('Бэкап — каждые 24 часа', 'center'),
        caption('Доступ — из любой страны', 'center'),
        caption('Поддержка — круглосуточно', 'center'),
      ],
      { gap: 4, align: 'center' },
    ),
  ],
  { grow: 1, width: 'fill', padding: 64, gap: 24, justify: 'between', align: 'center' },
);

const ROUTE_STEPS: ReadonlyArray<readonly [string, string]> = [
  ['Скорость', '1 Гбит/с'],
  ['Бэкап', 'каждые 24 часа'],
  ['Доступ', 'из любой страны'],
  ['Поддержка', 'круглосуточно'],
];

const routeColumn = (side: 'left' | 'right'): TreeNode =>
  grid(
    ROUTE_STEPS.map(([label, value], index) => {
      const onLeft = index % 2 === 0;
      const hasContent = side === 'left' ? onLeft : !onLeft;
      if (!hasContent) return stack([text(' ', 'caption')], { justify: 'center' });

      const align = side === 'left' ? 'end' : 'start';

      return stack(
        [
          text(label, 'body', { maxLines: 1, align }),
          text(value, 'caption', { color: 'muted', maxLines: 2, align }),
        ],
        { gap: 4, align, justify: 'center' },
      );
    }),
    {
      columns: 1,
      rows: ROUTE_STEPS.length,
      gap: 0,
      align: 'stretch',
      grow: 1,
      width: 'fill',
    },
  );

const routeGrid = row(
  [
    routeColumn('left'),
    line({ axis: 'y', thickness: 2, color: 'accent' }),
    routeColumn('right'),
  ],
  { align: 'stretch', gap: 24, grow: 1 },
);

const route = stack(
  [title('Что входит', 'left'), routeGrid],
  { grow: 1, width: 'fill', padding: 48, gap: 24, justify: 'start' },
);

const objectSplit = stack(
  [
    caption('Что входит'),
    row(
      [
        stack(
          [
            icon('airplane', 180),
            text('Доступ', 'headline', { maxLines: 1 }),
            text('из любой страны', 'body', { color: 'muted', maxLines: 2 }),
          ],
          { gap: 16, align: 'center', justify: 'center', grow: 1 },
        ),
        stack([line({ axis: 'y', thickness: 2, color: 'muted' })], { align: 'center' }),
        stack(
          [
            fact('Скорость', '1 Гбит/с'),
            fact('Бэкап', 'каждые 24 часа'),
            fact('Поддержка', 'круглосуточно'),
          ],
          { gap: 24, justify: 'center', grow: 1 },
        ),
      ],
      { align: 'stretch', gap: 24, grow: 1 },
    ),
    stack([line({ color: 'muted', thickness: 1 }), caption('всё в одном тарифе', 'center')], {
      gap: 8,
    }),
  ],
  { grow: 1, width: 'fill', padding: 48, gap: 24, justify: 'between' },
);

const hub = zoneGrid(
  {
    'top-center': stack([caption('Что входит', 'center')], { justify: 'start' }),
    'top-start': fact('Бэкап', 'каждые 24 часа'),
    'top-end': stack([emojiIcon('🛰️', 96)], { align: 'end' }),
    'middle-center': card(
      [
        text('1 Гбит/с', 'headline', { color: 'accentInk', align: 'center', maxLines: 2 }),
        text('скорость', 'caption', { color: 'accentInk', align: 'center' }),
      ],
      { fill: 'accent', radius: 24, padding: 24, gap: 8, align: 'center', justify: 'center' },
    ),
    'bottom-start': fact('Доступ', 'из любой страны', { justify: 'end' }),
    'bottom-end': fact('Поддержка', 'круглосуточно', {
      textAlign: 'end',
      justify: 'end',
    }),
  },
  { padding: 32, gap: 8 },
);

const ledgerRow = (label: string, value: string): TreeNode =>
  stack(
    [
      text(label, 'body', { maxLines: 1 }),
      text(value, 'caption', { color: 'muted', maxLines: 1 }),
    ],
    { gap: 4 },
  );

const quoteLedger = stack(
  [
    caption('Что входит'),
    grid(
      [
        stack(
          [
            text('Всё в одном тарифе', 'display', { maxLines: 3 }),
            text('без доплат и скрытых условий', 'body', { color: 'muted', maxLines: 2 }),
            line({ color: 'accent', thickness: 4 }),
            badge('Pro', 'accent'),
          ],
          { gap: 16, justify: 'center' },
        ),
        stack(
          [
            ledgerRow('Скорость', '1 Гбит/с'),
            line({ color: 'muted', thickness: 1 }),
            ledgerRow('Бэкап', 'каждые 24 часа'),
            line({ color: 'muted', thickness: 1 }),
            ledgerRow('Доступ', 'из любой страны'),
            line({ color: 'muted', thickness: 1 }),
            ledgerRow('Поддержка', 'круглосуточно'),
          ],
          { gap: 8, justify: 'center' },
        ),
      ],
      { columns: 2, gap: 48, align: 'stretch', grow: 1 },
    ),
    caption('тариф Pro · без доплат', 'center'),
  ],
  { grow: 1, width: 'fill', padding: 48, gap: 24, justify: 'between' },
);

const poster = stack(
  [
    emojiIcon('⚡', 360),
    text('1 Гбит/с', 'poster', { color: 'ink', align: 'center' }),
    text('и всё это в одном тарифе', 'body', { color: 'ink', align: 'center' }),
  ],
  { grow: 1, padding: 64, gap: 24, justify: 'center', align: 'center' },
);

const commentScreen = stack(
  [
    text('Комментарии', 'headline', { maxLines: 1 }),
    card(
      [
        row(
          [
            emojiIcon('🙂', 48),
            stack(
              [
                row(
                  [
                    text('Анна', 'body', { maxLines: 1 }),
                    text('2 мин', 'caption', { color: 'muted' }),
                  ],
                  { justify: 'between', gap: 8 },
                ),
                text('Отличный тариф, но хочу больше мест', 'body', { maxLines: 3 }),
              ],
              { gap: 4, grow: 1 },
            ),
          ],
          { gap: 12, align: 'start' },
        ),
      ],
      { fill: 'surface', radius: 16, padding: 16 },
    ),
    card(
      [
        stack(
          [
            card(
              [
                row(
                  [
                    text('Комментарий', 'body', { color: 'muted', maxLines: 1 }),
                    line({ axis: 'y', thickness: 2, color: 'accent' }),
                  ],
                  { gap: 4, align: 'center' },
                ),
              ],
              { fill: 'background', radius: 12, padding: 12 },
            ),
            row(
              [
                row(
                  [
                    emojiIcon('➕', 28),
                    text('Фото', 'caption', { color: 'muted' }),
                  ],
                  { gap: 4, align: 'center' },
                ),
                card([text('Отправить', 'body', { color: 'accentInk' })], {
                  fill: 'accent',
                  radius: 32,
                  padding: 12,
                  width: 'fit',
                }),
              ],
              { justify: 'between', align: 'center', gap: 8 },
            ),
          ],
          { gap: 12 },
        ),
      ],
      { fill: 'surface', radius: 16, padding: 16 },
    ),
  ],
  { grow: 1, width: 'fill', padding: 32, gap: 16, justify: 'between' },
);

export const REFERENCE_VARIANTS: readonly ReferenceVariant[] = [
  {
    id: 'hero-number',
    story: 'hero',
    variant: 'number',
    label: 'одно число и мелкий шрифт',
    themeId: 'studio-dark',
    anchor: 'auto',
    scale: 'full',
    align: 'center',
    tree: hero,
  },
  {
    id: 'route',
    story: 'route',
    variant: 'zigzag',
    label: 'маршрут по фактам',
    themeId: 'studio-dark',
    anchor: 'auto',
    scale: 'full',
    align: 'start',
    tree: route,
  },
  {
    id: 'object-split',
    story: 'split',
    variant: 'object-list',
    label: 'объект и список',
    themeId: 'studio-dark',
    anchor: 'auto',
    scale: 'full',
    align: 'start',
    tree: objectSplit,
  },
  {
    id: 'hub',
    story: 'hub',
    variant: 'corners',
    label: 'центр и спутники',
    themeId: 'studio-dark',
    anchor: 'auto',
    scale: 'full',
    align: 'start',
    tree: hub,
  },
  {
    id: 'quote-ledger',
    story: 'split',
    variant: 'quote-ledger',
    label: 'фраза и счёт',
    themeId: 'studio-dark',
    anchor: 'auto',
    scale: 'full',
    align: 'start',
    tree: quoteLedger,
  },
  {
    id: 'poster',
    story: 'hero',
    variant: 'poster',
    label: 'плакат',
    themeId: 'studio-lime',
    anchor: 'middle',
    scale: 'full',
    align: 'center',
    tree: poster,
  },
  {
    id: 'comment-composer',
    story: 'ui-panel',
    variant: 'composer',
    label: 'чат-композер',
    themeId: 'studio-dark',
    anchor: 'auto',
    scale: 'half',
    align: 'center',
    tree: commentScreen,
  },
];

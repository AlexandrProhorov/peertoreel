import { z } from 'zod';
import { badge, bar, card, emojiIcon, grid, line, row, stack, text } from '../frames/blocks.js';
import {
  COMPARISON_ORIENTATIONS,
  COMPARISON_VIEWS,
  comparisonCompositionSchema,
  comparisonSlotsSchema,
  composeComparison,
  validateComparisonComposition,
} from '../relations/comparison.js';
import { COMPARISON_PRESET_IDS } from '../relations/style.js';
import type { TreeNode } from '../tree/schema.js';
import {
  actionCardSchema,
  identitySchema,
  optionSchema,
  rowSchema,
  statSchema,
  tableHeadersSchema,
  tableSectionSchema,
  tierSchema,
  tileSchema,
  type TableSection,
} from './content.js';
import type { UnitStyle } from '../tree/units.js';

/**
 * The block vocabulary of a form recipe.
 *
 * A block renders one content noun and nothing else: no layout decisions, no
 * story names. A recipe is a list of blocks; a new form composes existing
 * blocks instead of writing another `build()` function.
 */

type Slots = Readonly<Record<string, unknown>>;

export interface BlockDefinition {
  /** Optional schema of the request parameters; unknown params are refused. */
  readonly params?: z.ZodType<unknown>;
  /** Declared limits of a view: a reason string means "refuse". */
  readonly capacity?: (slots: Slots, params: unknown) => string | null;
  /** A param the series may fill when the author leaves it open. */
  readonly variants?: { readonly param: string; readonly values: readonly string[] };
  readonly build: (slots: Slots, unit: UnitStyle, params?: unknown) => TreeNode | null;
}

const heading: BlockDefinition = {
  build: (slots) =>
    text(z.string().parse(slots.title), 'card', { maxLines: 1 }),
};

const lead: BlockDefinition = {
  build: (slots) => {
    const question = slots.question;

    return typeof question === 'string'
      ? text(question, 'body', { color: 'muted', maxLines: 2 })
      : null;
  },
};

const tableRows = (rows: TableSection['rows'], unit: UnitStyle): TreeNode[] =>
  rows.flatMap(([label, first, second], index) => {
    const rowNode = grid(
      [
        text(label, unit.body, { maxLines: 1 }),
        text(first, unit.body, { maxLines: 1 }),
        text(second, unit.body, { maxLines: 1 }),
      ],
      { columns: 3, gap: 8 },
    );

    return index === rows.length - 1
      ? [rowNode]
      : [rowNode, line({ color: 'muted', thickness: 1 })];
  });

/**
 * One list row: icon + label on the left, value or a toggle badge on the right.
 * The separator belongs between rows, never after the last one.
 */
const rowsBlock: BlockDefinition = {
  build: (slots, unit) => {
    const rows = z.array(rowSchema).parse(slots.rows);
    const nodes = rows.map((item) =>
      row(
        [
          row([emojiIcon(item.emoji, unit.emoji), text(item.label, unit.body, { maxLines: 1 })], {
            gap: 8,
            align: 'center',
          }),
          item.toggle === true
            ? badge(item.value, 'accent')
            : text(item.value, unit.body, { color: 'muted', maxLines: 1 }),
        ],
        { justify: 'between', align: 'center', gap: 8 },
      ),
    );
    const body = nodes.flatMap((item, index) =>
      index === nodes.length - 1 ? [item] : [item, line({ color: 'muted', thickness: 1 })],
    );

    return card(body, {
      fill: 'surface',
      radius: 16,
      padding: unit.padding,
      gap: unit.gap,
    });
  },
};

const tilesBlock: BlockDefinition = {
  build: (slots, unit) => {
    const tiles = z.array(tileSchema).parse(slots.tiles);
    const nodes = tiles.map((tile) =>
      card(
        [
          emojiIcon(tile.emoji, 72),
          text(tile.label, unit.body, { align: 'center', maxLines: 1 }),
        ],
        {
          fill: 'surface',
          radius: 16,
          padding: unit.padding,
          gap: 8,
          align: 'center',
          justify: 'center',
        },
      ),
    );

    return grid(nodes, { columns: 2, gap: 12 });
  },
};

const tableBlock: BlockDefinition = {
  build: (slots, unit) => {
    const headers = tableHeadersSchema.parse(slots.headers);
    const sections = z.array(tableSectionSchema).parse(slots.sections);
    const header = grid(
      [
        text(headers[0], unit.caption, { color: 'muted' }),
        text(headers[1], unit.caption, { color: 'muted' }),
        text(headers[2], unit.caption, { color: 'muted' }),
      ],
      { columns: 3, gap: 8 },
    );
    const cards = sections.map((section) =>
      card(
        [
          text(section.title, unit.body, { maxLines: 1 }),
          header,
          line({ color: 'muted', thickness: 1 }),
          ...tableRows(section.rows, unit),
        ],
        { fill: 'surface', radius: 16, padding: unit.padding, gap: unit.gap },
      ),
    );

    return stack(cards, { gap: 12, width: 'fill' });
  },
};

const identityBlock: BlockDefinition = {
  build: (slots) => {
    const identity = identitySchema.parse(slots.identity);
    const details: TreeNode[] = [text(identity.name, 'headline', { maxLines: 1 })];
    if (identity.caption !== undefined) {
      details.push(text(identity.caption, 'caption', { color: 'muted' }));
    }

    return card(
      [
        row(
          [
            emojiIcon(identity.emoji, 72),
            stack(details, { gap: 4, grow: 1 }),
            ...(identity.badge === undefined ? [] : [badge(identity.badge, 'accent')]),
          ],
          { gap: 16, align: 'center' },
        ),
      ],
      { fill: 'surface', radius: 16, padding: 16 },
    );
  },
};

const statsBlock: BlockDefinition = {
  build: (slots) => {
    const stats = z.array(statSchema).parse(slots.stats);
    const nodes = stats.map((stat) =>
      card(
        [
          text(stat.value, 'headline', { align: 'center', maxLines: 1 }),
          text(stat.label, 'caption', { color: 'muted', align: 'center', maxLines: 1 }),
        ],
        {
          fill: 'surface',
          radius: 12,
          padding: 12,
          gap: 4,
          width: 'fill',
          align: 'center',
        },
      ),
    );

    return row(nodes, { gap: 8, align: 'stretch' });
  },
};

const tiersBlock: BlockDefinition = {
  build: (slots) => {
    const tiers = z.array(tierSchema).parse(slots.tiers);
    const nodes = tiers.map((tier) => {
      const ink = tier.accent === true ? 'accentInk' : 'ink';
      const muted = tier.accent === true ? 'accentInk' : 'muted';

      return card(
        [
          ...(tier.accent === true ? [badge('Хит', 'surface')] : []),
          text(tier.name, 'body', { color: ink, maxLines: 1 }),
          text(tier.price, 'headline', { color: ink, maxLines: 1 }),
          ...tier.features.map((feature) =>
            text(feature, 'caption', { color: muted, maxLines: 1 }),
          ),
        ],
        {
          fill: tier.accent === true ? 'accent' : 'surface',
          radius: 16,
          padding: 16,
          gap: 8,
          width: 'fill',
        },
      );
    });

    return row(nodes, { gap: 12, align: 'stretch' });
  },
};

const optionsBlock: BlockDefinition = {
  build: (slots) => {
    const options = z.array(optionSchema).parse(slots.options);
    const nodes = options.map((option, index) =>
      stack(
        [
          row(
            [
              text(option.label, 'body', { maxLines: 1 }),
              text(`${String(option.percent)}%`, 'body', { maxLines: 1 }),
            ],
            { justify: 'between', gap: 8 },
          ),
          bar({
            ratio: option.percent / 100,
            thickness: 12,
            color: option.accent === true ? 'accent' : 'muted',
            reveal: index,
          }),
        ],
        { gap: 8 },
      ),
    );

    return stack(nodes, { gap: 24 });
  },
};

const CARD_PARAMS = z.object({
  layout: z.enum(['row', 'grid2', 'list']).default('row'),
  leading: z.enum(['circle', 'emoji']).default('circle'),
  trailing: z.enum(['plus', 'chevron', 'check']).default('plus'),
});

const ACTION_GLYPH = { plus: '+', chevron: '›', check: '✓' } as const;

/**
 * Action cards: a leading avatar, a short label and a trailing action. The card
 * skeleton is fixed; the request selects the layout and the two ends.
 */
const cardsBlock: BlockDefinition = {
  params: CARD_PARAMS,
  variants: { param: 'layout', values: ['row', 'grid2', 'list'] },
  capacity: (slots, raw) => {
    const params = CARD_PARAMS.parse(raw ?? {});
    const parsed = z.array(actionCardSchema).safeParse(slots.cards);

    if (!parsed.success) return 'cards: slots.cards is missing or invalid';

    const items = parsed.data;
    if (items.length < 2 || items.length > 6) return 'cards holds 2–6 items';

    if (params.layout === 'grid2' && items.length % 2 !== 0) {
      return 'cards grid2 needs an even count (4 or 6)';
    }

    if (params.layout === 'row' && items.length > 3 && items.some((item) => item.label !== undefined)) {
      return 'cards row with labels holds at most 3 items';
    }

    if (params.layout === 'row' && items.length > 5) {
      return 'cards row holds at most 5 items';
    }

    return null;
  },
  build: (slots, unit, raw) => {
    const params = CARD_PARAMS.parse(raw ?? {});
    const items = z.array(actionCardSchema).parse(slots.cards);
    const glyph = ACTION_GLYPH[params.trailing];
    const gap = 22;
    const padding = params.layout === 'row' ? 16 : 32;
    const iconSize = params.layout === 'row' ? 56 : 72;

    const nodes = items.map((item, index) => {
      const leading =
        params.leading === 'circle'
          ? card([emojiIcon(item.emoji, iconSize)], {
              fill: 'background',
              radius: 64,
              padding: 16,
              width: 'fit',
            })
          : emojiIcon(item.emoji, iconSize);

      const label = item.label;

      return card(
        [
          row(
            [
              label === undefined
                ? leading
                : row([leading, text(label, unit.body, { maxLines: 1 })], {
                    gap: 8,
                    align: 'center',
                  }),
              text(glyph, unit.body, { color: 'muted' }),
            ],
            { justify: 'between', align: 'center', gap: 12 },
          ),
        ],
        { fill: 'surface', radius: 16, padding, gap: 12, width: 'fill', reveal: index },
      );
    });

    if (params.layout === 'row') {
      return row(nodes, { gap, align: 'stretch', width: 'fill' });
    }
    if (params.layout === 'grid2') return grid(nodes, { columns: 2, gap, width: 'fill' });

    return stack(nodes, { gap, width: 'fill' });
  },
};

const COMPARISON_PARAMS = z.object({
  view: z.enum(COMPARISON_VIEWS).default('table'),
  orientation: z.enum(COMPARISON_ORIENTATIONS).default('objects-rows'),
  valueEncoding: z.enum(['text', 'bar']).default('text'),
  rankBy: z.string().min(1).max(24).optional(),
  xBy: z.string().min(1).max(24).optional(),
  yBy: z.string().min(1).max(24).optional(),
  quadrants: z.enum(['none', 'mid']).default('none'),
  preset: z.enum(COMPARISON_PRESET_IDS).default('plate'),
});

/**
 * A comparison block: the relation owns the meaning (objects × criteria, units,
 * deltas), the block only exposes it inside a frame body.
 */
const comparisonBlock: BlockDefinition = {
  params: COMPARISON_PARAMS,
  capacity: (slots, raw) => {
    const params = COMPARISON_PARAMS.parse(raw ?? {});
    const parsed = comparisonSlotsSchema.safeParse(slots.comparison);

    if (!parsed.success) return 'comparison: slots.comparison is missing or invalid';

    const { preset: _preset, ...composition } = params;
    const issues = validateComparisonComposition(
      parsed.data,
      comparisonCompositionSchema.parse(composition),
    );

    return issues.length === 0 ? null : issues.map((issue) => issue.message).join('; ');
  },
  build: (slots, _unit, raw) => {
    const params = COMPARISON_PARAMS.parse(raw ?? {});
    const data = comparisonSlotsSchema.parse(slots.comparison);
    const { preset, ...composition } = params;

    return stack([composeComparison(data, composition, preset).tree], { width: 'fill' });
  },
};

export const BLOCKS = {
  heading,
  lead,
  rows: rowsBlock,
  tiles: tilesBlock,
  table: tableBlock,
  identity: identityBlock,
  stats: statsBlock,
  tiers: tiersBlock,
  options: optionsBlock,
  cards: cardsBlock,
  comparison: comparisonBlock,
} as const satisfies Record<string, BlockDefinition>;

export type BlockName = keyof typeof BLOCKS;

/** Stagger one block: the renderer fades it in at `index`. */
export function withReveal(node: TreeNode, index: number): TreeNode {
  return { ...node, reveal: index } as TreeNode;
}

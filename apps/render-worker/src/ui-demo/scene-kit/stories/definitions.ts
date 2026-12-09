import { badge, card, emojiIcon, grid, line, row, spacer, stack, text } from '../frames/blocks.js';
import type { TreeNode } from '../tree/schema.js';
import {
  STORY_VARIANTS,
  gallerySlotsSchema,
  heroSlotsSchema,
  settingsSlotsSchema,
  tableSlotsSchema,
  type StoryDefinition,
  type StoryName,
  type TableSlots,
} from './schema.js';
import type { UnitStyle } from './units.js';

const caption = (value: string): TreeNode =>
  text(value, 'caption', { color: 'muted', align: 'center', maxLines: 2 });

/**
 * Frame = thesis + body zone + footer, split by proportion, not stretched.
 *
 * The body gets ~62.5% of the content height (3/10/3, close to the golden
 * section); the form keeps its natural size and is centred inside the body.
 * Empty space is declared by the proportions and the gaps.
 */
const frame = (
  frameTitle: string | undefined,
  body: TreeNode,
  footer: string | undefined,
): TreeNode =>
  stack(
    [
      stack(
        [
          ...(frameTitle === undefined
            ? [spacer()]
            : [text(frameTitle, 'headline', { maxLines: 2 })]),
        ],
        { grow: 3, width: 'fill', justify: 'start' },
      ),
      stack([body], { grow: 10, width: 'fill', justify: 'center', align: 'center' }),
      stack(
        [...(footer === undefined ? [spacer()] : [caption(footer)])],
        { grow: 3, width: 'fill', justify: 'end' },
      ),
    ],
    { grow: 1, width: 'fill', padding: 32, gap: 16 },
  );

const hero: StoryDefinition = {
  story: 'hero',
  variants: STORY_VARIANTS.hero,
  slots: heroSlotsSchema,
  unitScale: 'large',
  placement: { width: 'full', anchor: 'auto', align: 'center' },
  fit: 'scale-first',
  count: () => 1,
  build: (slots) => {
    const data = heroSlotsSchema.parse(slots);
    const children: TreeNode[] = [];
    if (data.eyebrow !== undefined) children.push(caption(data.eyebrow));
    children.push(text(data.value, 'poster', { align: 'center', maxLines: 1 }));
    if (data.note !== undefined) {
      children.push(text(data.note, 'body', { color: 'muted', align: 'center' }));
    }
    if (data.details !== undefined) {
      children.push(line({ color: 'muted', thickness: 1 }));
      children.push(stack(data.details.map((detail) => caption(detail)), { gap: 4, align: 'center' }));
    }

    return stack(children, {
      grow: 1,
      width: 'fill',
      padding: 64,
      gap: 24,
      justify: 'between',
      align: 'center',
    });
  },
};

const settings: StoryDefinition = {
  story: 'settings',
  variants: STORY_VARIANTS.settings,
  slots: settingsSlotsSchema,
  unitScale: 'large',
  chooseUnit: (slots) => {
    const rows = settingsSlotsSchema.parse(slots).rows.length;

    return rows <= 5 ? 'xlarge' : rows <= 7 ? 'large' : 'regular';
  },
  placement: { width: 'three-quarters', anchor: 'auto', align: 'center' },
  fit: 'scale-first',
  count: (slots) => settingsSlotsSchema.parse(slots).rows.length,
  build: (slots, unit: UnitStyle) => {
    const data = settingsSlotsSchema.parse(slots);
    const rows = data.rows.map((item) =>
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
    const body = rows.flatMap((item, index) =>
      index === rows.length - 1 ? [item] : [item, line({ color: 'muted', thickness: 1 })],
    );

    const form = stack(
      [
        text(data.title, 'card', { maxLines: 1 }),
        card(body, {
          fill: 'surface',
          radius: 16,
          padding: unit.padding,
          gap: unit.gap,
        }),
      ],
      { gap: 16, width: 'fill' },
    );

    return frame(data.frameTitle, form, data.footer);
  },
};

const rowsOf = (rows: TableSlots['sections'][number]['rows'], unit: UnitStyle): TreeNode[] =>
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

const table: StoryDefinition = {
  story: 'table',
  variants: STORY_VARIANTS.table,
  slots: tableSlotsSchema,
  unitScale: 'regular',
  placement: { width: 'full', anchor: 'auto', align: 'center' },
  fit: 'count-first',
  count: (slots) => tableSlotsSchema.parse(slots).sections.length,
  build: (slots, unit: UnitStyle) => {
    const data = tableSlotsSchema.parse(slots);
    const header = grid(
      [
        text(data.headers[0], unit.caption, { color: 'muted' }),
        text(data.headers[1], unit.caption, { color: 'muted' }),
        text(data.headers[2], unit.caption, { color: 'muted' }),
      ],
      { columns: 3, gap: 8 },
    );
    const sections = data.sections.map((section) =>
      card(
        [
          text(section.title, unit.body, { maxLines: 1 }),
          header,
          line({ color: 'muted', thickness: 1 }),
          ...rowsOf(section.rows, unit),
        ],
        { fill: 'surface', radius: 16, padding: unit.padding, gap: unit.gap },
      ),
    );

    const form = stack(
      [
        text(data.title, 'card', { maxLines: 1 }),
        stack(sections, { gap: 16, width: 'fill' }),
      ],
      { gap: 16, width: 'fill' },
    );

    return frame(data.frameTitle, form, data.footer);
  },
};

const gallery: StoryDefinition = {
  story: 'gallery',
  variants: STORY_VARIANTS.gallery,
  slots: gallerySlotsSchema,
  unitScale: 'regular',
  placement: { width: 'three-quarters', anchor: 'auto', align: 'center' },
  fit: 'count-first',
  count: (slots) => gallerySlotsSchema.parse(slots).tiles.length,
  build: (slots, unit: UnitStyle) => {
    const data = gallerySlotsSchema.parse(slots);
    const tiles = data.tiles.map((tile) =>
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

    const form = stack(
      [
        text(data.title, 'card', { maxLines: 1 }),
        grid(tiles, { columns: 2, gap: 12 }),
      ],
      { gap: 16, width: 'fill' },
    );

    return frame(data.frameTitle, form, data.footer);
  },
};

export const STORY_DEFINITIONS: Record<StoryName, StoryDefinition> = {
  hero,
  settings,
  table,
  gallery,
};

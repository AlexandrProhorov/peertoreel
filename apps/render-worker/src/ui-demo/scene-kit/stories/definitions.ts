import { badge, card, emojiIcon, grid, line, row, stack, text } from '../frames/blocks.js';
import type { TreeNode } from '../tree/schema.js';
import { caption } from './frame.js';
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

const hero: StoryDefinition = {
  story: 'hero',
  variants: STORY_VARIANTS.hero,
  slots: heroSlotsSchema,
  axis: 'vertical',
  fullBleed: true,
  unitScale: 'large',
  placement: { width: 'full', anchor: 'auto', align: 'center' },
  fit: 'scale-first',
  countUnit: 'values',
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
  axis: 'vertical',
  unitScale: 'large',
  chooseUnit: (slots) => {
    const rows = settingsSlotsSchema.parse(slots).rows.length;

    return rows <= 5 ? 'xlarge' : rows <= 7 ? 'large' : 'regular';
  },
  placement: { width: 'three-quarters', anchor: 'auto', align: 'center' },
  fit: 'scale-first',
  countUnit: 'rows',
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

    return stack(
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
  axis: 'horizontal',
  unitScale: 'regular',
  chooseUnit: (slots) => (tableSlotsSchema.parse(slots).sections.length >= 4 ? 'compact' : 'regular'),
  placement: { width: 'full', anchor: 'auto', align: 'center' },
  fit: 'count-first',
  countUnit: 'sections',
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

    return stack(
      [text(data.title, 'card', { maxLines: 1 }), stack(sections, { gap: 12, width: 'fill' })],
      { gap: 12, width: 'fill' },
    );
  },
};

const gallery: StoryDefinition = {
  story: 'gallery',
  variants: STORY_VARIANTS.gallery,
  slots: gallerySlotsSchema,
  rules: ['a gallery needs an even number of tiles (4 or 6)'],
  axis: 'horizontal',
  unitScale: 'regular',
  placement: { width: 'three-quarters', anchor: 'auto', align: 'center' },
  fit: 'count-first',
  countUnit: 'tiles',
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

    return stack(
      [text(data.title, 'card', { maxLines: 1 }), grid(tiles, { columns: 2, gap: 12 })],
      { gap: 16, width: 'fill' },
    );
  },
};

export const STORY_DEFINITIONS: Record<StoryName, StoryDefinition> = {
  hero,
  settings,
  table,
  gallery,
};

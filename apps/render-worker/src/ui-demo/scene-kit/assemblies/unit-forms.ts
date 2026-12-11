import { badge, card, icon, stack, text } from '../frames/blocks.js';
import type { TreeCard, TreeNode } from '../tree/schema.js';
import type { MaterialUnit } from './material.js';
import { ASSEMBLY_STYLE } from './style.js';

/**
 * Unit forms: how one material unit is presented.
 *
 * A unit form changes emphasis and layout, never the text: all four forms show
 * the same `title`/`note`/`meta`, so two assemblies over one content stay word
 * for word identical. `row` shows the key and the value, `stat` promotes the
 * value. The primitive `TreeCard` is a plate; a unit form is not a card kind.
 */

export const UNIT_FORMS = ['entry', 'stat', 'row', 'accent'] as const;
/** Forms allowed on every unit; `accent` is reserved for the one focal unit. */
export const DEFAULT_UNIT_FORMS = ['entry', 'stat', 'row'] as const;
/** Forms allowed for the one focal unit. */
export const FOCAL_UNIT_FORMS = ['stat', 'accent'] as const;

export type UnitForm = (typeof UNIT_FORMS)[number];
export type DefaultUnitForm = (typeof DEFAULT_UNIT_FORMS)[number];
export type FocalUnitForm = (typeof FOCAL_UNIT_FORMS)[number];

export interface UnitOptions {
  readonly role?: 'step';
  readonly order?: number;
  /** 1-based position of an ordered material; drawn as a badge. */
  readonly number?: number;
}

function position(options: UnitOptions): Pick<TreeCard, 'role' | 'order'> {
  return options.role === undefined
    ? {}
    : { role: options.role, ...(options.order === undefined ? {} : { order: options.order }) };
}

function numberBadge(options: UnitOptions, tone: 'accent' | 'surface'): TreeNode[] {
  return options.number === undefined ? [] : [badge(String(options.number), tone)];
}

function entryForm(unit: MaterialUnit, options: UnitOptions): TreeCard {
  const children: TreeNode[] = [...numberBadge(options, 'accent')];
  if (unit.icon !== undefined) children.push(icon(unit.icon, ASSEMBLY_STYLE.iconSize));
  children.push(text(unit.title, 'body', { maxLines: 2 }));
  if (unit.note !== undefined) {
    children.push(text(unit.note, 'caption', { color: 'muted', maxLines: 2 }));
  }
  if (unit.meta !== undefined) {
    children.push(text(unit.meta, 'caption', { color: 'muted', maxLines: 1 }));
  }

  return card(children, {
    width: 'fill',
    fill: 'surface',
    radius: ASSEMBLY_STYLE.cardRadius,
    padding: ASSEMBLY_STYLE.cardPadding,
    gap: ASSEMBLY_STYLE.cardGap,
    ...position(options),
  });
}

/** The number a stat unit promotes: the fact, or the label when no fact is set. */
export function statValue(unit: MaterialUnit): string {
  return unit.note ?? unit.title;
}

function statForm(unit: MaterialUnit, options: UnitOptions): TreeCard {
  const value = statValue(unit);
  const label = unit.note === undefined ? undefined : unit.title;
  const children: TreeNode[] = [...numberBadge(options, 'accent')];
  if (unit.icon !== undefined) children.push(icon(unit.icon, ASSEMBLY_STYLE.iconSize));
  children.push(text(value, 'display', { maxLines: ASSEMBLY_STYLE.statLines }));
  if (label !== undefined) {
    children.push(text(label, 'caption', { color: 'muted', maxLines: 2 }));
  }
  if (unit.meta !== undefined) {
    children.push(text(unit.meta, 'caption', { color: 'muted', maxLines: 1 }));
  }

  return card(children, {
    width: 'fill',
    fill: 'surface',
    radius: ASSEMBLY_STYLE.cardRadius,
    padding: ASSEMBLY_STYLE.cardPadding,
    gap: ASSEMBLY_STYLE.cardGap,
    ...position(options),
  });
}

function rowForm(unit: MaterialUnit, options: UnitOptions): TreeCard {
  const lead: TreeNode[] = [text(unit.title, 'body', { maxLines: 1 })];
  if (unit.meta !== undefined) {
    lead.push(text(unit.meta, 'caption', { color: 'muted', maxLines: 1 }));
  }

  const children: TreeNode[] = [
    ...numberBadge(options, 'accent'),
    stack(lead, { gap: ASSEMBLY_STYLE.cardGap, grow: 1 }),
  ];
  if (unit.note !== undefined) {
    children.push(text(unit.note, 'card', { maxLines: 1, align: 'end' }));
  }

  return card(children, {
    layout: 'row',
    width: 'fill',
    justify: 'between',
    align: 'center',
    fill: 'none',
    radius: 0,
    padding: ASSEMBLY_STYLE.rowPadding,
    gap: ASSEMBLY_STYLE.rowGap,
    ...position(options),
  });
}

function accentForm(unit: MaterialUnit, options: UnitOptions): TreeCard {
  const children: TreeNode[] = [...numberBadge(options, 'surface')];
  if (unit.icon !== undefined) children.push(icon(unit.icon, ASSEMBLY_STYLE.iconSize));
  children.push(text(unit.title, 'card', { color: 'accentInk', maxLines: 2 }));
  if (unit.note !== undefined) {
    children.push(text(unit.note, 'caption', { color: 'accentInk', maxLines: 2 }));
  }
  if (unit.meta !== undefined) {
    children.push(text(unit.meta, 'caption', { color: 'accentInk', maxLines: 1 }));
  }

  return card(children, {
    width: 'fill',
    fill: 'accent',
    radius: ASSEMBLY_STYLE.cardRadius,
    padding: ASSEMBLY_STYLE.cardPadding,
    gap: ASSEMBLY_STYLE.cardGap,
    ...position(options),
  });
}

export function renderUnit(
  form: UnitForm,
  unit: MaterialUnit,
  options: UnitOptions = {},
): TreeCard {
  switch (form) {
    case 'stat':
      return statForm(unit, options);
    case 'row':
      return rowForm(unit, options);
    case 'accent':
      return accentForm(unit, options);
    case 'entry':
      return entryForm(unit, options);
  }
}

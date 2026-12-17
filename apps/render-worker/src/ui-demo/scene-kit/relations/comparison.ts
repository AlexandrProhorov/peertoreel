import { z } from 'zod';
import { badge, bar, card, plot, row, stack, text } from '../frames/blocks.js';
import { factsOf } from '../tree/facts.js';
import type { TreeCard, TreePlot, TreeVariation, TreeNode } from '../tree/schema.js';
import { RELATION_UNIT, UNIT_STYLES, type UnitStyle } from '../tree/units.js';
import { FRAME_FITS } from './frame.js';
import type { RelationModule } from './relation.js';
import {
  COMPARISON_PRESETS,
  type ComparisonPreset,
  type ComparisonPresetId,
} from './style.js';

/**
 * `comparison` — N objects × M criteria.
 *
 * The data model is typed: a criterion declares its kind, unit and direction;
 * cells must match that kind; every object×criterion pair is present. Level 1
 * renders values as text (duel, table, pairwise, ranking, text delta). Bars,
 * a shared numeric scale and coordinate maps are later levels, but the data
 * already carries what they need.
 */

const idSchema = z
  .string()
  .min(1)
  .max(24)
  .regex(/^[a-z0-9-]+$/u, 'id must use lowercase latin letters, digits and dashes');

const labelSchema = z.string().min(1).max(24);
const noteSchema = z.string().min(1).max(40);
const unitSchema = z.string().min(1).max(12);

const directionSchema = z.enum(['higher', 'lower', 'neutral']);
const temporalDirectionSchema = z.enum(['earlier', 'later', 'neutral']);

export const comparisonObjectSchema = z.object({
  id: idSchema,
  label: labelSchema,
  note: noteSchema.optional(),
});

export const quantitativeCriterionSchema = z.object({
  id: idSchema,
  label: labelSchema,
  kind: z.literal('quantitative'),
  unit: unitSchema,
  direction: directionSchema,
});

export const ordinalCriterionSchema = z.object({
  id: idSchema,
  label: labelSchema,
  kind: z.literal('ordinal'),
  direction: directionSchema,
  /** Ordered levels: index is the order; equal values are ties. */
  levels: z.array(labelSchema).min(2).max(6),
});

export const categoricalCriterionSchema = z.object({
  id: idSchema,
  label: labelSchema,
  kind: z.literal('categorical'),
  categories: z.array(labelSchema).min(2).max(8),
});

export const booleanCriterionSchema = z.object({
  id: idSchema,
  label: labelSchema,
  kind: z.literal('boolean'),
});

export const temporalCriterionSchema = z.object({
  id: idSchema,
  label: labelSchema,
  kind: z.literal('temporal'),
  direction: temporalDirectionSchema,
});

export const comparisonCriterionSchema = z.discriminatedUnion('kind', [
  quantitativeCriterionSchema,
  ordinalCriterionSchema,
  categoricalCriterionSchema,
  booleanCriterionSchema,
  temporalCriterionSchema,
]);

export const comparisonCellSchema = z.object({
  objectId: idSchema,
  criterionId: idSchema,
  value: z.union([
    z.number().refine(Number.isFinite, 'number must be finite'),
    z.string().min(1).max(40),
    z.boolean(),
  ]),
});

export const comparisonReferenceSchema = z
  .object({
    criterionId: idSchema,
    objectId: idSchema.optional(),
    value: z.union([z.number().refine(Number.isFinite), z.string().min(1).max(40)]).optional(),
  })
  .refine(
    (reference) => (reference.objectId === undefined) !== (reference.value === undefined),
    { message: 'reference needs exactly one of objectId or value' },
  );

function valueIssue(
  criterion: z.infer<typeof comparisonCriterionSchema>,
  value: number | string | boolean,
): string | null {
  switch (criterion.kind) {
    case 'quantitative':
      return typeof value === 'number' && Number.isFinite(value)
        ? null
        : 'quantitative cell needs a finite number';
    case 'ordinal':
      return typeof value === 'string' && criterion.levels.includes(value)
        ? null
        : `ordinal cell needs one of ${criterion.levels.join(' / ')}`;
    case 'categorical':
      return typeof value === 'string' && criterion.categories.includes(value)
        ? null
        : `categorical cell needs one of ${criterion.categories.join(' / ')}`;
    case 'boolean':
      return typeof value === 'boolean' ? null : 'boolean cell needs true or false';
    case 'temporal':
      return typeof value === 'string' && !Number.isNaN(Date.parse(value))
        ? null
        : 'temporal cell needs an ISO date string';
  }
}

export const comparisonSlotsSchema = z
  .object({
    title: z.string().min(1).max(40).optional(),
    objects: z.array(comparisonObjectSchema).min(2).max(6),
    criteria: z.array(comparisonCriterionSchema).min(1).max(4),
    cells: z.array(comparisonCellSchema).min(1).max(24),
    /** One base per criterion for text deltas. */
    reference: z.array(comparisonReferenceSchema).max(4).optional(),
  })
  .superRefine((slots, context) => {
    const objectIds = new Set<string>();
    const objectById = new Map<string, (typeof slots.objects)[number]>();
    for (const object of slots.objects) {
      if (objectIds.has(object.id)) {
        context.addIssue({ code: 'custom', path: ['objects'], message: `duplicate object id ${object.id}` });
      }
      objectIds.add(object.id);
      objectById.set(object.id, object);
    }

    const criterionIds = new Set<string>();
    const criterionById = new Map<string, (typeof slots.criteria)[number]>();
    for (const criterion of slots.criteria) {
      if (criterionIds.has(criterion.id)) {
        context.addIssue({
          code: 'custom',
          path: ['criteria'],
          message: `duplicate criterion id ${criterion.id}`,
        });
      }
      criterionIds.add(criterion.id);
      criterionById.set(criterion.id, criterion);
    }

    const seenPairs = new Set<string>();
    for (const [index, cell] of slots.cells.entries()) {
      const criterion = criterionById.get(cell.criterionId);
      if (!objectById.has(cell.objectId)) {
        context.addIssue({
          code: 'custom',
          path: ['cells', index, 'objectId'],
          message: `unknown object ${cell.objectId}`,
        });
      }
      if (criterion === undefined) {
        context.addIssue({
          code: 'custom',
          path: ['cells', index, 'criterionId'],
          message: `unknown criterion ${cell.criterionId}`,
        });
        continue;
      }
      const pair = `${cell.objectId}::${cell.criterionId}`;
      if (seenPairs.has(pair)) {
        context.addIssue({
          code: 'custom',
          path: ['cells', index],
          message: `duplicate cell for ${pair}`,
        });
      }
      seenPairs.add(pair);

      const issue = valueIssue(criterion, cell.value);
      if (issue !== null) {
        context.addIssue({
          code: 'custom',
          path: ['cells', index, 'value'],
          message: `${cell.objectId}/${cell.criterionId}: ${issue}`,
        });
      }
    }

    for (const object of slots.objects) {
      for (const criterion of slots.criteria) {
        if (!seenPairs.has(`${object.id}::${criterion.id}`)) {
          context.addIssue({
            code: 'custom',
            path: ['cells'],
            message: `missing cell for ${object.id}/${criterion.id}`,
          });
        }
      }
    }

    const referenced = new Set<string>();
    for (const [index, reference] of (slots.reference ?? []).entries()) {
      const criterion = criterionById.get(reference.criterionId);
      if (criterion === undefined) {
        context.addIssue({
          code: 'custom',
          path: ['reference', index, 'criterionId'],
          message: `unknown criterion ${reference.criterionId}`,
        });
        continue;
      }
      if (referenced.has(reference.criterionId)) {
        context.addIssue({
          code: 'custom',
          path: ['reference', index],
          message: `duplicate reference for criterion ${reference.criterionId}`,
        });
      }
      referenced.add(reference.criterionId);

      if (criterion.kind !== 'quantitative' && criterion.kind !== 'temporal') {
        context.addIssue({
          code: 'custom',
          path: ['reference', index],
          message: `criterion ${criterion.id} cannot have a reference (${criterion.kind})`,
        });
      }
      if (reference.objectId !== undefined && !objectById.has(reference.objectId)) {
        context.addIssue({
          code: 'custom',
          path: ['reference', index, 'objectId'],
          message: `unknown object ${reference.objectId}`,
        });
      }
      if (reference.value !== undefined) {
        if (criterion.kind === 'quantitative' && typeof reference.value !== 'number') {
          context.addIssue({
            code: 'custom',
            path: ['reference', index, 'value'],
            message: 'quantitative reference needs a number',
          });
        }
        if (
          criterion.kind === 'temporal' &&
          (typeof reference.value !== 'string' || Number.isNaN(Date.parse(reference.value)))
        ) {
          context.addIssue({
            code: 'custom',
            path: ['reference', index, 'value'],
            message: 'temporal reference needs an ISO date string',
          });
        }
      }
    }
  });

export type ComparisonSlots = z.infer<typeof comparisonSlotsSchema>;
export type ComparisonObject = ComparisonSlots['objects'][number];
export type ComparisonCriterion = ComparisonSlots['criteria'][number];
export type ComparisonCell = ComparisonSlots['cells'][number];

export const COMPARISON_VIEWS = ['duel', 'table', 'pairwise', 'ranking', 'tradeoff'] as const;
export const COMPARISON_ORIENTATIONS = ['objects-rows', 'criteria-rows'] as const;

/**
 * Declared capacities: a table keeps a readable header at four columns total
 * (label + three value columns); a ranking row stays one line for four objects;
 * a trade-off plot stays legible with six points.
 */
export const COMPARISON_CAPACITY = {
  tableValueColumns: 3,
  rankingObjects: 4,
  tradeoffPoints: 6,
} as const;

export const comparisonCompositionSchema = z.object({
  view: z.enum(COMPARISON_VIEWS).default('table'),
  orientation: z.enum(COMPARISON_ORIENTATIONS).default('objects-rows'),
  /** `bar` encodes quantitative values by length on a shared per-criterion scale. */
  valueEncoding: z.enum(['text', 'bar']).default('text'),
  /** Ranking basis; required when more than one criterion is present. */
  rankBy: z.string().min(1).max(24).optional(),
  /** Trade-off axes; both are required when more than two quantitative criteria exist. */
  xBy: z.string().min(1).max(24).optional(),
  yBy: z.string().min(1).max(24).optional(),
  /** `mid` draws threshold lines at the middle of both ranges. */
  quadrants: z.enum(['none', 'mid']).default('none'),
});

export type ComparisonComposition = z.infer<typeof comparisonCompositionSchema>;

export interface ComparisonIssue {
  readonly code: 'incompatible' | 'capacity' | 'missing';
  readonly message: string;
}

export class ComparisonCompositionError extends Error {
  readonly issues: readonly ComparisonIssue[];

  constructor(issues: readonly ComparisonIssue[]) {
    super(issues.map((issue) => issue.message).join('; '));
    this.name = 'ComparisonCompositionError';
    this.issues = issues;
  }
}

type RankableCriterion = Extract<
  ComparisonCriterion,
  { kind: 'quantitative' | 'ordinal' | 'temporal' }
>;

type QuantitativeCriterion = Extract<ComparisonCriterion, { kind: 'quantitative' }>;

function quantitativeCriteria(slots: ComparisonSlots): QuantitativeCriterion[] {
  return slots.criteria.filter(
    (criterion): criterion is QuantitativeCriterion => criterion.kind === 'quantitative',
  );
}

function isRankable(criterion: ComparisonCriterion): criterion is RankableCriterion {
  return (
    (criterion.kind === 'quantitative' ||
      criterion.kind === 'ordinal' ||
      criterion.kind === 'temporal') &&
    criterion.direction !== 'neutral'
  );
}

export function validateComparisonComposition(
  slots: ComparisonSlots,
  input: Partial<ComparisonComposition>,
): ComparisonIssue[] {
  const composition = comparisonCompositionSchema.parse(input);
  const issues: ComparisonIssue[] = [];

  if (composition.view === 'duel' || composition.view === 'pairwise') {
    if (slots.objects.length !== 2 || slots.criteria.length !== 1) {
      issues.push({
        code: 'capacity',
        message: `a ${composition.view} needs exactly 2 objects × 1 criterion`,
      });
    }
  }

  if (composition.view === 'table') {
    const columns =
      composition.orientation === 'objects-rows' ? slots.criteria.length : slots.objects.length;
    if (columns > COMPARISON_CAPACITY.tableValueColumns) {
      issues.push({
        code: 'capacity',
        message: `table supports at most ${String(COMPARISON_CAPACITY.tableValueColumns)} value columns, got ${String(columns)}; switch orientation or drop a criterion`,
      });
    }
  }

  if (composition.view === 'ranking' && slots.objects.length > COMPARISON_CAPACITY.rankingObjects) {
    issues.push({
      code: 'capacity',
      message: `ranking supports at most ${String(COMPARISON_CAPACITY.rankingObjects)} objects, got ${String(slots.objects.length)}`,
    });
  }

  if (composition.view === 'ranking') {
    const criterion =
      composition.rankBy === undefined
        ? slots.criteria.length === 1
          ? slots.criteria[0]
          : undefined
        : slots.criteria.find((entry) => entry.id === composition.rankBy);

    if (criterion === undefined) {
      issues.push({
        code: 'missing',
        message: 'ranking needs rankBy when there is more than one criterion',
      });
    } else if (!isRankable(criterion)) {
      issues.push({
        code: 'incompatible',
        message: `criterion ${criterion.id} cannot be ranked: kind ${criterion.kind}`,
      });
    } else if (composition.valueEncoding === 'bar' && criterion.kind !== 'quantitative') {
      issues.push({
        code: 'incompatible',
        message: 'bars need a quantitative ranking basis',
      });
    }
  }

  if (composition.valueEncoding === 'bar') {
    const quantitative = quantitativeCriteria(slots);
    if (quantitative.length === 0) {
      issues.push({
        code: 'incompatible',
        message: 'bar encoding needs at least one quantitative criterion',
      });
    }
  }

  if (composition.view === 'tradeoff') {
    const quantitative = quantitativeCriteria(slots);
    const hasX = composition.xBy !== undefined;
    const hasY = composition.yBy !== undefined;

    if (quantitative.length < 2) {
      issues.push({
        code: 'incompatible',
        message: 'a trade-off map needs two quantitative criteria',
      });
    } else if (hasX !== hasY) {
      issues.push({
        code: 'missing',
        message: 'tradeoff needs both xBy and yBy',
      });
    } else if (!hasX && !hasY && quantitative.length > 2) {
      issues.push({
        code: 'missing',
        message: 'tradeoff needs xBy and yBy when there are more than two quantitative criteria',
      });
    } else if (hasX && hasY) {
      const x = slots.criteria.find((criterion) => criterion.id === composition.xBy);
      const y = slots.criteria.find((criterion) => criterion.id === composition.yBy);

      if (x === undefined || x.kind !== 'quantitative') {
        issues.push({ code: 'incompatible', message: 'tradeoff xBy needs a quantitative criterion' });
      }
      if (y === undefined || y.kind !== 'quantitative') {
        issues.push({ code: 'incompatible', message: 'tradeoff yBy needs a quantitative criterion' });
      }
      if (x !== undefined && y !== undefined && x.id === y.id) {
        issues.push({ code: 'incompatible', message: 'tradeoff axes must be different criteria' });
      }
    }
  }

  return issues;
}

function cellOf(
  slots: ComparisonSlots,
  objectId: string,
  criterionId: string,
): number | string | boolean {
  const cell = slots.cells.find(
    (entry) => entry.objectId === objectId && entry.criterionId === criterionId,
  );
  if (cell === undefined) throw new Error(`missing cell ${objectId}/${criterionId}`);
  return cell.value;
}

function formatNumber(value: number, unit: string): string {
  return `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 10 }).format(value)} ${unit}`;
}

function formatValue(criterion: ComparisonCriterion, value: number | string | boolean): string {
  switch (criterion.kind) {
    case 'quantitative':
      return formatNumber(value as number, criterion.unit);
    case 'ordinal':
    case 'categorical':
      return String(value);
    case 'boolean':
      return value === true ? 'да' : 'нет';
    case 'temporal':
      return new Intl.DateTimeFormat('ru-RU', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(new Date(value as string));
  }
}

function referenceValue(slots: ComparisonSlots, criterionId: string): number | string | null {
  const reference = slots.reference?.find((entry) => entry.criterionId === criterionId);
  if (reference === undefined) return null;
  if (reference.objectId !== undefined) {
    const value = cellOf(slots, reference.objectId, criterionId);
    return typeof value === 'number' || typeof value === 'string' ? value : null;
  }
  return reference.value ?? null;
}

function deltaFor(
  slots: ComparisonSlots,
  criterion: ComparisonCriterion,
  value: number | string | boolean,
): string | null {
  const reference = referenceValue(slots, criterion.id);
  if (reference === null) return null;

  if (criterion.kind === 'quantitative' && typeof value === 'number' && typeof reference === 'number') {
    const delta = value - reference;
    const sign = delta > 0 ? '+' : delta < 0 ? '−' : '±';
    return `${sign}${formatNumber(Math.abs(delta), criterion.unit)}`;
  }

  if (criterion.kind === 'temporal' && typeof value === 'string' && typeof reference === 'string') {
    const days = Math.round((Date.parse(value) - Date.parse(reference)) / 86_400_000);
    const sign = days > 0 ? '+' : days < 0 ? '−' : '±';
    return `${sign}${String(Math.abs(days))} дн.`;
  }

  return null;
}

interface ValueVisual {
  readonly encoding: 'text' | 'bar';
  readonly range?: { readonly min: number; readonly max: number };
  readonly referenceRatio?: number;
}

function barRatio(value: number, min: number, max: number): number {
  if (max === min) return 0.5;
  return Math.min(1, Math.max(0, (value - min) / (max - min)));
}

function quantitativeRange(
  slots: ComparisonSlots,
  criterion: ComparisonCriterion & { kind: 'quantitative' },
): { min: number; max: number } {
  const values = slots.objects.map(
    (object) => cellOf(slots, object.id, criterion.id) as number,
  );
  const reference = referenceValue(slots, criterion.id);
  if (typeof reference === 'number') values.push(reference);

  return { min: Math.min(...values), max: Math.max(...values) };
}

function visualFor(
  slots: ComparisonSlots,
  criterion: ComparisonCriterion,
  encoding: 'text' | 'bar',
): ValueVisual {
  if (encoding !== 'bar' || criterion.kind !== 'quantitative') {
    return { encoding: 'text' };
  }

  const range = quantitativeRange(slots, criterion);
  const reference = referenceValue(slots, criterion.id);

  return {
    encoding: 'bar',
    range,
    ...(typeof reference === 'number'
      ? { referenceRatio: barRatio(reference, range.min, range.max) }
      : {}),
  };
}

function rankValue(criterion: ComparisonCriterion, value: number | string | boolean): number {
  switch (criterion.kind) {
    case 'quantitative':
      return value as number;
    case 'ordinal':
      return criterion.levels.indexOf(String(value));
    case 'temporal':
      return Date.parse(String(value));
    default:
      return Number.NaN;
  }
}

function relationBetween(
  criterion: ComparisonCriterion,
  left: number | string | boolean,
  right: number | string | boolean,
): string {
  if (
    criterion.kind === 'quantitative' ||
    criterion.kind === 'ordinal' ||
    criterion.kind === 'temporal'
  ) {
    const a = rankValue(criterion, left);
    const b = rankValue(criterion, right);
    if (a < b) return '<';
    if (a > b) return '>';
    return '=';
  }

  return left === right ? '=' : '≠';
}

export interface ComparisonStyle extends ComparisonPreset {
  readonly unit: UnitStyle;
}

function objectCard(
  object: ComparisonObject,
  order: number,
  preset: ComparisonStyle,
  width: 'fit' | 'fill' = 'fill',
  maxWidth?: number,
): TreeCard {
  const children: TreeNode[] = [text(object.label, preset.unit.label, { maxLines: 3 })];
  if (object.note !== undefined) {
    children.push(text(object.note, preset.unit.note, { color: 'muted', maxLines: 1 }));
  }

  return card(children, {
    role: 'object',
    order,
    width,
    ...(maxWidth === undefined ? {} : { maxWidth }),
    fill: preset.headerPlate ? 'surface' : 'none',
    padding: preset.objectPadding,
    gap: preset.objectGap,
  });
}

function criterionCard(
  criterion: ComparisonCriterion,
  order: number,
  preset: ComparisonStyle,
  visual?: ValueVisual,
): TreeCard {
  const children: TreeNode[] = [
    text(criterion.label, preset.unit.note, { color: 'muted', maxLines: 2 }),
  ];
  if (visual?.range !== undefined && criterion.kind === 'quantitative') {
    children.push(
      text(
        `${formatNumber(visual.range.min, criterion.unit)} – ${formatNumber(visual.range.max, criterion.unit)}`,
        preset.unit.note,
        { color: 'muted', maxLines: 2 },
      ),
    );
  }

  return card(children, {
    role: 'criterion',
    order,
    width: 'fill',
    fill: preset.headerPlate ? 'surface' : 'none',
    padding: preset.objectPadding,
    gap: preset.objectGap,
  });
}

function cornerCell(label: string, preset: ComparisonStyle): TreeCard {
  return card([text(label, preset.unit.note, { color: 'muted', maxLines: 1 })], {
    width: 'fill',
    fill: preset.headerPlate ? 'surface' : 'none',
    padding: preset.objectPadding,
  });
}

function cellCard(
  criterion: ComparisonCriterion,
  value: number | string | boolean,
  delta: string | null,
  visual: ValueVisual,
  preset: ComparisonStyle,
): TreeCard {
  const children: TreeNode[] = [text(formatValue(criterion, value), preset.unit.body, { maxLines: 3 })];
  if (visual.encoding === 'bar' && visual.range !== undefined && criterion.kind === 'quantitative') {
    children.push(
      bar({
        ratio: barRatio(value as number, visual.range.min, visual.range.max),
        ...(visual.referenceRatio === undefined
          ? {}
          : { referenceRatio: visual.referenceRatio }),
      }),
    );
  }
  if (delta !== null) {
    children.push(text(delta, preset.unit.note, { color: 'muted', maxLines: 1 }));
  }

  return card(children, {
    role: 'cell',
    width: 'fill',
    fill: preset.plate ? 'surface' : 'none',
    paddingY: preset.unit.padding,
    paddingX: preset.cellPadding * 2,
    radius: preset.cellRadius,
    gap: preset.unit.rowGap,
  });
}

function tableRow(children: readonly TreeNode[], preset: ComparisonStyle): TreeNode {
  return row([...children], { gap: preset.unit.rowGap, align: 'stretch' });
}

const frameTitle = (label: string, preset: ComparisonStyle): TreeNode =>
  text(label, preset.unit.title, { color: 'ink', align: 'left', maxLines: 2, role: 'title' });

function composeTable(
  slots: ComparisonSlots,
  orientation: (typeof COMPARISON_ORIENTATIONS)[number],
  encoding: 'text' | 'bar',
  preset: ComparisonStyle,
): TreeNode {
  const visuals = new Map(
    slots.criteria.map((criterion) => [criterion.id, visualFor(slots, criterion, encoding)]),
  );
  const visualOf = (criterion: ComparisonCriterion): ValueVisual =>
    visuals.get(criterion.id) ?? { encoding: 'text' };

  const header =
    orientation === 'objects-rows'
      ? tableRow(
          [
            cornerCell('Критерий', preset),
            ...slots.criteria.map((criterion, index) =>
              criterionCard(criterion, index, preset, visualOf(criterion)),
            ),
          ],
          preset,
        )
      : tableRow(
          [
            cornerCell('Объект', preset),
            ...slots.objects.map((object, index) => objectCard(object, index, preset)),
          ],
          preset,
        );

  const rows =
    orientation === 'objects-rows'
      ? slots.objects.map((object, index) =>
          tableRow(
            [
              objectCard(object, index, preset),
              ...slots.criteria.map((criterion) =>
                cellCard(
                  criterion,
                  cellOf(slots, object.id, criterion.id),
                  deltaFor(slots, criterion, cellOf(slots, object.id, criterion.id)),
                  visualOf(criterion),
                  preset,
                ),
              ),
            ],
            preset,
          ),
        )
      : slots.criteria.map((criterion, index) =>
          tableRow(
            [
              criterionCard(criterion, index, preset, visualOf(criterion)),
              ...slots.objects.map((object) =>
                cellCard(
                  criterion,
                  cellOf(slots, object.id, criterion.id),
                  deltaFor(slots, criterion, cellOf(slots, object.id, criterion.id)),
                  visualOf(criterion),
                  preset,
                ),
              ),
            ],
            preset,
          ),
        );

  return stack(
    slots.title === undefined
      ? [header, ...rows]
      : [frameTitle(slots.title, preset), header, ...rows],
    { width: 'fill', padding: preset.framePadding, gap: preset.unit.rowGap },
  );
}

function composeDuel(
  slots: ComparisonSlots,
  encoding: 'text' | 'bar',
  preset: ComparisonStyle,
): TreeNode {
  const criterion = slots.criteria[0];
  if (criterion === undefined) throw new Error('duel needs a criterion');
  const visual = visualFor(slots, criterion, encoding);

  const columns = slots.objects.map((object, index) =>
    stack(
      [
        objectCard(object, index, preset),
        cellCard(
          criterion,
          cellOf(slots, object.id, criterion.id),
          deltaFor(slots, criterion, cellOf(slots, object.id, criterion.id)),
          visual,
          preset,
        ),
      ],
      { gap: preset.rowGap, grow: 1 },
    ),
  );

  return stack(
    [
      ...(slots.title === undefined ? [] : [frameTitle(slots.title, preset)]),
      criterionCard(criterion, 0, preset, visual),
      row(columns, { gap: preset.splitGap, align: 'stretch' }),
    ],
    { grow: 1, width: 'fill', padding: preset.framePadding, gap: preset.groupGap },
  );
}

function composePairwise(
  slots: ComparisonSlots,
  encoding: 'text' | 'bar',
  preset: ComparisonStyle,
): TreeNode {
  const criterion = slots.criteria[0];
  if (criterion === undefined) throw new Error('pairwise needs a criterion');

  const objects = slots.objects;
  const [first, second] = objects;
  if (first === undefined || second === undefined) throw new Error('pairwise needs two objects');
  const visual = visualFor(slots, criterion, encoding);

  const column = (object: ComparisonObject, index: number): TreeNode =>
    stack(
      [
        objectCard(object, index, preset),
        cellCard(
          criterion,
          cellOf(slots, object.id, criterion.id),
          deltaFor(slots, criterion, cellOf(slots, object.id, criterion.id)),
          visual,
          preset,
        ),
      ],
      { gap: preset.rowGap, grow: 1 },
    );

  return stack(
    [
      ...(slots.title === undefined ? [] : [frameTitle(slots.title, preset)]),
      criterionCard(criterion, 0, preset, visual),
      row(
        [
          column(first, 0),
          badge(
            relationBetween(
              criterion,
              cellOf(slots, first.id, criterion.id),
              cellOf(slots, second.id, criterion.id),
            ),
            'accent',
          ),
          column(second, 1),
        ],
        { gap: preset.groupGap, align: 'center' },
      ),
    ],
    { grow: 1, width: 'fill', padding: preset.framePadding, gap: preset.groupGap },
  );
}

function composeRanking(
  slots: ComparisonSlots,
  rankBy: string | undefined,
  encoding: 'text' | 'bar',
  preset: ComparisonStyle,
): TreeNode {
  const criterion =
    rankBy === undefined
      ? slots.criteria.length === 1
        ? slots.criteria[0]
        : undefined
      : slots.criteria.find((entry) => entry.id === rankBy);

  if (criterion === undefined || !isRankable(criterion)) {
    throw new Error('ranking needs a rankable criterion');
  }
  const visual = visualFor(slots, criterion, encoding);

  const sorted = slots.objects
    .map((object, index) => ({
      object,
      index,
      value: cellOf(slots, object.id, criterion.id),
      rankValue: rankValue(criterion, cellOf(slots, object.id, criterion.id)),
    }))
    .sort((left, right) => {
      const comparison = left.rankValue - right.rankValue;
      if (comparison !== 0) {
        return criterion.direction === 'higher' || criterion.direction === 'later'
          ? -comparison
          : comparison;
      }
      return left.index - right.index;
    });

  let previous: number | undefined;
  let rank = 0;

  const rows = sorted.map((entry, index) => {
    if (previous === undefined || entry.rankValue !== previous) rank = index + 1;
    previous = entry.rankValue;

    return tableRow(
      [
        badge(String(rank), 'accent'),
        objectCard(entry.object, index, preset, 'fill', 25),
        cellCard(criterion, entry.value, deltaFor(slots, criterion, entry.value), visual, preset),
      ],
      preset,
    );
  });

  return stack(
    [
      ...(slots.title === undefined ? [] : [frameTitle(slots.title, preset)]),
      criterionCard(criterion, 0, preset, visual),
      ...rows,
    ],
    { grow: 1, width: 'fill', padding: preset.framePadding, gap: preset.rowGap },
  );
}

function resolveTradeoffAxes(
  slots: ComparisonSlots,
  composition: ComparisonComposition,
): { readonly x: QuantitativeCriterion; readonly y: QuantitativeCriterion } {
  const quantitative = quantitativeCriteria(slots);
  const x =
    composition.xBy === undefined
      ? quantitative[0]
      : slots.criteria.find((criterion) => criterion.id === composition.xBy);
  const y =
    composition.yBy === undefined
      ? quantitative[1]
      : slots.criteria.find((criterion) => criterion.id === composition.yBy);

  if (
    x === undefined ||
    y === undefined ||
    x.kind !== 'quantitative' ||
    y.kind !== 'quantitative' ||
    x.id === y.id
  ) {
    throw new Error('tradeoff needs two different quantitative criteria');
  }

  return { x, y };
}

function composeTradeoff(
  slots: ComparisonSlots,
  composition: ComparisonComposition,
  preset: ComparisonStyle,
): TreeNode {
  const { x, y } = resolveTradeoffAxes(slots, composition);
  const xRange = quantitativeRange(slots, x);
  const yRange = quantitativeRange(slots, y);
  const points = slots.objects.map((object) => ({
    id: object.id,
    label: object.label,
    x: cellOf(slots, object.id, x.id) as number,
    y: cellOf(slots, object.id, y.id) as number,
  }));

  return stack(
    [
      ...(slots.title === undefined ? [] : [frameTitle(slots.title, preset)]),
      plot({
        x: { label: x.label, min: xRange.min, max: xRange.max, unit: x.unit },
        y: { label: y.label, min: yRange.min, max: yRange.max, unit: y.unit },
        points,
        ...(composition.quadrants === 'mid' ? { quadrants: { x: 0.5, y: 0.5 } } : {}),
      }),
    ],
    { grow: 1, width: 'fill', padding: preset.framePadding, gap: preset.splitGap },
  );
}

export interface BuiltComparison {
  readonly tree: TreeNode;
  readonly composition: ComparisonComposition;
  readonly preset: ComparisonPresetId;
}

export function composeComparison(
  slots: ComparisonSlots,
  input: Partial<ComparisonComposition> = {},
  presetId: ComparisonPresetId = 'plate',
  unit: UnitStyle = UNIT_STYLES[RELATION_UNIT],
): BuiltComparison {
  const composition = comparisonCompositionSchema.parse(input);
  const issues = validateComparisonComposition(slots, composition);
  if (issues.length > 0) throw new ComparisonCompositionError(issues);

  const preset: ComparisonStyle = { ...COMPARISON_PRESETS[presetId], unit };

  const tree =
    composition.view === 'duel'
      ? composeDuel(slots, composition.valueEncoding, preset)
      : composition.view === 'pairwise'
        ? composePairwise(slots, composition.valueEncoding, preset)
        : composition.view === 'ranking'
          ? composeRanking(slots, composition.rankBy, composition.valueEncoding, preset)
          : composition.view === 'tradeoff'
            ? composeTradeoff(slots, composition, preset)
            : composeTable(slots, composition.orientation, composition.valueEncoding, preset);

  return { tree, composition, preset: presetId };
}

function collectPlots(node: TreeNode, found: TreePlot[]): void {
  if (node.type === 'plot') {
    found.push(node);
    return;
  }
  if ('children' in node) {
    for (const child of node.children) collectPlots(child, found);
  }
}

export function comparisonContract(tree: TreeNode, _variation: TreeVariation = {}): string[] {
  const plots: TreePlot[] = [];
  collectPlots(tree, plots);
  if (plots.length > 0) {
    const issues: string[] = [];
    if (plots.length !== 1) issues.push(`comparison needs one plot, got ${String(plots.length)}`);
    const plot = plots[0];
    if (plot !== undefined) {
      if (
        plot.points.length < 2 ||
        plot.points.length > COMPARISON_CAPACITY.tradeoffPoints
      ) {
        issues.push(
          `a trade-off plot needs 2–${String(COMPARISON_CAPACITY.tradeoffPoints)} points, got ${String(plot.points.length)}`,
        );
      }
      if (new Set(plot.points.map((point) => point.id)).size !== plot.points.length) {
        issues.push('trade-off points need unique ids');
      }
      for (const point of plot.points) {
        if (point.label.length === 0) issues.push('every trade-off point needs a label');
      }
      if (plot.x.label.length === 0 || plot.y.label.length === 0) {
        issues.push('trade-off axes need labels');
      }
    }
    return issues;
  }

  const facts = factsOf(tree);
  const issues: string[] = [];
  const objects = facts.cards.filter((entry) => entry.role === 'object');
  const criteria = facts.cards.filter((entry) => entry.role === 'criterion');
  const cells = facts.cards.filter((entry) => entry.role === 'cell');

  if (objects.length < 2) issues.push(`comparison needs at least two objects, got ${String(objects.length)}`);
  if (criteria.length < 1) issues.push('comparison needs at least one criterion');
  if (cells.length !== objects.length * criteria.length) {
    issues.push(
      `comparison needs ${String(objects.length * criteria.length)} cells, got ${String(cells.length)}`,
    );
  }

  for (const object of objects) {
    if (object.texts === 0) issues.push('every object needs a label');
  }
  for (const criterion of criteria) {
    if (criterion.texts === 0) issues.push('every criterion needs a label');
  }
  for (const cell of cells) {
    if (cell.texts === 0) issues.push('every cell needs a value');
  }

  const checkOrder = (cards: typeof objects, label: string): void => {
    const orders = cards.map((entry) => entry.order);
    if (orders.some((order) => order === undefined)) {
      issues.push(`${label} must declare their order`);
    } else if (orders.some((order, index) => order !== index)) {
      issues.push(`${label} must be ordered 0..n-1, got ${orders.map(String).join(', ')}`);
    }
  };

  checkOrder(objects, 'comparison objects');
  checkOrder(criteria, 'comparison criteria');

  return issues;
}

const twoByOne = { minUnits: 2, maxUnits: 2 } as const;
const tableCapacity = { minUnits: 2, maxUnits: 12 } as const;
const rankingCapacity = { minUnits: 2, maxUnits: 4 } as const;

export const comparison: RelationModule<ComparisonSlots> = {
  slots: comparisonSlotsSchema,
  contract: comparisonContract,
  variants: {
    duel: {
      compose: (slots, _variation, unit) => composeComparison(slots, { view: 'duel' }, 'plate', unit).tree,
      capacity: twoByOne,
      fit: FRAME_FITS.dense,
    },
    table: {
      compose: (slots, _variation, unit) =>
        composeComparison(slots, { view: 'table', orientation: 'objects-rows' }, 'plate', unit).tree,
      capacity: tableCapacity,
      fit: FRAME_FITS.dense,
    },
    tableByCriteria: {
      compose: (slots, _variation, unit) =>
        composeComparison(slots, { view: 'table', orientation: 'criteria-rows' }, 'plate', unit).tree,
      capacity: tableCapacity,
      fit: FRAME_FITS.dense,
    },
    bars: {
      compose: (slots, _variation, unit) =>
        composeComparison(
          slots,
          { view: 'table', orientation: 'criteria-rows', valueEncoding: 'bar' },
          'plate',
          unit,
        ).tree,
      capacity: tableCapacity,
      fit: FRAME_FITS.dense,
    },
    pairwise: {
      compose: (slots, _variation, unit) =>
        composeComparison(slots, { view: 'pairwise' }, 'plate', unit).tree,
      capacity: twoByOne,
      fit: FRAME_FITS.dense,
    },
    ranking: {
      compose: (slots, _variation, unit) =>
        composeComparison(slots, { view: 'ranking' }, 'plate', unit).tree,
      capacity: rankingCapacity,
      fit: FRAME_FITS.dense,
    },
    tradeoff: {
      compose: (slots, _variation, unit) =>
        composeComparison(slots, { view: 'tradeoff' }, 'plate', unit).tree,
      capacity: rankingCapacity,
      fit: FRAME_FITS.panel,
    },
  },
};

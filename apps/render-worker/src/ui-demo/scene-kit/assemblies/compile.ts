import { stack, text, title as blockTitle } from '../frames/blocks.js';
import { composeFlow } from '../forms/composition.js';
import type { TreeNode } from '../tree/schema.js';
import { assemblyKey, assemblySpecSchema, type AssemblySpec } from './assembly.js';
import { renderUnit, statValue, type UnitForm } from './unit-forms.js';
import {
  MATERIALS,
  countsLabel,
  type MaterialDefinition,
  type MaterialName,
  type MaterialSlots,
  type MaterialUnit,
} from './material.js';
import { ASSEMBLY_STYLE } from './style.js';

/**
 * The single assembly compiler.
 *
 * It reads a record written by a model or by code, checks the record against the
 * material, builds one unit form per unit and one flow, then the frame. There is no
 * branch on an assembly name and no function per form: a new shape is a new
 * record, and it compiles without touching this file.
 */

export type AssemblyIssueCode = 'schema' | 'capacity' | 'incompatible' | 'missing' | 'contract';

export interface AssemblyIssue {
  readonly code: AssemblyIssueCode;
  readonly message: string;
}

export class AssemblySpecError extends Error {
  readonly issues: readonly AssemblyIssue[];

  constructor(issues: readonly AssemblyIssue[]) {
    super(issues.map((issue) => issue.message).join('; '));
    this.name = 'AssemblySpecError';
    this.issues = issues;
  }
}

export interface AssemblyPlan {
  readonly spec: AssemblySpec | null;
  readonly issues: string[];
}

export interface BuiltAssembly {
  readonly tree: TreeNode;
  /** The body without the frame: what a portal hosts as an object. */
  readonly body: TreeNode;
  readonly key: string;
  readonly material: MaterialName;
  readonly count: number;
}

const ORIENTATION_CAPACITY = {
  vertical: { min: 2, max: 8 },
  horizontal: { min: 2, max: 3 },
  grid: { min: 2, max: 6 },
} as const;

const STAT_LIMIT = 24;

function schemaIssues(error: {
  readonly issues: ReadonlyArray<{ readonly path: PropertyKey[]; readonly message: string }>;
}): AssemblyIssue[] {
  return error.issues.slice(0, 8).map((issue) => ({
    code: 'schema',
    message: `${issue.path.map(String).join('.') || '$'}: ${issue.message}`,
  }));
}

function formAt(spec: AssemblySpec, index: number): UnitForm {
  return index === spec.focal.index ? spec.focal.form : spec.defaultForm;
}

function checkShape(
  spec: AssemblySpec,
  material: MaterialDefinition,
  units: readonly MaterialUnit[],
): AssemblyIssue[] {
  const issues: AssemblyIssue[] = [];
  const count = units.length;

  if (!material.counts.includes(count)) {
    issues.push({
      code: 'capacity',
      message: `a ${material.name} material holds ${countsLabel(material.counts)} units, got ${String(count)}`,
    });
  }

  const capacity = ORIENTATION_CAPACITY[spec.orientation];
  if (count < capacity.min || count > capacity.max) {
    issues.push({
      code: 'capacity',
      message: `a ${spec.orientation} composition holds ${String(capacity.min)}–${String(capacity.max)} units, got ${String(count)}`,
    });
  }

  if (spec.orientation === 'grid') {
    if (spec.columns === undefined) {
      issues.push({ code: 'missing', message: 'a grid assembly needs columns 2–3' });
    } else if (count % spec.columns !== 0) {
      issues.push({
        code: 'incompatible',
        message: 'a grid must fill its rows: columns must divide the unit count',
      });
    }
    if (spec.connection !== 'none') {
      issues.push({ code: 'incompatible', message: 'a grid assembly has no connector' });
    }
    if (spec.distribution !== 'start') {
      issues.push({
        code: 'incompatible',
        message: 'a grid assembly is always distributed from the start',
      });
    }
  } else if (spec.columns !== undefined) {
    issues.push({
      code: 'incompatible',
      message: 'columns are only used by a grid assembly',
    });
  }

  if (spec.orientation === 'horizontal' && spec.connection !== 'none') {
    issues.push({
      code: 'incompatible',
      message: `a horizontal assembly has no ${spec.connection} connector`,
    });
  }

  if (material.reading === 'ordered' && spec.orientation !== 'vertical') {
    issues.push({
      code: 'incompatible',
      message: 'an ordered material reads vertically',
    });
  }

  if (spec.numbered === true && material.name !== 'sequence') {
    issues.push({
      code: 'incompatible',
      message: 'only an ordered material numbers its units',
    });
  }

  if (spec.focal.index >= count) {
    issues.push({
      code: 'capacity',
      message: `focal index ${String(spec.focal.index)} is outside ${String(count)} units`,
    });
  }

  if (spec.focal.form === spec.defaultForm) {
    issues.push({
      code: 'incompatible',
      message: 'the focal unit form must differ from the default unit form',
    });
  }

  if (spec.defaultForm === 'row' && spec.orientation !== 'vertical') {
    issues.push({
      code: 'incompatible',
      message: 'a row unit form needs a vertical composition',
    });
  }

  if (spec.defaultForm === 'row') {
    const missing = units
      .filter((unit) => unit.note === undefined)
      .map((unit) => unit.title);
    if (missing.length > 0) {
      issues.push({
        code: 'missing',
        message: `a row unit form needs a value on every unit (missing: ${missing.join(', ')})`,
      });
    }
  }

  for (const [index, unit] of units.entries()) {
    if (formAt(spec, index) !== 'stat') continue;
    const value = statValue(unit);
    if (!/\d/u.test(value)) {
      issues.push({
        code: 'incompatible',
        message: `a stat value needs a number, got "${value}"`,
      });
    }
    if (value.length > STAT_LIMIT) {
      issues.push({
        code: 'capacity',
        message: `a stat value is limited to ${String(STAT_LIMIT)} characters, got ${String(value.length)} ("${value}")`,
      });
    }
  }

  return issues;
}

function buildBody(
  spec: AssemblySpec,
  material: MaterialDefinition,
  units: readonly MaterialUnit[],
): TreeNode {
  const nodes = units.map((unit, index) =>
    renderUnit(formAt(spec, index), unit, {
      ...(material.role === undefined ? {} : { role: material.role, order: index }),
      ...(spec.numbered === true ? { number: index + 1 } : {}),
    }),
  );

  return composeFlow(
    nodes.map((node) => ({ node })),
    {
      orientation: spec.orientation,
      distribution: spec.distribution,
      connection: spec.connection,
      gap:
        spec.orientation === 'horizontal'
          ? ASSEMBLY_STYLE.splitGap
          : ASSEMBLY_STYLE.flowGap,
      ...(spec.columns === undefined ? {} : { columns: spec.columns }),
    },
  );
}

function frame(slots: MaterialSlots, body: TreeNode): TreeNode {
  const children: TreeNode[] = [
    ...(slots.title === undefined ? [] : [blockTitle(slots.title, 'left')]),
    body,
    ...(slots.footer === undefined
      ? []
      : [text(slots.footer, 'caption', { color: 'muted', maxLines: 1 })]),
  ];

  return stack(children, {
    grow: 1,
    padding: ASSEMBLY_STYLE.framePadding,
    gap: ASSEMBLY_STYLE.frameGap,
  });
}

function parseSlots(
  material: MaterialDefinition,
  slots: unknown,
): { readonly slots: MaterialSlots } | { readonly issues: AssemblyIssue[] } {
  const parsed = material.slots.safeParse(slots);
  if (!parsed.success) return { issues: schemaIssues(parsed.error) };

  return { slots: parsed.data };
}

function issuesFor(spec: AssemblySpec, slots: unknown): AssemblyIssue[] {
  const material = MATERIALS[spec.material];
  const parsed = parseSlots(material, slots);
  if ('issues' in parsed) return parsed.issues;

  const units = material.units(parsed.slots);
  const issues = checkShape(spec, material, units);
  if (issues.length > 0) return issues;

  return material.contract(buildBody(spec, material, units)).map((message) => ({
    code: 'contract',
    message,
  }));
}

/** The model boundary: parse, then check. Never throws. */
export function planAssembly(input: unknown, slots: unknown): AssemblyPlan {
  const parsed = assemblySpecSchema.safeParse(input);
  if (!parsed.success) {
    return {
      spec: null,
      issues: schemaIssues(parsed.error).map((issue) => `${issue.code}: ${issue.message}`),
    };
  }

  const issues = issuesFor(parsed.data, slots);

  return {
    spec: parsed.data,
    issues: issues.map((issue) => `${issue.code}: ${issue.message}`),
  };
}

export function compileAssembly(spec: AssemblySpec, slots: unknown): BuiltAssembly {
  const parsedSpec = assemblySpecSchema.safeParse(spec);
  if (!parsedSpec.success) throw new AssemblySpecError(schemaIssues(parsedSpec.error));

  const issues = issuesFor(parsedSpec.data, slots);
  if (issues.length > 0) throw new AssemblySpecError(issues);

  const material = MATERIALS[parsedSpec.data.material];
  const parsedSlots = parseSlots(material, slots);
  if ('issues' in parsedSlots) throw new AssemblySpecError(parsedSlots.issues);

  const units = material.units(parsedSlots.slots);
  const body = buildBody(parsedSpec.data, material, units);

  return {
    tree: frame(parsedSlots.slots, body),
    body,
    key: assemblyKey(parsedSpec.data, units.length),
    material: parsedSpec.data.material,
    count: units.length,
  };
}

import type { FormSpec } from './spec.js';

/**
 * What the model may combine. A spec is free within this space, but the space
 * is closed: the compiler rejects impossible combinations with a reason the
 * retry can use.
 */

export interface FormSpecIssue {
  readonly code: 'capacity' | 'incompatible' | 'missing';
  readonly message: string;
}

const CAPACITY = {
  vertical: { min: 2, max: 8 },
  horizontal: { min: 2, max: 3 },
  grid: { min: 2, max: 6 },
} as const;

export function formIssues(spec: FormSpec): FormSpecIssue[] {
  const issues: FormSpecIssue[] = [];
  const { composition, slots } = spec;
  const count = slots.items.length;
  const { min, max } = CAPACITY[composition.orientation];

  if (count < min || count > max) {
    issues.push({
      code: 'capacity',
      message: `a ${composition.orientation} form holds ${String(min)}–${String(max)} entries, got ${String(count)}`,
    });
  }

  if (composition.orientation === 'grid') {
    if (composition.columns === undefined) {
      issues.push({ code: 'missing', message: 'a grid form needs columns 2–3' });
    }
    if (composition.connection !== 'none') {
      issues.push({ code: 'incompatible', message: 'a grid form has no connector' });
    }
    if (composition.distribution !== 'start') {
      issues.push({ code: 'incompatible', message: 'a grid form is always distributed from the start' });
    }
  } else if (composition.columns !== undefined) {
    issues.push({ code: 'incompatible', message: 'columns are only used by a grid form' });
  }

  if (composition.orientation === 'horizontal' && composition.connection !== 'none') {
    issues.push({
      code: 'incompatible',
      message: `a horizontal form has no ${composition.connection} connector`,
    });
  }

  if (composition.entry === 'row') {
    const missing = slots.items.filter((item) => item.value === undefined).map((item) => item.id);
    if (missing.length > 0) {
      issues.push({
        code: 'missing',
        message: `a row entry needs a value on every item (missing: ${missing.join(', ')})`,
      });
    }
  }

  return issues;
}

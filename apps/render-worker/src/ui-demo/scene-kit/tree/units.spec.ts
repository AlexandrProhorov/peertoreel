import { describe, expect, it } from 'vitest';
import { ICON_SCALE, ICON_SCALE_PX, treeNodeSchema, type TreeToken } from './schema.js';
import { RELATION_UNIT, UNIT_SCALES, UNIT_STYLES } from './units.js';

/**
 * One ladder for icons and units: a level means the same thing in both tables,
 * and the metrics grow with it. This is the table the whole frame reads.
 */

describe('unit scale', () => {
  it('uses the same levels as the icon scale', () => {
    expect([...UNIT_SCALES]).toEqual([...ICON_SCALE]);
  });

  it('defaults relations to a level that leaves room to grow', () => {
    expect(UNIT_SCALES.indexOf(RELATION_UNIT)).toBeGreaterThan(0);
    expect(UNIT_SCALES.indexOf(RELATION_UNIT)).toBeLessThan(UNIT_SCALES.length - 1);
  });

  it('grows every metric along the ladder', () => {
    const numbers = UNIT_SCALES.map((level) => UNIT_STYLES[level]);

    for (const [index, unit] of numbers.entries()) {
      if (index === 0) continue;
      const previous = numbers[index - 1];
      expect(unit?.padding ?? 0).toBeGreaterThan(previous?.padding ?? 0);
      expect(unit?.gap ?? 0).toBeGreaterThan(previous?.gap ?? 0);
      expect(unit?.radius ?? 0).toBeGreaterThan(previous?.radius ?? 0);
      expect(unit?.emoji ?? 0).toBeGreaterThan(previous?.emoji ?? 0);
      expect(ICON_SCALE_PX[unit?.icon ?? 'compact']).toBeGreaterThan(
        ICON_SCALE_PX[previous?.icon ?? 'compact'],
      );
    }
  });

  it('names only real text tokens', () => {
    const tokens: TreeToken[] = UNIT_SCALES.flatMap((level) => {
      const unit = UNIT_STYLES[level];

      return [unit.body, unit.label, unit.note, unit.value, unit.title, unit.caption];
    });

    for (const token of tokens) {
      expect(treeNodeSchema.safeParse({ type: 'text', value: 'x', token }).success).toBe(true);
    }
  });
});

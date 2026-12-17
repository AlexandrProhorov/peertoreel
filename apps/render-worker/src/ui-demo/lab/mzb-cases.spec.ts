import { describe, expect, it } from 'vitest';
import { compileFrame, planFrame } from '../scene-kit/stories/compile.js';
import { caseRequest, mzbCases } from './mzb-cases.js';

const find = (id: string) => {
  const item = mzbCases().find((entry) => entry.id === id);

  if (item === undefined) throw new Error(`missing matrix case ${id}`);

  return item;
};

describe('mzb matrix cases', () => {
  it('has unique ids and the declared axes', () => {
    const cases = mzbCases();
    const ids = cases.map((item) => item.id);

    expect(new Set(ids).size).toBe(ids.length);
    expect(cases.some((item) => item.count === 1)).toBe(true);
    expect(cases.some((item) => item.count === 4)).toBe(true);
    expect(cases.some((item) => item.long === true)).toBe(true);
  });

  it('builds one frame per case with the right number of forms', () => {
    for (const item of mzbCases()) {
      const request = caseRequest(item);

      expect(request.forms).toHaveLength(item.count);
      expect(request.forms.every((form) => 'story' in form && form.story === item.story)).toBe(
        true,
      );
    }
  });

  it('compiles the accepted combinations', () => {
    for (const id of ['settings-1x3', 'settings-2x5', 'settings-3x4', 'settings-4x5']) {
      const built = compileFrame(caseRequest(find(id)));

      expect(built.forms).toHaveLength(find(id).count);
    }
  });

  it('refuses wide forms in three or four zones', () => {
    for (const id of ['table-3x2', 'table-4x1', 'gallery-3x4', 'gallery-4x4']) {
      expect(planFrame(caseRequest(find(id))).issues.join(' ')).toContain('at most 2 zones');
    }
  });

  it('refuses content beyond the zone capacity', () => {
    expect(planFrame(caseRequest(find('settings-3x5'))).issues.join(' ')).toContain(
      'at most 4 rows in rows3',
    );
    expect(planFrame(caseRequest(find('table-2x4'))).issues.join(' ')).toContain(
      'at most 2 sections in rows2',
    );
  });

  it('keeps the content that fits', () => {
    expect(planFrame(caseRequest(find('settings-3x4'))).issues).toEqual([]);
    expect(planFrame(caseRequest(find('settings-4x5'))).issues).toEqual([]);
    expect(planFrame(caseRequest(find('table-2x2'))).issues).toEqual([]);
    expect(planFrame(caseRequest(find('gallery-2x6'))).issues).toEqual([]);
  });
});

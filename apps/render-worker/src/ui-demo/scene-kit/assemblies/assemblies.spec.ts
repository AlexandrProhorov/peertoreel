import { describe, expect, it } from 'vitest';
import { card, stack, text } from '../frames/blocks.js';
import { treeIssues, type TreeNode } from '../tree/schema.js';
import { AssemblySpecError, compileAssembly, planAssembly } from './compile.js';
import { UNIT_FORMS, renderUnit } from './unit-forms.js';
import type { AssemblySpec } from './assembly.js';
import {
  MATERIALS,
  setMaterialSlotsSchema,
  type MaterialSlots,
} from './material.js';

const units = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    title: `Пункт ${String(index + 1)}`,
    note: `факт ${String(index + 1)}`,
    ...(index === 0 ? { meta: 'новое' } : {}),
  }));

const setSlots = (count = 4): MaterialSlots => ({
  title: 'Что входит',
  items: units(count),
});

const sequenceSlots = (count = 4): MaterialSlots => ({
  title: 'Списание',
  items: units(count),
});

const spec = (overrides: Partial<AssemblySpec> = {}): AssemblySpec => ({
  material: 'set',
  orientation: 'vertical',
  connection: 'divider',
  distribution: 'start',
  defaultForm: 'entry',
  focal: { index: 0, form: 'stat' },
  ...overrides,
});

const texts = (node: TreeNode): string[] => {
  if (node.type === 'text') return [node.value];
  if (!('children' in node)) return [];

  return node.children.flatMap((child) => texts(child));
};

const sortedTexts = (node: TreeNode): string[] => texts(node).sort();

const badges = (node: TreeNode): string[] => {
  if (node.type === 'badge') return [node.value];
  if (!('children' in node)) return [];

  return node.children.flatMap((child) => badges(child));
};

const issuesOf = (assembly: AssemblySpec, slots: MaterialSlots): string[] => {
  try {
    compileAssembly(assembly, slots);
    return [];
  } catch (error: unknown) {
    if (error instanceof AssemblySpecError) return error.issues.map((issue) => `${issue.code}: ${issue.message}`);
    throw error;
  }
};

describe('materials', () => {
  it('declares equal and ordered readings with their capacity', () => {
    expect(MATERIALS.set.reading).toBe('equal');
    expect(MATERIALS.set.counts).toEqual([2, 4, 6]);
    expect(MATERIALS.set.role).toBeUndefined();

    expect(MATERIALS.sequence.reading).toBe('ordered');
    expect(MATERIALS.sequence.counts).toEqual([3, 4, 5]);
    expect(MATERIALS.sequence.role).toBe('step');
  });

  it('reuses the relation item schema and widens it with meta', () => {
    expect(
      setMaterialSlotsSchema.safeParse({
        items: [{ title: 'Скорость' }, { title: 'Бэкап', meta: 'каждый день' }],
      }).success,
    ).toBe(true);

    expect(
      setMaterialSlotsSchema.safeParse({
        items: [{ title: 'Скорость' }, { title: 'Бэкап', meta: 'x'.repeat(25) }],
      }).success,
    ).toBe(false);
  });

  it('keeps the set contract: peers declare no role and no order', () => {
    const tree = stack([
      card([text('Раз', 'card')], { width: 'fill', role: 'step', order: 0 }),
      card([text('Два', 'card')], { width: 'fill' }),
      card([text('Три', 'card')], { width: 'fill' }),
      card([text('Четыре', 'card')], { width: 'fill' }),
    ]);

    expect(MATERIALS.set.contract(tree)).toContain(
      'a set is neither a conversation nor a sequence: tiles declare no role',
    );
  });
});

describe('unit forms', () => {
  const unit = { title: 'Итого', note: '1 568 ₽', meta: 'сегодня' };

  it('shows the same text in every entry', () => {
    const source = ['Итого', '1 568 ₽', 'сегодня'].sort();

    for (const form of UNIT_FORMS) {
      expect(sortedTexts(renderUnit(form, unit)), form).toEqual(source);
    }
  });

  it('promotes the fact on stat and keeps the label as a caption', () => {
    const stat = renderUnit('stat', unit);

    expect(stat.children[0]).toMatchObject({ type: 'text', value: '1 568 ₽', token: 'display' });
    expect(stat.children[1]).toMatchObject({ type: 'text', value: 'Итого', token: 'caption' });
  });

  it('draws a row as a key and a value without a plate', () => {
    const row = renderUnit('row', unit);

    expect(row.layout).toBe('row');
    expect(row.fill).toBe('none');
  });

  it('draws the accent on the accent colour', () => {
    expect(renderUnit('accent', unit).fill).toBe('accent');
  });
});

describe('assembly compiler', () => {
  it('builds a feed-like record from a set material', () => {
    const built = compileAssembly(spec(), setSlots());

    expect(treeIssues(built.tree)).toEqual([]);
    expect(built.count).toBe(4);
    expect(built.key).toBe('set/vertical/divider/start//entry/stat@0//4');
    expect(built.body.type).toBe('stack');
    if (built.body.type === 'stack') {
      expect(built.body.children.map((child) => child.type)).toEqual([
        'card',
        'line',
        'card',
        'line',
        'card',
        'line',
        'card',
      ]);
    }
  });

  it('builds a grid-like record from the same set material', () => {
    const built = compileAssembly(
      spec({
        orientation: 'grid',
        connection: 'none',
        columns: 2,
        focal: { index: 0, form: 'accent' },
      }),
      setSlots(),
    );

    expect(treeIssues(built.tree)).toEqual([]);
    expect(built.body.type).toBe('grid');
  });

  it('builds a receipt-like record from an ordered material', () => {
    const built = compileAssembly(
      spec({
        material: 'sequence',
        defaultForm: 'row',
        focal: { index: 3, form: 'accent' },
      }),
      sequenceSlots(),
    );

    expect(treeIssues(built.tree)).toEqual([]);
    expect(built.body.type).toBe('stack');
  });

  it('numbers the units of an ordered material', () => {
    const built = compileAssembly(
      spec({
        material: 'sequence',
        connection: 'none',
        defaultForm: 'entry',
        focal: { index: 3, form: 'accent' },
        numbered: true,
      }),
      sequenceSlots(),
    );

    expect(treeIssues(built.tree)).toEqual([]);
    expect(badges(built.tree)).toEqual(['1', '2', '3', '4']);
  });

  it('shows one content in two assemblies with the same words', () => {
    const slots = setSlots();
    const feed = compileAssembly(spec(), slots);
    const grid = compileAssembly(
      spec({
        orientation: 'grid',
        connection: 'none',
        columns: 2,
        focal: { index: 0, form: 'accent' },
      }),
      slots,
    );

    expect(sortedTexts(feed.tree)).toEqual(sortedTexts(grid.tree));
    expect(feed.body.type).not.toBe(grid.body.type);
    expect(feed.key).not.toBe(grid.key);
  });

  it('compiles a record that is not one of the named examples', () => {
    const built = compileAssembly(
      spec({
        connection: 'rail',
        distribution: 'center',
        defaultForm: 'stat',
        focal: { index: 2, form: 'accent' },
      }),
      setSlots(),
    );

    expect(treeIssues(built.tree)).toEqual([]);
    expect(built.key).toContain('rail');
  });

  it('is deterministic', () => {
    expect(compileAssembly(spec(), setSlots())).toEqual(compileAssembly(spec(), setSlots()));
  });

  it('rejects a count the material cannot hold', () => {
    expect(issuesOf(spec(), setSlots(3))).toContain(
      'capacity: a set material holds 2, 4 or 6 units, got 3',
    );
  });

  it('rejects a focal index outside the units', () => {
    expect(issuesOf(spec({ focal: { index: 4, form: 'stat' } }), setSlots(4))).toContain(
      'capacity: focal index 4 is outside 4 units',
    );
  });

  it('rejects a non-vertical composition of an ordered material', () => {
    expect(
      issuesOf(
        spec({
          material: 'sequence',
          orientation: 'grid',
          connection: 'none',
          columns: 2,
          focal: { index: 0, form: 'stat' },
        }),
        sequenceSlots(),
      ),
    ).toContain('incompatible: an ordered material reads vertically');
  });

  it('rejects numbers on an equal material', () => {
    expect(issuesOf(spec({ numbered: true }), setSlots())).toContain(
      'incompatible: only an ordered material numbers its units',
    );
  });

  it('rejects a grid without columns', () => {
    expect(
      issuesOf(
        spec({ orientation: 'grid', connection: 'none', distribution: 'start', columns: undefined }),
        setSlots(),
      ),
    ).toContain('missing: a grid assembly needs columns 2–3');
  });

  it('rejects a grid that leaves an orphan cell', () => {
    expect(
      issuesOf(
        spec({
          orientation: 'grid',
          connection: 'none',
          columns: 3,
          focal: { index: 0, form: 'accent' },
        }),
        setSlots(4),
      ),
    ).toContain('incompatible: a grid must fill its rows: columns must divide the unit count');
  });

  it('rejects a connector on a horizontal composition', () => {
    expect(
      issuesOf(spec({ orientation: 'horizontal', connection: 'divider' }), setSlots(2)),
    ).toContain('incompatible: a horizontal assembly has no divider connector');
  });

  it('rejects a row unit form outside a vertical composition', () => {
    expect(
      issuesOf(
        spec({
          orientation: 'grid',
          connection: 'none',
          columns: 2,
          defaultForm: 'row',
          focal: { index: 0, form: 'accent' },
        }),
        setSlots(),
      ),
    ).toContain('incompatible: a row unit form needs a vertical composition');
  });

  it('rejects a row without a value', () => {
    const slots: MaterialSlots = {
      items: [{ title: 'Подписка', note: '490 ₽' }, { title: 'Итого' }],
    };

    expect(issuesOf(spec({ defaultForm: 'row', focal: { index: 0, form: 'accent' } }), slots)).toContain(
      'missing: a row unit form needs a value on every unit (missing: Итого)',
    );
  });

  it('rejects a stat value without a number', () => {
    const slots: MaterialSlots = {
      items: [
        { title: 'Доступ', note: 'из любой страны' },
        { title: 'Бэкап', note: '24 часа' },
      ],
    };

    expect(issuesOf(spec({ focal: { index: 0, form: 'stat' } }), slots)).toContain(
      'incompatible: a stat value needs a number, got "из любой страны"',
    );
  });

  it('rejects a stat value that does not fit the display line', () => {
    const value = 'x'.repeat(30);
    const slots: MaterialSlots = {
      items: [
        { title: 'Скорость', note: value },
        { title: 'Бэкап', note: '24 часа' },
      ],
    };

    expect(issuesOf(spec({ focal: { index: 0, form: 'stat' } }), slots)).toContain(
      `capacity: a stat value is limited to 24 characters, got 30 ("${value}")`,
    );
  });

  it('rejects a focal form identical to the default form', () => {
    expect(
      issuesOf(spec({ defaultForm: 'stat', focal: { index: 0, form: 'stat' } }), setSlots()),
    ).toContain('incompatible: the focal unit form must differ from the default unit form');
  });
});

describe('assembly plan', () => {
  it('accepts a valid record and keeps the parsed defaults', () => {
    const plan = planAssembly(
      {
        material: 'set',
        orientation: 'vertical',
        focal: { index: 0, form: 'stat' },
      },
      setSlots(),
    );

    expect(plan.issues).toEqual([]);
    expect(plan.spec?.connection).toBe('none');
    expect(plan.spec?.defaultForm).toBe('entry');
  });

  it('reports an unknown axis as a schema issue', () => {
    const plan = planAssembly({ ...spec(), orientation: 'diagonal' }, setSlots());

    expect(plan.spec).toBeNull();
    expect(plan.issues.join(' ')).toContain('orientation');
  });

  it('reports a refusal with its code', () => {
    const plan = planAssembly(spec(), setSlots(3));

    expect(plan.issues).toContain('capacity: a set material holds 2, 4 or 6 units, got 3');
  });
});

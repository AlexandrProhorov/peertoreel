import type { core } from 'zod';
import { z } from 'zod';
import { compileFrame, planFrame } from './compile.js';
import { STORY_DEFINITIONS } from './definitions.js';
import { FRAME_EXAMPLES, STORY_REJECTS, type StoryReject } from './examples.js';
import {
  STORY_NAMES,
  STORY_VARIANTS,
  type FrameRequest,
  type StoryFit,
  type StoryName,
  type StoryPlacement,
} from './schema.js';
import type { UnitScale } from '../tree/units.js';

/**
 * The story menu: the context a generator needs, built from the same schemas
 * the compiler enforces.
 *
 * The menu is not documentation. It is generated at runtime from
 * `STORY_DEFINITIONS` and the slot schemas, so a story, a variant or a limit
 * cannot be described here and enforced somewhere else. A generator that
 * receives the menu sees exactly the acceptance surface of the engine.
 *
 * What the menu deliberately does not contain: the body layout, pixel sizes,
 * unit scales, placement and series order. Those stay in code (`compileFrame`,
 * `chooseUnit`, series assignment); the generator cannot pick them.
 */

export type SlotJsonSchema = core.JSONSchema.BaseSchema;

export interface StoryCompiledExample {
  readonly key: string;
  readonly layout: string;
  readonly unitScale: UnitScale;
  readonly count: number;
  readonly fit: StoryFit;
  readonly placement: StoryPlacement;
}

export interface StoryRejectEntry extends StoryReject {
  /** The admission issues this input actually produces, verbatim. */
  readonly issues: readonly string[];
}

export interface StoryMenuEntry {
  readonly story: StoryName;
  readonly variants: readonly string[];
  readonly slots: SlotJsonSchema;
  /** Slot rules the JSON Schema cannot express. */
  readonly rules: readonly string[];
  readonly example: FrameRequest;
  readonly reject: StoryRejectEntry;
  readonly compiled: StoryCompiledExample;
}

export interface StoryMenu {
  readonly schemaVersion: 1;
  /** What the generator writes and what the engine owns. */
  readonly contract: {
    readonly writes: readonly string[];
    readonly owns: readonly string[];
  };
  readonly stories: readonly StoryMenuEntry[];
}

const CONTRACT = {
  writes: ['frameTitle', 'footer', 'forms[] (1–4)'],
  owns: ['body zones', 'unitScale', 'count', 'placement', 'frame bands', 'tree', 'series order'],
} as const;

function entryFor(story: StoryName): StoryMenuEntry {
  const definition = STORY_DEFINITIONS[story];
  const example = FRAME_EXAMPLES[story];
  const built = compileFrame(example);
  const first = built.forms[0];
  const reject = STORY_REJECTS[story];
  const planned = planFrame(reject.request);

  if (first === undefined) throw new Error(`${story}: the example has no form`);
  if (planned.issues.length === 0) {
    throw new Error(`${story}: the reject example is accepted by the compiler`);
  }

  return {
    story,
    variants: STORY_VARIANTS[story],
    slots: z.toJSONSchema(definition.slots, { io: 'input' }),
    rules: definition.rules ?? [],
    example,
    reject: { request: reject.request, reason: reject.reason, issues: planned.issues },
    compiled: {
      key: built.key,
      layout: built.layout.kind,
      unitScale: first.unitScale,
      count: first.count,
      fit: definition.fit,
      placement: built.placement,
    },
  };
}

export function buildStoryMenu(): StoryMenu {
  return {
    schemaVersion: 1,
    contract: CONTRACT,
    stories: STORY_NAMES.map(entryFor),
  };
}

interface JsonObject {
  readonly [key: string]: unknown;
}

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const range = (min: number | undefined, max: number | undefined): string => {
  if (min === undefined && max === undefined) return '';
  if (max === undefined) return `(${String(min ?? 0)}+)`;

  return `(${String(min ?? 0)}..${String(max)})`;
};

const bounds = (schema: JsonObject, minKey: string, maxKey: string): string => {
  const min = typeof schema[minKey] === 'number' ? schema[minKey] : undefined;
  const max = typeof schema[maxKey] === 'number' ? schema[maxKey] : undefined;

  return range(min, max);
};

const requiredNames = (schema: JsonObject): Set<string> =>
  new Set(
    Array.isArray(schema.required)
      ? schema.required.filter((name): name is string => typeof name === 'string')
      : [],
  );

/**
 * A compact, generated grammar of one slot value. The full JSON Schema stays
 * in `menu.json`; the prompt gets this line so the menu does not cost 30 KB per
 * ten stories.
 */
const describeSlot = (schema: JsonObject): string => {
  if (schema.type === 'string') return `string${bounds(schema, 'minLength', 'maxLength')}`;
  if (schema.type === 'boolean') return 'boolean';
  if (schema.type === 'number' || schema.type === 'integer') return 'number';

  if (Array.isArray(schema.prefixItems)) {
    const items = schema.prefixItems.filter((item): item is JsonObject => isObject(item));

    return `[${items.map(describeSlot).join(', ')}]`;
  }

  if (schema.type === 'array') {
    const item = isObject(schema.items) ? describeSlot(schema.items) : 'value';

    return `${item}[]${bounds(schema, 'minItems', 'maxItems')}`;
  }

  if (schema.type === 'object') {
    const properties = isObject(schema.properties) ? schema.properties : {};
    const required = requiredNames(schema);
    const fields = Object.entries(properties)
      .filter((entry): entry is [string, JsonObject] => isObject(entry[1]))
      .map(([name, child]) => `${name}${required.has(name) ? '' : '?'}: ${describeSlot(child)}`);

    return `{${fields.join(', ')}}`;
  }

  return 'value';
};

const slotLines = (schema: SlotJsonSchema): string[] => {
  if (!isObject(schema) || !isObject(schema.properties)) return [];

  const required = requiredNames(schema);

  return Object.entries(schema.properties)
    .filter((entry): entry is [string, JsonObject] => isObject(entry[1]))
    .map(([name, child]) => `- ${name}${required.has(name) ? '' : '?'}: ${describeSlot(child)}`);
};

const block = (value: unknown): string =>
  ['```json', JSON.stringify(value, null, 2), '```'].join('\n');

export function renderStoryMenuMarkdown(menu: StoryMenu): string {
  const lines: string[] = [
    '# Меню кадров',
    '',
    'Ты пишешь кадр: `frameTitle`, `footer` и `forms[]` (1–4 формы).',
    'Каждая форма — `{story, variant, slots}`. Код владеет зонами body, размером,',
    'шириной и порядком серии — их выбирать нельзя.',
    'Числа и факты бери только из содержания кадра, ничего не досчитывай.',
    '',
    'Обозначения: `string(1..40)`, `[]×3..8`, `?` — поле необязательное.',
  ];

  for (const story of menu.stories) {
    lines.push(
      '',
      `## ${story.story}`,
      '',
      `Варианты: ${story.variants.map((variant) => `\`${variant}\``).join(', ')}. ` +
        `Одна форма соберётся в \`${story.compiled.key}\`: unit \`${story.compiled.unitScale}\`, ` +
        `fit \`${story.compiled.fit}\`. В кадре из нескольких форм unit выберет код.`,
      '',
      'Слоты формы:',
      ...slotLines(story.slots),
      ...(story.rules.length === 0 ? [] : ['', `Правила: ${story.rules.join('; ')}.`]),
      '',
      'Подходит:',
      block(story.example),
      '',
      `Не подходит — ${story.reject.reason}.`,
      `Отказ: ${story.reject.issues.map((issue) => `\`${issue}\``).join('; ')}.`,
    );
  }

  return `${lines.join('\n')}\n`;
}

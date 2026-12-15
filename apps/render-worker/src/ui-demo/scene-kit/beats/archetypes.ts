import type { BeatBlockKind } from './architect.js';

/**
 * Code-owned macro-archetypes from the reference reel. The Architect model does
 * not invent shelf geometry: code assigns an archetype from the series bag and
 * the model only fills theme, thesis and block intents.
 */

export interface ArchetypeShelf {
  readonly share: number;
  readonly role: 'air' | 'thesis' | 'block';
  readonly kind?: BeatBlockKind;
  readonly hint?: string;
  readonly align?: 'start' | 'center' | 'end' | 'stretch';
  readonly justify?: 'start' | 'center' | 'end' | 'between';
  readonly padding?: number;
  readonly paddingX?: number;
  readonly paddingY?: number;
}

export interface BeatArchetype {
  readonly id: string;
  readonly title: string;
  readonly shelves: readonly ArchetypeShelf[];
}

export const BEAT_ARCHETYPES: readonly BeatArchetype[] = [
  {
    id: 'panel-anchor',
    title: 'UI-карточка + объект в нижнем углу',
    shelves: [
      { share: 0.15, role: 'air' },
      { share: 0.09, role: 'thesis' },
      { share: 0.1, role: 'air' },
      {
        share: 0.24,
        role: 'block',
        kind: 'panel',
        hint: 'одна широкая UI-карточка: заголовок, ключевое значение, чипы, акцентная кнопка',
        align: 'stretch',
        justify: 'center',
        paddingX: 32,
        paddingY: 0,
      },
      { share: 0.05, role: 'air' },
      {
        share: 0.21,
        role: 'block',
        kind: 'anchor',
        hint: '3D-объект или эмодзи слева/справа внизу (или пара по углам)',
        align: 'stretch',
        justify: 'center',
        padding: 48,
      },
      { share: 0.16, role: 'air' },
    ],
  },
  {
    id: 'table',
    title: 'Таблица во всю ширину + воздух снизу',
    shelves: [
      { share: 0.24, role: 'air' },
      { share: 0.09, role: 'thesis' },
      { share: 0.1, role: 'air' },
      {
        share: 0.21,
        role: 'block',
        kind: 'panel',
        hint: 'таблица из 3 колонок и 3 строк: где / что видно / как убрать (лаймовые бейджи)',
        align: 'stretch',
        justify: 'center',
        paddingX: 32,
        paddingY: 0,
      },
      { share: 0.36, role: 'air' },
    ],
  },
  {
    id: 'tiles',
    title: 'Сетка 2×2 из плиток',
    shelves: [
      { share: 0.2, role: 'air' },
      { share: 0.09, role: 'thesis' },
      { share: 0.1, role: 'air' },
      {
        share: 0.36,
        role: 'block',
        kind: 'tiles',
        hint: 'четыре плитки 2×2: эмодзи 120 и короткая подпись',
        align: 'stretch',
        justify: 'center',
        padding: 48,
      },
      { share: 0.25, role: 'air' },
    ],
  },
  {
    id: 'list-anchor',
    title: 'Список строк + объект в углу',
    shelves: [
      { share: 0.15, role: 'air' },
      { share: 0.09, role: 'thesis' },
      { share: 0.1, role: 'air' },
      {
        share: 0.35,
        role: 'block',
        kind: 'list',
        hint: '3–4 строки во всю ширину: иконка, название жирным, подпись, тег справа',
        align: 'stretch',
        justify: 'center',
        paddingX: 32,
        paddingY: 0,
      },
      { share: 0.05, role: 'air' },
      {
        share: 0.16,
        role: 'block',
        kind: 'anchor',
        hint: '3D-объект или эмодзи в правом нижнем углу',
        align: 'end',
        justify: 'center',
        paddingX: 32,
        paddingY: 0,
      },
      { share: 0.1, role: 'air' },
    ],
  },
  {
    id: 'cards-pair',
    title: 'Две карточки в ряд',
    shelves: [
      { share: 0.21, role: 'air' },
      { share: 0.17, role: 'thesis' },
      { share: 0.08, role: 'air' },
      {
        share: 0.28,
        role: 'block',
        kind: 'cards',
        hint: 'две равные карточки в ряд: подписи, значения и статусы',
        align: 'stretch',
        justify: 'center',
        paddingX: 32,
        paddingY: 0,
      },
      { share: 0.26, role: 'air' },
    ],
  },
  {
    id: 'single-anchor',
    title: 'Один объект + много воздуха',
    shelves: [
      { share: 0.17, role: 'air' },
      { share: 0.09, role: 'thesis' },
      { share: 0.15, role: 'air' },
      {
        share: 0.2,
        role: 'block',
        kind: 'anchor',
        hint: 'один крупный 3D-объект или эмодзи по центру (без карточки)',
        align: 'center',
        justify: 'center',
      },
      { share: 0.39, role: 'air' },
    ],
  },
  {
    id: 'prompt-selection',
    title: 'Промпт + выделенные фразы',
    shelves: [
      { share: 0.12, role: 'air' },
      { share: 0.16, role: 'thesis' },
      { share: 0.1, role: 'air' },
      {
        share: 0.22,
        role: 'block',
        kind: 'prompt',
        hint: 'карточка промпта: шапка и 3–4 строки текста',
        align: 'stretch',
        justify: 'center',
        paddingX: 32,
        paddingY: 0,
      },
      { share: 0.06, role: 'air' },
      {
        share: 0.18,
        role: 'block',
        kind: 'selection',
        hint: '1–2 выделенные фразы (selection-боксы)',
        align: 'start',
        justify: 'center',
        padding: 48,
      },
      { share: 0.16, role: 'air' },
    ],
  },
  {
    id: 'pill-guide',
    title: 'Пилюля-тезис + гайд из шагов',
    shelves: [
      { share: 0.12, role: 'air' },
      { share: 0.18, role: 'thesis' },
      { share: 0.06, role: 'air' },
      {
        share: 0.36,
        role: 'block',
        kind: 'guide',
        hint: 'гайд: заголовок, счётчик шагов и 3–4 нумерованные строки',
        align: 'stretch',
        justify: 'center',
        paddingX: 32,
        paddingY: 0,
      },
      { share: 0.28, role: 'air' },
    ],
  },
  {
    id: 'carousel',
    title: 'Три карточки-карусели в ряд',
    shelves: [
      { share: 0.2, role: 'air' },
      { share: 0.09, role: 'thesis' },
      { share: 0.1, role: 'air' },
      {
        share: 0.28,
        role: 'block',
        kind: 'cards',
        hint: 'три равные карточки в ряд: эмодзи, название и статус',
        align: 'stretch',
        justify: 'center',
        paddingX: 32,
        paddingY: 0,
      },
      { share: 0.33, role: 'air' },
    ],
  },
];

export function archetypeById(id: string): BeatArchetype | undefined {
  return BEAT_ARCHETYPES.find((archetype) => archetype.id === id);
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

/**
 * Seeded candidate sets: each beat gets `perBeat` archetypes to choose from, and
 * the candidate sets of two adjacent beats never intersect. Code owns the
 * palette and adjacency, the model picks the best fit for the content.
 */
export function seriesArchetypeOptions(count: number, seed: number, perBeat = 3): string[][] {
  const random = seededRandom(seed);
  const ids = BEAT_ARCHETYPES.map((archetype) => archetype.id);
  const result: string[][] = [];
  let previous = new Set<string>();

  for (let beat = 0; beat < count; beat += 1) {
    const candidates = ids.filter((id) => !previous.has(id));
    for (let index = candidates.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(random() * (index + 1));
      const current = candidates[index];
      const other = candidates[swap];
      if (current !== undefined && other !== undefined) {
        candidates[index] = other;
        candidates[swap] = current;
      }
    }
    const chosen = candidates.slice(0, Math.min(perBeat, candidates.length));
    result.push(chosen);
    previous = new Set(chosen);
  }
  return result;
}

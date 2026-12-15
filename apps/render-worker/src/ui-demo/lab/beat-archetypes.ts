import type { FrameBlockKind as BeatBlockKind } from '@peertoreel/contracts';

/**
 * FIXTURE ONLY: the nine reference macro-archetypes from the beat-lab reel.
 * They are kept as examples/few-shot material and are never imported by the
 * runtime (scene-kit or pipeline); the architect composes frames from scratch.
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
        hint: 'ровно 4 плитки 2×2: эмодзи 120 и подпись в 1–3 слова; без предложений',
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
        hint: 'две равные карточки: подпись ≤14 символов, значение ≤12, чип статуса ≤10; без списков',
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
        hint: 'гайд: заголовок ≤20 символов, счётчик шагов и 3–4 строки шагов ≤30 символов каждая',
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
        hint: 'ровно три равные карточки: название ≤12 символов, подпись ≤16, чип статуса ≤8; без кнопок и длинных строк',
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
 * Seeded shuffle-bag over all nine macro-archetypes: a series of up to nine
 * beats uses every archetype once, and no two adjacent beats repeat one.
 * The model fills the assigned archetype, it never chooses the order.
 */
export function seriesArchetypeOrder(count: number, seed: number): string[] {
  const random = seededRandom(seed);
  const order: string[] = [];
  const ids = BEAT_ARCHETYPES.map((archetype) => archetype.id);
  while (order.length < count) {
    const bag = [...ids];
    for (let index = bag.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(random() * (index + 1));
      const current = bag[index];
      const other = bag[swap];
      if (current !== undefined && other !== undefined) {
        bag[index] = other;
        bag[swap] = current;
      }
    }
    const previous = order[order.length - 1];
    if (bag[0] === previous && bag.length > 1) {
      const first = bag[0];
      const second = bag[1];
      if (first !== undefined && second !== undefined) {
        bag[0] = second;
        bag[1] = first;
      }
    }
    order.push(...bag);
  }
  return order.slice(0, count);
}

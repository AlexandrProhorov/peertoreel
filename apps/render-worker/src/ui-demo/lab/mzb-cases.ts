import type { FrameRequest, StoryRequest } from '../scene-kit/stories/schema.js';

/**
 * The MZB test matrix.
 *
 * Each case is one frame: a story, how many forms share the body and how much
 * content each form holds. The matrix is deterministic and covers the axes MZB
 * claims to solve — 1/2/3/4 forms, vertical and wide forms, short and long
 * copy — plus the cases the engine must refuse.
 */

export type MzbStory = 'settings' | 'table' | 'gallery';

export interface MzbCase {
  readonly id: string;
  readonly story: MzbStory;
  /** Forms in one frame. */
  readonly count: number;
  /** Rows per form (`settings`), sections (`table`) or tiles (`gallery`). */
  readonly size: number;
  /** Maximum-length copy: the capacity wall. */
  readonly long?: boolean;
}

const EMOJI = ['⚡', '💾', '🎧', '👤', '📁', '📶', '🗂️', '🌍'];

const LABELS = [
  'Скорость',
  'Бэкап',
  'Поддержка',
  'Места',
  'Проекты',
  'Wi-Fi',
  'Копии',
  'Языки',
];

const LONG_LABELS = [
  'Круглосуточная поддержка в чате',
  'Ежедневное резервное копирование',
  'Скорость доступа в интернет',
  'Количество рабочих мест',
  'Количество активных проектов',
  'Беспроводная сеть шестого поколения',
  'Количество копий в хранилище',
  'Поддерживаемые языки интерфейса',
];

const VALUES = ['1 Гбит/с', '30 дней', '24/7', '3', '50', '6E', '3', '3'];

const SECTION_TITLES = ['Лимиты', 'Бэкап', 'Поддержка', 'Доступ'];

const TABLE_ROWS: ReadonlyArray<readonly [string, string, string]> = [
  ['Места', '1', '3'],
  ['Проекты', '1', '50'],
];

const TILES = [
  { emoji: '📞', label: 'Звонки' },
  { emoji: '✉️', label: 'Почта' },
  { emoji: '💬', label: 'Чат' },
  { emoji: '📹', label: 'Видео' },
  { emoji: '📁', label: 'Файлы' },
  { emoji: '🗂️', label: 'Архив' },
];

function settingsForm(size: number, long: boolean): StoryRequest {
  const labels = long ? LONG_LABELS : LABELS;

  return {
    story: 'settings',
    variant: 'list',
    slots: {
      title: 'Тариф',
      rows: Array.from({ length: size }, (_, index) => ({
        emoji: EMOJI[index % EMOJI.length] ?? '•',
        label: labels[index] ?? LABELS[index] ?? 'Строка',
        value: VALUES[index] ?? '—',
      })),
    },
  };
}

function tableForm(size: number): StoryRequest {
  return {
    story: 'table',
    variant: 'sections',
    slots: {
      title: 'Сравнение',
      headers: ['Функция', 'Старт', 'Pro'],
      sections: Array.from({ length: size }, (_, index) => ({
        title: SECTION_TITLES[index] ?? 'Секция',
        rows: TABLE_ROWS.map((row) => [...row] as [string, string, string]),
      })),
    },
  };
}

function galleryForm(size: number): StoryRequest {
  return {
    story: 'gallery',
    variant: 'grid',
    slots: {
      title: 'Коллекция',
      tiles: TILES.slice(0, size).map((tile) => ({ ...tile })),
    },
  };
}

export function formFor(story: MzbStory, size: number, long = false): StoryRequest {
  if (story === 'settings') return settingsForm(size, long);
  if (story === 'table') return tableForm(size);
  if (story === 'gallery') return galleryForm(size);

  throw new Error(`unknown matrix story: ${String(story)}`);
}

export function caseRequest(item: MzbCase): FrameRequest {
  const form = formFor(item.story, item.size, item.long === true);

  return {
    frameTitle: `${item.story} ×${String(item.count)}`,
    forms: Array.from({ length: item.count }, () => form),
  };
}

function item(
  story: MzbStory,
  count: number,
  size: number,
  long = false,
): MzbCase {
  return {
    id: `${story}-${String(count)}x${String(size)}${long ? '-long' : ''}`,
    story,
    count,
    size,
    ...(long ? { long } : {}),
  };
}

export function mzbCases(): readonly MzbCase[] {
  return [
    item('settings', 1, 3),
    item('settings', 1, 5),
    item('settings', 1, 8),
    item('table', 1, 1),
    item('table', 1, 2),
    item('table', 1, 4),
    item('gallery', 1, 4),
    item('gallery', 1, 6),

    item('settings', 2, 3),
    item('settings', 2, 5),
    item('settings', 2, 8),
    item('table', 2, 2),
    item('table', 2, 4),
    item('gallery', 2, 4),
    item('gallery', 2, 6),

    item('settings', 3, 3),
    item('settings', 3, 4),
    item('settings', 3, 5),
    item('table', 3, 2),
    item('gallery', 3, 4),

    item('settings', 4, 3),
    item('settings', 4, 4),
    item('settings', 4, 5),
    item('table', 4, 1),
    item('gallery', 4, 4),

    item('settings', 2, 6),
    item('settings', 2, 3, true),
    item('settings', 2, 5, true),
  ];
}

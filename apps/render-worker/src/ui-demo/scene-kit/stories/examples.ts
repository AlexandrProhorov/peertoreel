import type { FrameRequest, StoryName } from './schema.js';

/**
 * Canonical frame examples, one per story.
 *
 * These are the frames the gallery is built from and the frames the menu shows
 * to a generator. They live next to the compiler so an example cannot drift
 * from the schema: a stale example fails `compileFrame` in the tests.
 *
 * A reject example is not a failure of the engine: it is the smallest frame
 * that the admission step refuses, kept so the menu can explain *why*.
 */

export interface StoryReject {
  readonly request: FrameRequest;
  /** What the generator did wrong, in one line. */
  readonly reason: string;
}

export const FRAME_EXAMPLES: Record<StoryName, FrameRequest> = {
  hero: {
    forms: [
      {
        story: 'hero',
        variant: 'number',
        slots: {
          eyebrow: 'Что входит',
          value: '1 Гбит/с',
          note: 'скорость в тарифе',
          details: ['Бэкап — 24 часа', 'Доступ — из любой страны', 'Поддержка — круглосуточно'],
        },
      },
    ],
  },
  settings: {
    frameTitle: 'Что входит',
    footer: 'изменения сохраняются автоматически',
    forms: [
      {
        story: 'settings',
        variant: 'list',
        slots: {
          title: 'Настройки',
          rows: [
            { emoji: '🔔', label: 'Уведомления', value: 'вкл', toggle: true },
            { emoji: '⚡', label: 'Скорость', value: '1 Гбит/с' },
            { emoji: '💾', label: 'Бэкап', value: '24 часа' },
            { emoji: '🎧', label: 'Поддержка', value: '24/7' },
            { emoji: '🚪', label: 'Выйти', value: '›' },
          ],
        },
      },
    ],
  },
  table: {
    frameTitle: 'Что входит',
    footer: 'данные тарифа',
    forms: [
      {
        story: 'table',
        variant: 'sections',
        slots: {
          title: 'Сравнение',
          headers: ['Функция', 'Старт', 'Pro'],
          sections: [
            {
              title: 'Возможности',
              rows: [
                ['Места', '1', '3'],
                ['Проекты', '1', '50'],
              ],
            },
            {
              title: 'Бэкап',
              rows: [
                ['Частота', '—', '24 часа'],
                ['История', '7 дней', '30 дней'],
              ],
            },
            {
              title: 'Поддержка',
              rows: [
                ['Канал', 'чат', 'чат и телефон'],
                ['Время', '24/7', '24/7'],
              ],
            },
          ],
        },
      },
    ],
  },
  gallery: {
    frameTitle: 'Что входит',
    footer: 'всё в одном тарифе',
    forms: [
      {
        story: 'gallery',
        variant: 'grid',
        slots: {
          title: 'Галерея',
          tiles: [
            { emoji: '⚡', label: 'Скорость' },
            { emoji: '💾', label: 'Бэкап' },
            { emoji: '🎧', label: 'Поддержка' },
            { emoji: '🌍', label: 'Доступ' },
            { emoji: '📱', label: 'Устройства' },
            { emoji: '🔒', label: 'Защита' },
          ],
        },
      },
    ],
  },
  profile: {
    frameTitle: 'Профиль',
    footer: 'аккаунт с 2024',
    forms: [
      {
        story: 'profile',
        variant: 'facets',
        slots: {
          title: 'Профиль',
          identity: { emoji: '🙂', name: 'Анна', caption: 'тариф Pro', badge: 'Pro' },
          stats: [
            { value: '3', label: 'места' },
            { value: '50', label: 'проекты' },
            { value: '12', label: 'месяцев' },
          ],
          rows: [
            { emoji: '⚡', label: 'Скорость', value: '1 Гбит/с' },
            { emoji: '💾', label: 'Бэкап', value: '30 дней' },
            { emoji: '🎧', label: 'Поддержка', value: '24/7' },
          ],
        },
      },
    ],
  },
  pricing: {
    frameTitle: 'Сколько стоит Pro',
    footer: 'без скрытых платежей',
    forms: [
      {
        story: 'pricing',
        variant: 'tiers',
        slots: {
          title: 'Все тарифы',
          tiers: [
            { name: 'Старт', price: '0 ₽', features: ['1 проект', '1 место'] },
            {
              name: 'Pro',
              price: '490 ₽',
              features: ['50 проектов', '3 места'],
              accent: true,
            },
            { name: 'Команда', price: '990 ₽', features: ['∞ проектов', '10 мест'] },
          ],
        },
      },
    ],
  },
  poll: {
    frameTitle: 'Что важнее',
    footer: 'опрос, 128 ответов',
    forms: [
      {
        story: 'poll',
        variant: 'bars',
        slots: {
          title: 'Опрос',
          question: 'Что для вас важнее в тарифе?',
          options: [
            { label: 'Скорость', percent: 52, accent: true },
            { label: 'Бэкап', percent: 28 },
            { label: 'Поддержка', percent: 20 },
          ],
        },
      },
    ],
  },
};

export const STORY_REJECTS: Record<StoryName, StoryReject> = {
  hero: {
    request: {
      forms: [
        {
          story: 'hero',
          variant: 'number',
          slots: {
            value: '1 Гбит/с',
            details: ['Бэкап — 24 часа'],
          },
        },
      ],
    },
    reason: 'details is a list: one line is not a list, it needs 2–3 items',
  },
  settings: {
    request: {
      forms: [
        {
          story: 'settings',
          variant: 'list',
          slots: {
            title: 'Настройки',
            rows: Array.from({ length: 9 }, (_, index) => ({
              emoji: '•',
              label: `Строка ${String(index + 1)}`,
              value: 'вкл',
            })),
          },
        },
      ],
    },
    reason: 'nine rows do not fit one frame: the story holds 3–8 rows',
  },
  table: {
    request: {
      forms: [
        {
          story: 'table',
          variant: 'sections',
          slots: {
            title: 'Сравнение',
            headers: ['Функция', 'Старт', 'Pro'],
            sections: Array.from({ length: 5 }, (_, index) => ({
              title: `Секция ${String(index + 1)}`,
              rows: [['Пункт', '1', '2']],
            })),
          },
        },
      ],
    },
    reason: 'five sections turn the frame into a list: the story holds 1–4',
  },
  gallery: {
    request: {
      forms: [
        {
          story: 'gallery',
          variant: 'grid',
          slots: {
            title: 'Галерея',
            tiles: [
              { emoji: '⚡', label: 'Скорость' },
              { emoji: '💾', label: 'Бэкап' },
              { emoji: '🎧', label: 'Поддержка' },
              { emoji: '🌍', label: 'Доступ' },
              { emoji: '🔒', label: 'Защита' },
            ],
          },
        },
      ],
    },
    reason: 'an odd tile leaves a hole in the grid: 4 or 6 tiles only',
  },
  profile: {
    request: {
      forms: [
        {
          story: 'profile',
          variant: 'facets',
          slots: {
            title: 'Анна',
            identity: { emoji: '🙂', name: 'Анна' },
            stats: [{ value: '3', label: 'места' }],
            rows: [{ emoji: '⚡', label: 'Скорость', value: '1 Гбит/с' }],
          },
        },
      ],
    },
    reason: 'one stat is not a facet set: the profile holds 2–3 stats and 3–6 rows',
  },
  pricing: {
    request: {
      forms: [
        {
          story: 'pricing',
          variant: 'tiers',
          slots: {
            title: 'Тарифы',
            tiers: [{ name: 'Pro', price: '490 ₽', features: ['50 проектов'] }],
          },
        },
      ],
    },
    reason: 'one plan is not a choice: the story holds 2–4 tiers',
  },
  poll: {
    request: {
      forms: [
        {
          story: 'poll',
          variant: 'bars',
          slots: {
            title: 'Опрос',
            options: [{ label: 'Скорость', percent: 120 }],
          },
        },
      ],
    },
    reason: 'a share is a percentage: it cannot exceed 100',
  },
};

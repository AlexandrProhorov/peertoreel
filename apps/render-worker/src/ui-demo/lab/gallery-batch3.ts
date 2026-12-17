import type { FrameRequest } from '../scene-kit/stories/schema.js';

/**
 * Gallery batch 3: seven frames on one topic, built only from the stories the
 * engine already has (hero, settings, table, gallery). No new primitives and no
 * new story code — the batch is a coverage probe: every layout, every story,
 * both capacity edges, mixed stories in one body.
 */

export interface BatchFrame {
  readonly id: string;
  readonly label: string;
  readonly request: FrameRequest;
}

const settings = (
  title: string,
  rows: Array<{ emoji: string; label: string; value: string; toggle?: boolean }>,
): FrameRequest['forms'][number] => ({ story: 'settings', variant: 'list', slots: { title, rows } });

const table = (
  title: string,
  headers: readonly [string, string, string],
  sections: Array<{ title: string; rows: Array<[string, string, string]> }>,
): FrameRequest['forms'][number] => ({
  story: 'table',
  variant: 'sections',
  slots: { title, headers: [...headers], sections },
});

const gallery = (
  title: string,
  tiles: Array<{ emoji: string; label: string }>,
): FrameRequest['forms'][number] => ({ story: 'gallery', variant: 'grid', slots: { title, tiles } });

const HEADERS: readonly [string, string, string] = ['Функция', 'Старт', 'Pro'];

export const GALLERY_BATCH_3: readonly BatchFrame[] = [
  {
    id: 'hero-speed',
    label: 'hero: одно число',
    request: {
      forms: [
        {
          story: 'hero',
          variant: 'number',
          slots: {
            eyebrow: 'Скорость Pro',
            value: '10×',
            note: 'быстрее тарифа Старт',
            details: ['до 1 Гбит/с', 'Wi-Fi 6E и 5G', 'роутер в подарок'],
          },
        },
      ],
    },
  },
  {
    id: 'table-pro',
    label: 'table: 4 секции, авто compact',
    request: {
      frameTitle: 'Что меняется в Pro',
      footer: 'данные тарифа',
      forms: [
        table('Сравнение', HEADERS, [
          { title: 'Возможности', rows: [['Места', '1', '5'], ['Проекты', '1', '50']] },
          { title: 'Бэкап', rows: [['Частота', '—', '24 часа'], ['История', '7 дней', '30 дней']] },
          {
            title: 'Поддержка',
            rows: [['Канал', 'чат', 'чат и телефон'], ['Время', '9–18', '24/7']],
          },
          { title: 'Доступ', rows: [['Страны', '1', '40'], ['Устройства', '1', '5']] },
        ]),
      ],
    },
  },
  {
    id: 'columns-before-after',
    label: 'columns: было / стало, accent',
    request: {
      frameTitle: 'Было и стало',
      footer: 'один тариф — два уровня',
      forms: [
        settings('Старт', [
          { emoji: '⚡', label: 'Скорость', value: '100 Мбит/с' },
          { emoji: '💾', label: 'Бэкап', value: '7 дней' },
          { emoji: '👤', label: 'Места', value: '1' },
          { emoji: '📁', label: 'Проекты', value: '1' },
          { emoji: '🎧', label: 'Поддержка', value: '9–18' },
        ]),
        settings('Pro', [
          { emoji: '⚡', label: 'Скорость', value: '1 Гбит/с' },
          { emoji: '💾', label: 'Бэкап', value: '30 дней' },
          { emoji: '👤', label: 'Места', value: '5' },
          { emoji: '📁', label: 'Проекты', value: '50' },
          { emoji: '🔁', label: 'Автопродление', value: 'вкл', toggle: true },
        ]),
      ],
    },
  },
  {
    id: 'rows-galleries',
    label: 'rows2: две галереи 6 + 4',
    request: {
      frameTitle: 'Что вы получаете',
      footer: 'всё в одной подписке',
      forms: [
        gallery('Связь', [
          { emoji: '📞', label: 'Звонки' },
          { emoji: '✉️', label: 'Почта' },
          { emoji: '💬', label: 'Чат' },
          { emoji: '📹', label: 'Видео' },
          { emoji: '📱', label: 'SMS' },
          { emoji: '🌍', label: 'Роуминг' },
        ]),
        gallery('Работа', [
          { emoji: '📁', label: 'Файлы' },
          { emoji: '🗂️', label: 'Архив' },
          { emoji: '🖼️', label: 'Фото' },
          { emoji: '📝', label: 'Заметки' },
        ]),
      ],
    },
  },
  {
    id: 'rows-pillars',
    label: 'rows3: три опоры, 4 строки (предел)',
    request: {
      frameTitle: 'Три опоры Pro',
      footer: 'данные тарифа',
      forms: [
        settings('Скорость', [
          { emoji: '⚡', label: 'Канал', value: '1 Гбит/с' },
          { emoji: '📶', label: 'Wi-Fi', value: '6E' },
          { emoji: '📱', label: 'Мобильный', value: '5G' },
          { emoji: '📡', label: 'Роутер', value: 'в подарок' },
        ]),
        settings('Бэкап', [
          { emoji: '💾', label: 'Частота', value: '24 часа' },
          { emoji: '🗂️', label: 'История', value: '30 дней' },
          { emoji: '☁️', label: 'Копии', value: '3' },
          { emoji: '⏱️', label: 'Восстановление', value: '5 мин' },
        ]),
        settings('Поддержка', [
          { emoji: '🎧', label: 'Канал', value: 'чат и телефон' },
          { emoji: '🕐', label: 'Время', value: '24/7' },
          { emoji: '🌍', label: 'Языки', value: '3' },
          { emoji: '⚡', label: 'Ответ', value: '5 мин' },
        ]),
      ],
    },
  },
  {
    id: 'grid-plans',
    label: 'grid: четыре тарифа, 5 строк (предел)',
    request: {
      frameTitle: 'Четыре тарифа',
      footer: 'выберите свой',
      forms: [
        settings('Старт', [
          { emoji: '👤', label: 'Места', value: '1' },
          { emoji: '📁', label: 'Проекты', value: '1' },
          { emoji: '💾', label: 'Бэкап', value: '7 дней' },
          { emoji: '🎧', label: 'Поддержка', value: '9–18' },
          { emoji: '💳', label: 'Цена', value: '0 ₽' },
        ]),
        settings('Pro', [
          { emoji: '👤', label: 'Места', value: '5' },
          { emoji: '📁', label: 'Проекты', value: '50' },
          { emoji: '💾', label: 'Бэкап', value: '30 дней' },
          { emoji: '🎧', label: 'Поддержка', value: '24/7' },
          { emoji: '💳', label: 'Цена', value: '490 ₽' },
        ]),
        settings('Команда', [
          { emoji: '👤', label: 'Места', value: '10' },
          { emoji: '📁', label: 'Проекты', value: '∞' },
          { emoji: '💾', label: 'Бэкап', value: '90 дней' },
          { emoji: '🎧', label: 'Поддержка', value: '24/7' },
          { emoji: '💳', label: 'Цена', value: '990 ₽' },
        ]),
        settings('Бизнес', [
          { emoji: '👤', label: 'Места', value: '50' },
          { emoji: '📁', label: 'Проекты', value: '∞' },
          { emoji: '💾', label: 'Бэкап', value: '1 год' },
          { emoji: '🎧', label: 'Поддержка', value: '24/7' },
          { emoji: '💳', label: 'Цена', value: '2 490 ₽' },
        ]),
      ],
    },
  },
  {
    id: 'mixed-pro',
    label: 'уникальный: settings + gallery в одном body',
    request: {
      frameTitle: 'Pro в цифрах',
      footer: 'одна подписка — всё включено',
      forms: [
        settings('Главное', [
          { emoji: '⚡', label: 'Скорость', value: '1 Гбит/с' },
          { emoji: '💾', label: 'Бэкап', value: '30 дней' },
          { emoji: '👤', label: 'Места', value: '5' },
          { emoji: '📁', label: 'Проекты', value: '50' },
          { emoji: '🎧', label: 'Поддержка', value: '24/7' },
        ]),
        gallery('Бонусы', [
          { emoji: '📡', label: 'Роутер' },
          { emoji: '📶', label: 'Wi-Fi 6E' },
          { emoji: '📱', label: '5G' },
          { emoji: '☁️', label: 'Облако' },
        ]),
      ],
    },
  },
];

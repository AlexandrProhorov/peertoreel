import type { FormItem, FormSpec } from './spec.js';

/**
 * Fixtures are data, not a product catalogue: they exercise the compiler and
 * seed the lab. The model is not limited to these combinations.
 */

const NEWS: readonly FormItem[] = [
  { id: 'new', label: 'Новый тариф', body: '490 ₽ в месяц, без скрытых платежей', meta: 'сегодня' },
  { id: 'support', label: 'Поддержка 24/7', body: 'Отвечаем в чате за две минуты', meta: '2 мин' },
  { id: 'trial', label: 'Пробный период', body: '14 дней бесплатно, отмена в один клик' },
  { id: 'export', label: 'Экспорт данных', body: 'CSV и JSON в любом тарифе' },
  { id: 'audit', label: 'Аудит доступа', body: 'Журнал входов и прав' },
];

const SIDES: readonly FormItem[] = NEWS.slice(0, 2);

const RECEIPT: readonly FormItem[] = [
  { id: 'plan', label: 'Подписка', value: '490 ₽' },
  { id: 'seats', label: 'Места, 3 шт.', value: '1 470 ₽' },
  { id: 'discount', label: 'Скидка за год', value: '−20%' },
  { id: 'total', label: 'Итого', value: '1 568 ₽' },
];

const GRID: readonly FormItem[] = [
  { id: 'speed', label: 'Скорость', body: 'До 1 Гбит/с' },
  { id: 'backup', label: 'Бэкап', body: 'Каждые 24 часа' },
  { id: 'access', label: 'Доступ', body: 'Из любой страны' },
  { id: 'support', label: 'Поддержка', body: 'Круглосуточно' },
];

export const FEED_FORM: FormSpec = {
  composition: {
    entry: 'card',
    orientation: 'vertical',
    connection: 'divider',
    distribution: 'start',
  },
  slots: { title: 'Что нового', items: [...NEWS], footer: 'Обновление 2.4' },
};

export const SPLIT_FORM: FormSpec = {
  composition: {
    entry: 'card',
    orientation: 'horizontal',
    connection: 'none',
    distribution: 'between',
  },
  slots: { items: [...SIDES] },
};

export const RECEIPT_FORM: FormSpec = {
  composition: {
    entry: 'row',
    orientation: 'vertical',
    connection: 'divider',
    distribution: 'start',
  },
  slots: { title: 'Списание', items: [...RECEIPT], footer: 'Оплачено картой' },
};

export const GRID_FORM: FormSpec = {
  composition: {
    entry: 'card',
    orientation: 'grid',
    connection: 'none',
    distribution: 'start',
    columns: 2,
  },
  slots: { title: 'Что входит', items: [...GRID] },
};

export const FORM_FIXTURES: ReadonlyArray<{
  readonly id: string;
  readonly label: string;
  readonly spec: FormSpec;
}> = [
  { id: 'feed', label: 'лента', spec: FEED_FORM },
  { id: 'split', label: 'сплит', spec: SPLIT_FORM },
  { id: 'receipt', label: 'чек', spec: RECEIPT_FORM },
  { id: 'grid', label: 'сетка', spec: GRID_FORM },
];

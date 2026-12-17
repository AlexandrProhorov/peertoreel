# 2026-12-03 — Comparison Level 2

**Статус:** DONE
**Ветка:** `r2-comparison-constructor` · **План:** `docs/workspace/plans/2026-12-03-comparison-level2.md`

## Цель

Добавить количественное сравнение: пропорциональные бары, общую шкалу, позицию значения,
reference-маркер и дельту.

## Результат

- `TreeBar` с `ratio`/`referenceRatio`; рендер считает длину, координат в дереве нет.
- `valueEncoding: text | bar`; бары только для quantitative.
- Общая шкала на критерий: min/max по объектам + reference, подпись в шапке.
- Reference-маркер на дорожке; текстовая дельта и знак направления сохраняются.
- Валидация: бары без quantitative и ordinal-рейтинг с барами отклоняются.
- Рейтинг с барами выровнен: колонка объекта фиксирована 25%.
- Демо: 9 кадров, `ui:lint` 0; тесты — **580**.

## Изменённые файлы

- `scene-kit/tree/schema.ts` — `TreeBar`, `bar` в union/leaf.
- `scene-kit/tree/style.ts` — `barStyles` (track/fill/marker), `TREE_STYLE.bar`.
- `scene-kit/tree/registry.tsx` — рендер бара.
- `scene-kit/relations/comparison.ts` — `valueEncoding`, shared scale, reference, bars.
- `scene-kit/relations/comparison.spec.ts` — бары, шкала, reference, валидация.
- `lab/comparison-demo*` — 2 новых кадра; `ui-demo/cli.ts` — bar в treeText.
- ADR-0019, план, `docs/state/current.md`.

## Решения

1. Бар — длина на общей шкале, не координата.
2. Шкала общая только внутри критерия; единицы не смешиваются.
3. Reference — маркер, не второй бар.
4. Рейтинг с барами требует фиксированной колонки объекта.
5. Ordinal/categorical — текст; бары только quantitative.

## Отклонения от плана

- Стрелка направления отдельным элементом не вводилась: направление показывает знак дельты.
- Бары для temporal не делались.
- Level 3 (координаты) не начат.

## Не проверено

- Полные mp4 глазами — смотрели стиллы.
- Читаемость вторым человеком — один ревьюер.
- Модель на comparison-промпте — прогона не было.

## Блокеры и следующий шаг

- Level 3: две количественные оси и координаты — вне MVP, отдельный ADR при необходимости.
- R5: пустой низ кадра.

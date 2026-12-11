# 2026-12-03 — Comparison Level 3

**Статус:** DONE
**Ветка:** `r2-comparison-constructor` · **План:** `docs/workspace/plans/2026-12-03-comparison-level3.md`

## Цель

Добавить многомерное сравнение: две количественные оси, координаты объектов и карту компромисса,
не ломая coordinate-free дерево.

## Результат

- `TreePlot`: две оси (label/min/max/unit), 2–6 точек, quadrants.
- Нормализованные координаты только внутри plot; карточки остаются без x/y.
- `view: 'tradeoff'`; `xBy`/`yBy`; при >2 количественных критериях обязательны.
- `quadrants: 'none' | 'mid'`; mid — пороги посередине.
- Контракт plot: один plot, 2–6 уникальных подписанных точек, подписи осей.
- Inset 8% и переворот подписей у краёв: min/max точки не обрезаются.
- Демо: 10 кадров, `ui:lint` 0; тесты — **586**.

## Изменённые файлы

- `scene-kit/tree/schema.ts` — `TreePlot`, оси, точки, quadrants.
- `scene-kit/tree/style.ts` — `plotStyles`, `TREE_STYLE.plot`.
- `scene-kit/tree/registry.tsx` — рендер карты, точки, подписи, квадранты.
- `scene-kit/frames/blocks.ts` — `plot()`.
- `scene-kit/relations/comparison.ts` — tradeoff view, xBy/yBy, plot contract.
- `scene-kit/relations/comparison.spec.ts` — карта, оси, валидация.
- `lab/comparison-demo*` — 10-й кадр; `ui-demo/cli.ts` — plot в treeText.
- ADR-0019, план, `docs/state/current.md`.

## Решения

1. Plot — семантический элемент с двумя осями, не координаты на карточках.
2. `xBy`/`yBy` обязательны при >2 количественных критериях.
3. `mid` — только пороги, без подписей областей.
4. Inset и переворот подписей для видимости краёв.
5. Контракт plot отдельный от N×M-контракта.

## Отклонения от плана

- Подписи квадрантов, тренды и несколько plot в кадре не делались.
- Ссылочные точки/цели на карте не делались.

## Не проверено

- Полные mp4 глазами — смотрели стилл карты.
- Читаемость вторым человеком — один ревьюер.
- Модель на comparison-промпте — прогона не было.

## Блокеры и следующий шаг

- R5: пустой низ кадра.
- R3/R6: сигнатура/shuffle-bag и директор после comparison.

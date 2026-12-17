# 2026-12-03 — Comparison Level 1

**Статус:** DONE
**Ветка:** `feat/comparison-level1` · **План:** `docs/workspace/plans/2026-12-03-comparison-level1.md`

## Цель

Заменить comparison «две стороны × одно значение» на N объектов × M критериев с типами значений,
reference и четырьмя MVP-представлениями.

## Результат

- `comparisonSlotsSchema`: objects 2–4, criteria 1–4, полная матрица cells, reference по критерию.
- Kinds: quantitative, ordinal, categorical, boolean, temporal; значения валидируются по kind.
- Нет пустых ячеек, нет смешанных единиц; reference только quantitative/temporal.
- Derived delta/rank; ranking требует direction/ordinal.
- Представления: duel, table (objects-rows/criteria-rows), pairwise, ranking, текстовая дельта.
- Tree roles `object`/`criterion`/`cell`; контракт: `cells = objects × criteria`, порядок меток.
- Legacy `frames/build.ts` comparison не сломан: у него своя 2-card схема.
- Лабораторный промпт обновлён под objects/criteria/cells; старые comparison-планы не replayable.
- Демо: 7 кадров, все контракты зелёные, `ui:lint` 0; тесты — **573**.

## Изменённые файлы

- `scene-kit/relations/comparison.ts` — схема, композиции, контракт.
- `scene-kit/relations/comparison.spec.ts` — 15 тестов модели и представлений.
- `scene-kit/tree/schema.ts`, `facts.ts`, `frames/blocks.ts` — роли object/criterion/cell.
- `lab/comparison-demo*`, `lab/comparison-probe*` — демо и capability probe.
- `lab/compose.ts` — ловит исключения вариантов; `lab-relations.ts` — новый промпт.
- ADR-0019, план, `docs/state/current.md`.

## Решения

1. Тип значения — свойство критерия, не строки.
2. Полная матрица в MVP; отсутствие значения — отдельное решение.
3. Reference на критерий; дельта только quantitative/temporal.
4. Ordinal — отдельный kind; бары по нему запрещены.
5. Ranking без direction/rank — ошибка.
6. Цвет не кодирует величину в Level 1.

## Отклонения от плана

- Бары, общая шкала, позиция и геометрия дельты — Level 2.
- Координаты/компромисс — Level 3, вне MVP.
- Лабораторный прогон сравнений моделью не делался.
- Ratio и отсутствующие ячейки не поддержаны.

## Не проверено

- Полные mp4 глазами — смотрели 7 стиллов.
- Читаемость вторым человеком — один ревьюер.
- Модель на новом comparison-промпте — прогона не было.

## Блокеры и следующий шаг

- Таблица 2×4 по объектам ломает заголовки: транcпонированная ориентация читается лучше.
- Level 2: пропорциональные бары, общая шкала, позиция, геометрия дельты.

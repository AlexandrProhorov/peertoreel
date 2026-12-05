# 2026-12-05 — Comparison C1: пресеты стиля

**Статус:** DONE
**Ветка:** `r2-comparison-constructor` · **План:** `docs/workspace/plans/2026-12-05-roadmap-after-comparison.md`

## Цель

Вынести padding/radius/gap/fill сравнения в данные и доказать, что пресет меняет вид, но не
смысл кадра.

## Результат

- `relations/style.ts`: `COMPARISON_PRESETS` — `plate` и `plain`, у каждого геометрия,
  `plate`/`headerPlate`, плотность и заявленные affordances (`plate`/`bars`/`plot`).
- `composeComparison(slots, composition, preset = 'plate')`; `BuiltComparison` возвращает
  `preset`; варианты `RelationModule` по-прежнему строятся с `plate` — API совместим.
- В `comparison.ts` не осталось чисел стиля и литералов `fill` — только чтение пресета.
- Тесты: оба пресета × 5 views — `treeIssues` и контракт пустые; дерево без стилевых ключей
  совпадает между пресетами; плашки есть только у `plate`; статический тест запрещает числа
  `padding`/`radius`/`gap` и литералы `fill` в отношении.
- Демо 10 кейсов на пресет: `ui:lint` **0** у обоих; stills просмотрены — `plain` без плашек,
  шире зазоры, часть подписей переносится.
- Тесты **623**.

## Изменённые файлы

- `apps/render-worker/src/ui-demo/scene-kit/relations/style.ts` — пресеты стиля.
- `.../relations/comparison.ts` — композиция читает пресет.
- `.../relations/comparison-style.spec.ts` — C1.1–C1.3.
- `.../lab/comparison-demo.ts`, `comparison-demo-cli.ts` — `--preset plate|plain`.

## Решения

- Пресет меняет только fill/padding/radius/gap; значения, бары, reference-маркер и plot
  остаются семантикой.
- `plain` использует только шкалу `SPACING` (0/4/8/12/16/24), иначе дерево не проходит схему.
- Заголовки объектов/критериев без плашки в обоих пресетах (`headerPlate: false`).

## Отклонения от плана

- Нет.

## Не проверено

- Полные mp4 обоих пресетов не смотрели; просмотрены 3 stills на пресет.

## Блокеры и следующий шаг

- Блокеров нет. Дальше C2: 6 точек tradeoff, max N×M, длинные подписи — и `lint 0` на максимуме.

# 2026-12-13 — критика, архитектор и эталонный сценарий

**Статус:** DONE
**Ветка:** `feat/film-assembly` · **План:** `docs/workspace/plans/2026-12-13-critic-detailer-architect.md`

## Цель

Довести слой критики и архитектора до стабильного кадра, затем собрать эталонный
сценарий на 8 кадров разными типами и оценить потолок движка.

## Результат

- **Движок.** Текст не переносится по умолчанию (`wrap: true` — только абзац);
  одинаковые заливки плашек и нечитаемый ink поднимаются рендером
  (`normalizeFills`/`readableInk`); бары измеряются (`tree-bar`); иконки получили
  шкалу `s/m/l/xl` (24/32/48/64) и 11 именованных 3D-ассетов в промптах.
- **Architect.** `ConstructionPlan` с зонами/юнитами, `architect-check`
  (структура, бюджет, тема/поверхность, `unit-layout`), `architect-run` с
  ретраями по бюджету; корпус 12 планов + негативный фикстур (1563 > 1140).
- **Пайплайн.** Architect (normal) → Detailer (**think**) → Builder (normal) →
  Critic (геометрия, fidelity, payload, `tile`) → ремонт с предохранителями
  (принимать только лучше; вето на потерю payload и новые переносы).
- **Массовые прогоны:** 12 кадров (6 старых + 6 форм) — 12/12 собираются,
  lint 0, переносов 0; ремонт принят на 5 кадрах, отклонён на 6.
- **A/B think:** 6 форм × (normal / think-detailer / think-all). Detailer в think
  в 2 раза дороже и не режет копию; think у Architect перепридумывает кадр.
  Решение: think только Detailer.
- **Эталонный сценарий:** 8 кадров — hook (statement + 3D), set/quad, quantity,
  sequence, comparison/table, hierarchy, composite-чат, quote. Шесть типов,
  один composite ($0.004). Стиллы — `out/lab-architect/runs/story-2026-12-13/`.

## Изменённые файлы

- `apps/render-worker/src/ui-demo/scene-kit/tree/schema.ts` — `wrap`/`nowrap`, шкала иконок.
- `.../tree/style.ts` — `nowrap` по умолчанию, `resolveIconSize`.
- `.../tree/normalize.ts` (+ spec) — контраст плашек и текста.
- `.../tree/TreeScene.tsx` — нормализация перед рендером.
- `.../lint/probe.tsx` — измерение баров.
- `.../tree/tree.spec.ts`, `style.spec.ts`, `stories/stories.spec.ts` — тесты.

## Решения

- Think — только Detailer; Architect и Builder в normal.
- Ремонт по умолчанию выключен, включается флагом и только с вето-правилами.
- `zoom` не является fit-рычагом: измерения при 1.35 идентичны.
- MZB к relation-кадрам не подключён — relation не форма; вынесено в план.
- Биты получают один 3D-ассет как смысловой якорь.

## Отклонения от плана

- Полный Architect-LLM пайплайн не строился: Architect заменён автором планов
  в лаборатории, проверки и раннер готовы.
- Схема `ConstructionPlan` не переносилась в `packages/contracts` — форма ещё плавает.

## Не проверено

- Рендер ролика, озвучка, ASS, переходы в эпизоде.
- Масштаб relation-кадров и MZB на 2–4 формы.
- Влияние think на стоимость фильма целиком (считались кадры).

## Блокеры и следующий шаг

- Relation-кадры занимают 20–30 % body; сравнение упирается в правый край.
- Следующий план: `docs/workspace/plans/2026-12-13-relation-scale.md`.

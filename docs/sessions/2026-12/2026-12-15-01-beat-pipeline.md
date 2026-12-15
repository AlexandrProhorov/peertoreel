# 2026-12-15 — Beat-кадры, LLM-конвейер и предел архетипов

**Статус:** IN PROGRESS
**Ветка:** `feat/beat-pipeline` (от `feat/frame-engine` @ `87bd93a`)

## Цель

Воспроизвести визуальную грамматику референсных битов (полки, панели, якоря, типографика) и собрать конвейер «тема → биты → кадр» с LLM и детерминированным билдером.

## Результат

- Эталонные 9 архетипов-кадров собраны и проходят `ui:lint` (0 violations): `panel-anchor`, `table`, `tiles`, `list-anchor`, `cards-pair`, `single-anchor`, `prompt-selection`, `pill-guide`, `carousel`.
- Движок: `share` у полок, `paddingX/Y`, `weight` у текста, `selection`-примитив, `card.border`, роли `alert/signal`, 3D-ассеты `bell/locked/gear`, `THESIS_FILL = 0.90`, правки line-height.
- Контракты стадий вынесены в `packages/contracts/src/beat.ts`: `TopicBrief`, `BeatBrief/SeriesBrief`, `ArchitectPlan`, `ArchitectFill`, `CriticResult`; дерево кадра осталось в `render-worker`.
- Конвейер `ui:beat-run`: `beats (тема → SeriesBrief) → architect-fill → detailer (DOM-линт как ворота) → critic (1 раунд ревизии) → UiEpisode`. Для проверки взяты темы `spam-calls`, `delivery-fees`, `job-offer` (по 5 битов): Critic accept, `ui:lint 0`, 202 теста contracts, 855 тестов render-worker.
- Разнообразие: `seriesArchetypeOrder` — seeded shuffle-bag на все 9 архетипов, внутри 5-битной серии 5 уникальных архетипов; fallback на следующий свободный архетип.
- Коммиты в `feat/frame-engine`: `5e44754` (эталоны/движок), `87bd93a` (architect/detailer/critic).

## Изменённые файлы (не закоммичено)

- `packages/contracts/src/beat.ts`, `beat.spec.ts`, `index.ts` — контракты битов.
- `apps/render-worker/src/ui-demo/pipeline/` — стадии и оркестратор.
- `apps/render-worker/lab/beat/{topics,prompts}/`, `src/ui-demo/lab/beat-topic-cli.ts` — темы, промпты, CLI.
- `apps/render-worker/src/ui-demo/scene-kit/beats/` — libre-контракты, архетипы, тесты; удалены лабораторные `beat-pipeline-cli.ts`, `beat-series-cli.ts`.
- `docs/state/current.md`, `SESSION_LOG.md`, `LEARNING.md`.

## Решения

- Семантика отношений остаётся внутри блоков; `ArchitectFill` пишет только theme/thesis/intents, геометрию и `kind` держит контракт.
- Код владеет разнообразием серии (колода, запрет соседних повторов, fallback), DOM-линт — ворота качества; Critic — отдельная стадия.
- **Открытый вывод:** архетип-шаблоны не дают свободы (3 темы на seed 7 — одна и та же колода и структура); следующий срез — свободная композиция кадра, архетипы только как few-shot/фикстуры.

## Отклонения от плана

- Озвучка/монтаж отложены как не относящиеся к проверке визуальной системы.
- Свободный `FramePlan` и параметрические блоки ещё не реализованы.
- Один эмодзи в кадре `delivery-fees` отрисовался пустым квадратом (редкий глиф) — нужен список проверенных иконок/эмодзи.

## Не проверено

- Реальный путь `Critic → revise` (во всех прогонах `accept` с первого раунда).
- 9-битная серия (вживую максимум 5/9 архетипов).
- Свободная компоновка без архетипов.

## Блокеры и следующий шаг

- Не закоммичены изменения конвейера/контрактов/разнообразия — нужен коммит после ревью.
- Следующий срез: `FramePlan` как свободная композиция (полки/слои/группы/якоря/вызовы отношений с параметрами), Architect сочиняет кадр с нуля, архетипы убрать из рантайма в `examples`/тесты; проверять `anchor left/right`, `carousel 4`, `list 3`, разные сигнатуры на одной теме.
- План следующей сессии: `docs/workspace/plans/2026-12-16-free-frame-composition.md`.

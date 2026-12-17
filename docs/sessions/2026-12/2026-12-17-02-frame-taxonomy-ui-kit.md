# 2026-12-17 — Структурная таксономия кадров и UI-кит

**Статус:** DONE
**Ветка:** `feat/beat-pipeline` · **План:** `docs/workspace/plans/2026-12-17-frame-taxonomy-ui-kit.md`

## Цель

Сделать категории кадров структурными: `explainer` — свободный composite/text,
`visual-helper` — plan-level `ui`-элемент с model-authored композицией из кирпичей,
`relation-template` — hero-отношение; отделить роль фильма и починить повтор хуков в Critic.

## Результат

- `packages/contracts/src/beat.ts`: `frameUiItemSchema` (`artifact` — открытый ярлык,
  `blueprint` — `CompositeNode`, без субтипов и движковых шаблонов), `FILM_BEAT_ROLES`,
  `criticIssueSchema.otherBeatId` и вид `ui`. `ui` разрешён только в body и один на план.
- `scene-kit/beats/architect.ts`: `actualCategory(plan)`, `heroRelation(plan)` (≥50 % body
  или единственное содержимое body), адресные ошибки `category:*`/`ui:<id>`/`ui:body`;
  `assembleFramePlan`/`compileBeat`/сигнатуры/иконки поддерживают `ui`.
- `scene-kit/beats/ui.ts`: общая UI-грамматика (`uiBlueprintSignals`, `uiBlueprintIssues`):
  поверхность/повторы, интерфейсные строки/поля, аффордансы, иерархия текста; generic
  `composite` отклоняется. `uiSkeleton`/`uiArtifactKey` для анти-повтора.
- Пайплайн: `role` назначается явно в `--film` (`hook`, `text-beat`, `composite-beat`,
  `helper-beat`), пишется в отчёт/метрики; `ui`-скелет и артефакт не повторяются в серии;
  Critic получает `role`/`category`, не считает hook-vs-hook `repeat` (фильтр
  `filterHookRepeats`), проверяет узнаваемость `ui` без подписи.
- Промпты `architect-system`, `detailer-system`, `critic-system` обновлены под новую
  структуру и открытый `ui`-элемент.
- Фикстуры `ui:lab-beat-free`: 8 кадров, добавлены `ui-chat` и `ui-calendar` (holdout),
  `ui:lint 0`. Живой прогон `ai-reverse-engineering --film` seed 7: Critic `accept` (2 раунда),
  `ui:lint 0`, 7/7 сигнатур, 3 категории, 2 UI-артефакта/скелета; контактный лист и метрики
  в `out/render/ai-reverse-engineering-film-seed7-v2-*`.
- Контрольный прогон `--film`: `spam-calls`, `delivery-fees`, `job-offer` × seed 7 и 11 —
  6/6 Critic `accept` с 1-го раунда, `ui:lint 0`, 7/7 сигнатур, 2 разных UI-артефакта и
  скелета в каждом фильме; отчёты, метрики и эпизоды в `out/render/<topic>-film-seed<seed>-*`.
  По ходу прогонов исправлены: числовые строки `weight`, эмодзи в `icon.name`, лимит
  `segment.text` 36, адресные подсказки по категории и запрет повтора UI-иконок.
- Тесты: contracts 206, render-worker 850, typecheck/lint зелёные.

## Изменённые файлы

- `packages/contracts/src/{beat.ts,beat.spec.ts}`
- `apps/render-worker/src/ui-demo/scene-kit/beats/{ui,plan,architect,compile,frame-plan.spec}.ts`
- `apps/render-worker/src/ui-demo/pipeline/{architect,detailer,critic,run,pipeline.spec}.ts`
- `apps/render-worker/src/ui-demo/lab/{beat-free-cli,beat-metrics-cli}.ts`
- `apps/render-worker/lab/beat/prompts/{architect-system,detailer-system,critic-system}.md`
- `docs/workspace/plans/2026-12-17-frame-taxonomy-ui-kit.md`, `docs/state/current.md`,
  `SESSION_LOG.md`, запись сессии.

## Решения

- Модель собирает `ui` из кирпичей; закрытые субтипы и движковые шаблоны не вводятся.
- Канонический вид артефакта допустим, но не как готовый шаблон; анти-повтор — в пределах
  одной серии/фильма, не глобальная уникальность.
- Готовые `ChatReconstruction`/`RECEIPT_FORM` остаются для своих задач и не подставляются
  как `ui`-шаблоны.
- Роль фильма — отдельное поле пайплайна, не часть визуальной категории.

## Отклонения от плана

- Вместо трёх зашитых субтипов (`receipt/chat/notification`) — открытый `ui` с generic
  UI-грамматикой и holdout-артефактом в тестах/фикстурах.
- Живой прогон `ai-reverse-engineering --film` seed 7 первый раз упал на схеме длинной
  строки футера; повторный прогон прошёл и дал `accept` на 2-м раунде (Critic нашёл
  выдуманные имена в helper-кадрах и потребовал правку).
- Контрольные прогоны сначала падали на хрупкой схеме (длина `segment`, enum-цвет/ось,
  эмодзи в `icon.name`, строка `weight`, повтор иконки в строках UI, hero-relation в
  explainer); после нормализации и уточнения промптов/подсказок все 6 прогонов прошли.
  Один повтор `job-offer` seed 11 прошёл после пересборки плана (без правок кода).

## Не проверено

- Финальный mp4/озвучка/монтаж/публикация — вне scope.
- Глобальная уникальность UI-артефактов между разными темами не измерялась и не требуется.

## Блокеры и следующий шаг

- Блокеров нет; следующий срез не назначен.

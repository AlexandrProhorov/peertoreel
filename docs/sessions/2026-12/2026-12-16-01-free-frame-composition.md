# 2026-12-16 — Свободная композиция кадра вместо архетипов

**Статус:** DONE
**Ветка:** `feat/beat-pipeline` · **План:** `docs/workspace/plans/2026-12-16-free-frame-composition.md`

## Цель

Заменить выбор зашитого архетипа свободным `FramePlan`: LLM-Архитектор сочиняет кадр с
нуля из полок/элементов/отношений; архетипы — только фикстуры; проверить параметры кадра.

## Результат

- Контракт `framePlanSchema` в `packages/contracts/src/beat.ts`: полки (`flow stack|row`,
  `share`, `gap/align/justify/padding`), элементы `thesis` (ровно один), `block`
  (`kind/count/intent`), `relation` (`relation/variant/intent`), `decor` (`rule/pill/gap`);
  лимиты `count` по видам (cards 2–5, list 2–4, tiles 4, anchor 1–2, selection 1–2).
- `archetypeId`, колода, `composeArchitectPlan`, `archetypeSkeleton`, `blockShelfIndices`,
  `requireArchetype` удалены из рантайма. `archetypes.ts` перенесён в фикстуру
  `src/ui-demo/lab/beat-archetypes.ts`; ядро (`scene-kit/beats`, `pipeline`) не импортирует
  фикстуры (тест границы).
- Архитектор: `pipeline/architect.ts` + `architect-system.md`/`architect-user.md` —
  свободный план, меню отношений строится из реестра, ограничения разнообразия (seed —
  только запрет повтора сигнатуры/темы/угла соседа, не выбор шаблона).
- Детейлер: `pipeline/detailer.ts` заполняет `blocks` по `id` и `relations` слотами;
  билдер `assembleFramePlan` + `compileBeat` детерминирован, считает макро-сигнатуру
  после сборки, ошибки адресные (`BeatAssemblyError`, `RelationSpecError`).
- Отношение `orbit` (`relations/orbit.ts`, сетка 3×3: центр — value-плашка, 3–6 спутников)
  добавлено в реестр; существующие отношения — готовые фрагменты по вызову из плана.
- Фикстура `ui:lab-beat-free` (`lab/beat-free-cli.ts`): `anchor-left`, `anchor-right`,
  `carousel-4`, `orbit` — `ui:lint 0`; 9 эталонов `ui:lab-beat` — `ui:lint 0`.
- Тесты почищены: удалены `architect.spec.ts`, `compile.spec.ts`, `series.spec.ts`;
  добавлен один `frame-plan.spec.ts` (сборка, ошибки, орбита, левый/правый якорь,
  нормализация долей, граница фикстур) + обновлён `packages/contracts/src/beat.spec.ts`.
  Проверки: contracts 203, render-worker 838, typecheck/lint зелёные.
- Живой прогон `spam-calls` × seed 7 / 11 / 23: Critic `accept` с 1 раунда, DOM-линт 0;
  уникальных макро-сигнатур 4/5, 5/5, 5/5; токены 77 032 / 89 399 / 57 835; стиллы
  seed 23 отрендерены, 2 кадра (ad-tag, revoke-consent) проверены глазами. Для широких
  строк в узких карточках усилена диагностика detailer (5 попыток, wrap/split hint).
- После усиления: `runArchitectStage` детерминированно отклоняет повтор любой уже
  собранной сигнатуры серии (`frameSignature` = `macroSignature`), `designBeat` даёт
  Архитектору один пересбор плана при ошибке Детейлера; Детейлер получает JSON Schema
  слотов и подсказку контракта для `quantity`/`comparison`.
- Живой прогон после усиления: `delivery-fees` seed 7/11 (5/5, 5/5; 54 763 / 61 771
  учтённых токенов) и `job-offer` seed 7/11 (5/5, 5/5; 56 738 / 53 550); Critic
  `accept`, `ui:lint 0` на всех четырёх эпизодах. `story-2026-12-13` найдена в
  `apps/render-worker/out/lab-architect/runs/story-2026-12-13` (stills/measure/script,
  без episode).

## Изменённые файлы

- `packages/contracts/src/{beat.ts,beat.spec.ts}` — свободный план вместо архетипного fill.
- `apps/render-worker/src/ui-demo/scene-kit/beats/{plan,architect,compile,series}.ts`,
  `frame-plan.spec.ts`; `scene-kit/relations/{orbit.ts,registry.ts}`.
- `apps/render-worker/src/ui-demo/pipeline/{architect,detailer,critic,run}.ts`;
  `scene-kit/beats/compile.ts` (`frameSignature`).
- `apps/render-worker/src/ui-demo/lab/{beat-archetypes.ts,beat-free-cli.ts,beat-reel-cli.ts}`.
- `apps/render-worker/lab/beat/prompts/{architect-system,architect-user,detailer-user,detailer-system}.md`;
  удалены `architect-fill-{system,user}.md`; `pipeline/detailer.ts` — 5 попыток и
  hint про split/wrap для широких строк.
- `apps/render-worker/package.json` (`ui:lab-beat-free`), `docs/state/current.md`.

## Решения

- Свобода через полки/поток/доли/элементы/вызовы отношений; координат и цветов в плане нет.
- Единственные готовые сложные формы — отношения; блоки — только `kind/count/intent`.
- Тезис — элемент плана (может стоять на любой полке), а не отдельный обязательный слот.
- Seed — ограничитель, сигнатура считается по собранному resolved-плану.
- Старые вкусовые проверки геометрии (`wideKinds`, фиксированные проценты) убраны из
  архитектора; остались структурные проверки + DOM-линт и Critic.

## Отклонения от плана

- `story-2026-12-13` найдена как каталог стиллов/measure/script, но без `episode.json`:
  повторный линт старого baseline невозможен без пересборки.
- Отдельный `ui:lint` CLI прогнан на seed 11/23 `spam-calls` и всех эпизодах
  `delivery-fees`/`job-offer`; у seed 7 `spam-calls` эпизод перезаписан до CLI-проверки
  (все биты прошли тот же DOM-линт в стадии detailer).
- Счётчик токенов в отчёте не включает упавшие попытки detailer (их usage теряется
  при исключении из `runDetailerStage`).
- Рендеры перенесены в плоскую `apps/render-worker/out/render`; старые дубли
  `out/lab-beat/render`, `out/lab-beat/topics/*/render`, `out/lab-beat-free` удалены.
  `ui:beat-recompile` пересобирает эпизоды тем из сохранённых артефактов без LLM;
  `compileShelf` даёт `paddingX: 32` полкам с контентом по умолчанию.
- По ревью стиллов исправлены: игнор `share` в row-полках (перекрытие карточки и
  selection), перенос длинных selection в узкой колонке + правило промпта, поля 32 px
  у thesis-плашки (`THESIS_FILL=0.85`), центрированный `orbit` без пустой левой
  колонки и растянутых карточек, компактная карусель в фикстуре, запрет row-элементов
  с долей <34 % в проверке плана.
- Фильм по смысловым ролям (`--film`): 3 варианта хука (объясняльщик / помогатор /
  трафарет), 2 текстовых бита, композитный бит и визуальный помогатор; `category` в
  `FramePlan`; `orbit` на 6 спутников; `content` body допускает text. Прогон
  `ai-reverse-engineering --film` seed 7: 7/7 сигнатур и футеров, 3 категории,
  `ui:lint 0`, Critic `revise` (хуки дублируют тезис по замыслу).
- Срез `Free form`: plan-level `composite` item (`blueprint` из существующих кирпичей,
  собирается в `scene-kit/beats/composite.ts` без Детейлера), футер без обязательного
  `anchor+pill`, анти-повтор иконок/эмодзи по серии (гейты в Архитекторе и Детейлере),
  `ui:beat-metrics` (семейства формы, иконки, футеры, отношения). Baseline vs новый
  `ai-reverse-engineering` seed 7: `ledger` 7→1, все 5 битов вызывают composite
  (ветвление, до/после, поток), `ui:lint 0`, Critic accept; контактные листы
  `out/render/ai-reverse-engineering-seed7-{baseline-,}contact.png`. После усиления:
  футер только composite (4 формы), повторов иконок 0 (включая внутри кадра),
  `relation:sequence/steps` и `relation:comparison/duel` реально вызваны,
  `footer-template` отклоняет иконочный футер, в серии требуется хотя бы один relation.
- Срез «футерный язык»: снят `footer-template`, добавлен plan-level `text`
  (`quote|note|accent|voiceover-tail`, сегменты/accent), гейт `footer-family` запрещает
  повтор семейства футера в серии. Прогон `ai-reverse-engineering` seed 7: 5 разных
  семейств (`text:voiceover-tail`, `text:note`, `tags`, `icons`, `text:quote+block:anchor`),
  иконок-повторов 0, `sequence/steps` + `comparison/duel`, `ui:lint 0`, Critic accept.
- Увеличены шрифты/иконки/пилюли (~6–8 %, badge `label`, padding 9/18), рендеры тем
  версионируются (`-v1-*`, `-v2-*`), чтобы сравнивать прогоны без перезаписи; v2
  `ai-reverse-engineering`: 5 семейств футера (tail, anchor+note, tags, quote, anchor pair),
  `ui:lint 0`, Critic accept.
- Возвращено правило **3/10/3** и мёртвые зоны платформы: `FramePlan` теперь
  `header` / `body.shelves` / `footer`; Builder резервирует верх 160 px и низ 300 px,
  считает доли полос 3:10:3 (тезис в header, свободные полки в body, обязательный
  непустой footer), центрирует содержимое полок, а `fitThesis` учитывает высоту header.
  Темы `spam-calls`, `delivery-fees`, `job-offer` перепрогнаны с seed 11 на новом
  контракте: Critic accept, `uniqueSignatures` 5/5, `ui:lint 0`; 9 эталонов и
  `lab-beat-free` также `ui:lint 0`; все рендеры в `out/render`.

## Не проверено

- Остальные новые кадры кроме 2 просмотренных (`ad-tag`, `revoke-consent`).
- Повторный линт `story-2026-12-13` (нет episode).

## Блокеры и следующий шаг

- Сохранять usage упавших попыток detailer в отчёте, чтобы стоимость была честной.
- Добавить проверенный список эмодзи/иконок (пустые квадраты глифов).

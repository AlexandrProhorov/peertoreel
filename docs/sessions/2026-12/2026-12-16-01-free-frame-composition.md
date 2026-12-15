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

## Изменённые файлы

- `packages/contracts/src/{beat.ts,beat.spec.ts}` — свободный план вместо архетипного fill.
- `apps/render-worker/src/ui-demo/scene-kit/beats/{plan,architect,compile,series}.ts`,
  `frame-plan.spec.ts`; `scene-kit/relations/{orbit.ts,registry.ts}`.
- `apps/render-worker/src/ui-demo/pipeline/{architect,detailer,critic,run}.ts`.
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

- `story-2026-12-13` baseline-каталог в рабочем дереве отсутствует — не проверялся.
- На seed 7 ретрай по повтору сигнатуры не сменил структуру (`revoke-consent` осталась
  с тем же `row@0.6[panel+anchor]`): ограничение в промпте мягкое.
- Отдельный `ui:lint` CLI прогнан на эпизодах seed 11 и 23; у seed 7 эпизод перезаписан
  до CLI-проверки (все биты прошли тот же DOM-линт в стадии detailer).

## Не проверено

- Остальные новые кадры кроме 2 просмотренных (`ad-tag`, `revoke-consent`).
- Общий просмотр стиллов всех тем.

## Блокеры и следующий шаг

- Убрать «шаблонную» тягу модели к `0.2/0.6/0.2` и `row[panel+anchor]` жёстче:
  проверка сигнатур серии (не только соседних) или seed-вариация ограничений.
- Прогнать остальные темы (`delivery-fees`, `job-offer`) на 2–3 seed.
- Добавить проверенный список эмодзи/иконок (пустые квадраты глифов).

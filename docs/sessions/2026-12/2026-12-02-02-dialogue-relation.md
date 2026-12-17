# 2026-12-02 — R1: отношение `dialogue`

**Статус:** DONE
**Ветка:** `refactor/scene-kit-base` · **План:** M3.8.1 (`docs/adr/0018-frame-relations-constructor.md`)

## Цель

Вынести `chat` из «билдер + ветка контракта» в модуль отношения: слоты, контракт, один
вариант. Поведение и картинка не меняются.

## Результат

- `scene-kit/relations/dialogue.ts`: `dialogueSlotsSchema`, `dialogueContract`,
  `composeBubbles`, реестр `dialogue.variants = { bubbles }`.
- `scene-kit/relations/relation.ts`: контракт интерфейса `RelationModule<S>`
  (слоты + контракт + варианты).
- `scene-kit/tree/facts.ts`: сбор фактов вынесен из `frames.ts` и переиспользуется
  контрактом (`factsOf`, `isTitle`, `countTexts`, `countIcons`).
- `frames.ts` стал диспетчером: `chat → dialogueContract`, `push-list`/`comparison`
  остались на месте до R4.
- `frames/build.ts`: рецепт `chat` берёт слоты и вариант из модуля; `chatSlotsSchema`,
  `ChatSlots`, `buildChat` сохранены как алиасы.
- Тесты **479** (+5 на модуль), `typecheck`/`lint` чистые; `ui:lint` по `lab-film` — 0.

## Изменённые файлы

- `apps/render-worker/src/ui-demo/scene-kit/relations/{relation,dialogue,dialogue.spec}.ts` — новые.
- `apps/render-worker/src/ui-demo/scene-kit/tree/facts.ts` — новый.
- `apps/render-worker/src/ui-demo/scene-kit/tree/frames.ts` — диспетчер.
- `apps/render-worker/src/ui-demo/scene-kit/frames/build.ts` — рецепт на модуле.

## Решения

- Контракт проверяет семантику (`role`, `side`), поэтому он живёт в модуле отношения, а не
  рядом с одной композицией.
- Тексты нарушений пока говорят «chat»: R1 строго сохраняет поведение (включая подсказки для
  ретрая). Переименование — в R2, когда появятся варианты и станет ясно, как называть
  отношение в сообщении.
- Сбор фактов — отдельный модуль, иначе R2 упрётся в дублирование.

## Отклонения от плана

- Ёмкость варианта (`capacity`) ещё не объявлена: в R1 один вариант, поле появится в R2
  вместе с фильтрацией выбора.
- Вариант один; «сетка примера» и другие отношения — R2/R4.

## Не проверено

- Варианты `columns`/`feed` не существуют, contract-over-variants ещё не доказан.
- Полные mp4 глазами не смотрели; проверка — стиллы.

## Блокеры и следующий шаг

- Блокеров нет. R2: `columns` и `feed` в `dialogue.variants`, тест «контракт проходит на всех
  вариантах», визуальная проверка двух-трёх вариантов рядом.

## Доказательство неизменности картинки

Стиллы 120/270/420/570 совпали с базой `out/lab-film-2026-11-28/render` побайтово:
`e3303451…5995`, `e6b8a9b9…0700`, `ec86a1ab…fa16`, `8c6c15c6…77c9`.

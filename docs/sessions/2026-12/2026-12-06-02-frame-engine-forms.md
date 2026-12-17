# 2026-12-06 — Frame engine: спека формы и компилятор

**Статус:** DONE
**Ветка:** `feat/frame-engine` · **Продолжение** плана после comparison

## Цель

Сделать форму не файлом, а спекой: модель возвращает оси и содержимое, один компилятор
проверяет комбинацию и собирает кадр. Четыре формы — только фикстуры.

## Результат

- `scene-kit/forms/spec.ts` — `formSpecSchema`: `entry` (card/row), `orientation`
  (vertical/horizontal/grid), `connection` (none/divider/rail), `distribution`, `columns`,
  слоты `title/items/footer`; `formKey` для метрик.
- `forms/validate.ts` — закрытое пространство: ёмкость по ориентации (vertical 2–8,
  horizontal 2–3, grid 2–6), `divider/rail` только вертикально, `columns` только для grid,
  `row` требует `value` у каждой записи. Причины типизированы: `capacity`/`incompatible`/`missing`.
- `forms/composition.ts` — общий контур `orient / distribute / connect` над юнитами, включая grid.
- `forms/compile.ts` — `planForm` (граница модели, не бросает) и `compileForm` (единственный
  сборщик: entry → композиция → рамка); `FormSpecError`.
- `forms/fixtures.ts` — `feed`, `split`, `receipt`, `grid` только данными.
- Демо `ui:lab-forms`: 6 кадров, `ui:lint` **0**; stills: лента, сплит, чек, сетка.
- Тесты **650** (+13): схема, совместимость, ёмкость, divider n−1, ориентации, grid, row,
  «одни данные → лента и сплит», детерминизм.

## Изменённые файлы

- `apps/render-worker/src/ui-demo/scene-kit/forms/*` — новый слой.
- `apps/render-worker/src/ui-demo/lab/forms-cli.ts` — демо.
- `apps/render-worker/package.json` — `ui:lab-forms`.

## Решения

- Форма — спека, не модуль. `feed/split/receipt/grid` не участвуют в исполнении.
- Ёмкость и совместимость живут в одном валидаторе, чтобы причина отказа шла в ретрай.
- `row` без `value` — ошибка содержания, а не пустая ячейка.
- Диалог на контур не переводили: закрытый relation не трогаем до отдельного среза.

## Отклонения от плана

- Модельного меню/промпта ещё нет: сначала компилятор и фикстуры, затем меню из схемы.
- `chrome` (phone) не вводили: форма собирается без носителя.

## Не проверено

- Полный mp4 не смотрели; проверены stills feed/split/receipt/grid.
- Контраст разделителей не измерялся отдельно; `ui:lint` 0.

## Блокеров нет

- Дальше: меню из схемы для модели + один ретрай с причиной; затем носитель `chrome`
  и кадровые правила (заголовок на уровне кадра).

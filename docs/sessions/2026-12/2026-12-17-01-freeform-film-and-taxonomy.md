# 2026-12-17 — Free form: футеры, масштаб, фильм и таксономия

**Статус:** DONE
**Ветка:** `feat/beat-pipeline` · **План:** `docs/workspace/plans/2026-12-16-freeform-beacon.md`

## Цель

Довести срез свободной композиции до фильмового прогона по смысловым кадрам и
зафиксировать таксономию визуальных категорий.

## Результат

- Продолжен `Free form`: план-уровень `composite` (существующие кирпичи), `text` с ролями
  `quote/note/accent/voiceover-tail` (сегменты/accent), свободный футер с гейтом
  `footer-family` (без повтора семейства в серии), анти-повтор иконок внутри кадра и
  серии, `SAFE_ICON_EMOJIS` + гейт `icon-unknown`, `ui:beat-metrics` (семейства формы,
  иконки, футеры, отношения, композиты).
- Масштаб: шрифты/иконки/пилюли +6–8 %, badge на `label` (padding 9/18); header/footer
  центрируются по вертикали, одиночные футерные формы — по центру. Рендеры версионируются
  (`baseline`, `v1`, `v2`, `v3`, `--film`), старые копии не перезаписываются.
- Живые прогоны: `ai-reverse-engineering` v2/v3 и `delivery-fees` seed 11 v2 —
  Critic `accept`, 5/5 сигнатур, 5 разных семейств футера, 0 повторов иконок,
  `sequence/steps` / `comparison/duel`, `ui:lint 0`.
- Категории `FramePlan.category`: `explainer` (кадр-объясняльщик), `visual-helper`
  (кадр-визуальный помогатор — имитация UI), `relation-template` (кадр-отношение /
  трафарет). `orbit` исправлен на 6 спутников по кольцу (4 угла + бока, центр — value).
- Фильмовой режим `ui:beat-run --film`: 7 смысловых кадров (3 хука: explainer /
  visual-helper / relation-template; 2 текстовых; композит; помогатор). Прогон
  `ai-reverse-engineering --film` seed 7: 7/7 сигнатур и семейств футера, все 3 категории,
  `ui:lint 0`; контактный лист `out/render/ai-reverse-engineering-film-seed7-contact.png`.
- Проверки: contracts 203, render-worker 841, typecheck/lint зелёные. Коммиты:
  `52368f8`, `70088bf`, `193b6d6`, `3c9c436`, `7f1ce42`.

## Изменённые файлы

- `packages/contracts/src/beat.ts` — `composite`, `text`, `category`, body text, `FRAME_CATEGORIES`.
- `scene-kit/beats/{architect,compile,composite,plan,frame-plan.spec}.ts`,
  `scene-kit/relations/orbit.ts` (6 спутников).
- `scene-kit/typography.ts`, `tree/{schema,style}.ts` — масштаб, иконки, badge.
- `pipeline/{architect,detailer,run}.ts`, `lab/{beat-topic-cli,beat-recompile-cli,beat-metrics-cli,beat-free-cli}.ts`.
- `lab/beat/prompts/architect-system.md`, `docs/state/current.md`.

## Решения

- Свободный футер + разнообразие семейств вместо запрета `footer-template`.
- Иконки — только 3D-имена или проверенный список эмодзи; без повторов в кадре/серии.
- Категория — визуальное семейство; роль в фильме (`hook/text/composite/helper`) — отдельная ось.
- Хуки-варианты используют один бриф: Critic не должен считать их повтор между собой.

## Отклонения от плана

- Таксономия существует только как метка: `visual-helper` неотличим от `explainer`,
  потому что нет UI-кита и структурных гейтов категории.
- Critic вернул `revise` на фильме из-за повторов между вариантами хуков.
- `beat-text-2` с текстовой ролью всё же собран как composite-карточки.

## Не проверено

- UI-кит помогаторов (чек/чат/табло/уведомление) и проверка категорий по структуре.
- Озвучка и `voiceover-tail` как произносимая реплика (тайминги не подключены).

## Блокеры и следующий шаг

- План новой сессии: `docs/workspace/plans/2026-12-17-frame-taxonomy-ui-kit.md` —
  структурные категории, UI-кит помогаторов, hero-гейт отношений, роли фильма,
  отдельная логика Critic для хуков. Озвучка отложена.

# ROADMAP

Статусы: `TODO` · `DOING` · `BLOCKED` · `DONE`.
Оценки — планировочные, не измерения.

## Обзор

| ID | Milestone | Результат | Оценка | Статус |
|---|---|---|---|---|
| M0 | Walking Skeleton | Монорепо, infra, contracts, API+web, auth, CI | 30–45 ч | DONE |
| M1 | Publish Risk Spike | Один MP4 → R2 → private TikTok post → статус | 20–35 ч | DOING |
| M2 | Factory Core | Тема → research → script → TTS → visuals → render → QC → review → MP4 | 70–110 ч | DOING |
| M3 | Animated Factory | Storyboard (JSON) → продюсеры сцен (Remotion / image / AI video) → гибридный анимированный ролик | 60–90 ч | DOING |
| M4 | Quality & Ops | Стиль-пресеты, vision QC, cost ledger, music/ducking, ручная замена сцен | 40–60 ч | TODO |
| M5 | Scale & Monetization | Batch, A/B, analytics, multi-platform | 40–80 ч | TODO |

MVP = M0 + M2 + manual export. M1 — опциональный risk spike. M3 — производство оригинальных
анимированных видео вместо стоковых клипов (исследование
`docs/workspace/research/2026-11-08-ai-video-production-research.md`, план —
`docs/workspace/plans/2026-11-08-animated-factory-plan.md`; оба файла локальные, `docs/workspace/`
в `.gitignore`). Прежние M3/M4 перенумерованы в M4/M5 (содержание сохранено).

## M0 — Walking Skeleton

| ID | Задача | Owner | Статус |
|---|---|---|---|
| M0.1 | Workspace, git, CI baseline | агент | DONE |
| M0.2 | Contracts package | пара | DONE |
| M0.3 | Local infrastructure | агент | DONE |
| M0.4 | API skeleton, DB, health | вы | DONE |
| M0.5 | Web shell и health page | агент | DONE |
| M0.6a | Worker, BullMQ, ping job | вы | DONE |
| M0.6b | SSE progress + web ping UI | пара | DONE |
| M0.7 | Auth и sessions | вы | DONE |
| M0.8 | Error model, observability, CI gates | пара | DONE |
| M0.9 | Render spike | агент | DONE |

## M0 acceptance

- `pnpm install` проходит.
- `pnpm infra:up` поднимает Postgres, Redis, S3.
- `pnpm db:migrate` применяет миграции.
- `pnpm dev` поднимает API, web и worker.
- `/api/v1/health/live` и `/api/v1/health/ready` работают; readiness проверяет Postgres,
  Redis и наличие worker'а.
- `POST /api/v1/system/ping` ставит job, worker обрабатывает, статус и SSE-прогресс читаются.
- Web показывает статус API/Postgres/Redis/Worker.
- `pnpm check` зелёный.
- CI workflow повторяет локальные гейты (install → migrate → lint → typecheck → test → build).
- Секретов в репозитории нет: `.env` в `.gitignore`, в репозитории только `.env.example`.

**M0 закрыт 2026-11-05.** Локально проверено: `pnpm install --frozen-lockfile`,
`pnpm db:migrate`, `pnpm check` (134 теста), `/health/ready` → 200 с `worker: up`,
ping job → `completed` за ~0.5 с.

## M1 — Publish Risk Spike (в работе)

| ID | Задача | Статус |
|---|---|---|
| M1.1 | Publish card + manual export (без TikTok API) | DONE |
| M1.2a | TikTok OAuth, token vault, `/accounts`, upload spike | DONE |
| M1.2b | Очередь `publish` + кнопка в publish card + статус-поллинг | DONE |
| M1.2c | Webhooks, rate limiter, per-card account selection, auto-publish | TODO |

**M1.1 закрыт 2026-11-06.** Проверено: миграции `0005`/`0006` (enum `publish_card_state`,
`publish_cards`, unique `run_id`, check `is_aigc = true` и длины title, backfill существующих
run'ов); `pnpm check`; живые запросы — 401 без сессии, 404 без карточки, upsert с
`isAigc: false` сохраняет `true` и нормализует хештеги, PUT вне `SCHEDULED/PUBLISHING` → 409,
прямой переход в `PUBLISHING` → 409, повторная отметка экспорта не двигает `exported_at`,
`downloadUrl` отдаёт `Content-Disposition: attachment`; одноразовый run прошёл
`REVIEW → SCHEDULED` (карточка создана автоматически) и `manual-publish` (две audit-записи,
`PUBLISHED`). Пользователь скачал черновик из браузера и вручную опубликовал его в приватном
TikTok-аккаунте; отдельно кнопки «Скопировать текст»/«Скачать JSON» не проверялись.

**M1.2a закрыт 2026-11-08.** Сделано: `packages/tiktok` (OAuth + PKCE, `TokenCipher`
AES-256-GCM, chunk planner, классификация ошибок), миграция `0007` (`tiktok_accounts`), API
`/accounts/tiktok` (authorize/callback/list/disconnect/creator-info), refresh с ротацией под
Redis-локом, web `/accounts`, CLI `tiktok:spike` (`FILE_UPLOAD`, `SELF_ONLY`). Живая проверка:
sandbox-аккаунт `@arapashwb55` подключён через HTTPS-туннель и PKCE; `creator_info/query`
вернул доступные privacy options; spike загрузил draft 28 125 877 байт двумя чанками,
`status=PUBLISH_COMPLETE`, `publish_id=v_pub_file~v2-1.7705630733150406678`. `post_id` пустой —
это ожидаемо для `SELF_ONLY` (непубличный пост). Карточка сохранила `publish_id`, run остался
в `SCHEDULED`; очередь и кнопка публикации — M1.2b.

**M1.2b закрыт 2026-11-08.** Добавлены очередь `publish` (детерминированный job id), API
`POST/GET /runs/:id/tiktok-publish`, worker-процессор с переходами
`SCHEDULED → PUBLISHING → PUBLISHED/FAILED`, возобновление по `publish_id` без дубля поста и
кнопка «Опубликовать в TikTok» в publish card с сохранением формы, прогрессом и поллингом.
Живой прогон на run `5a931675-aa79-4748-beb6-bede83a8eb53`: job completed, run `PUBLISHED`,
карточка `published`, `post_id=7705631453408808000`. Ограничение: `post_id` приходит JSON-числом
int64 и может терять точность; webhooks вернут строку. Webhooks, rate limiter, выбор аккаунта
и автошедулинг — M1.2c.

## M2 — Factory Core (в работе)

| ID | Задача | Статус |
|---|---|---|
| M2.1 | Storage + artifacts + S3 | DONE |
| M2.2 | Стадии `script` и `voiceover` в очереди | DONE |
| M2.3 | Стадия `render` до `REVIEW` | DONE |
| M2.4 | Стадия `visuals` (Pixabay, кеш 24 ч, fallback) | DONE |
| M2.5 | QC + review gate (`qc_report`, проверки, verdict) | DONE |

**M2.4 закрыт 2026-11-05.** Проверено: `pnpm check` (228 тестов), живой прогон
`VOICE_READY → VISUALS_READY → REVIEW` с 8 Pixabay-клипами, повторный запуск visuals без
дублей, `draft.mp4` 1080×1920/30 fps из реальных сцен.

**M2.5 закрыт 2026-11-05.** Живой QC на dog-run: `qc_report` создан, verdict `warn`
(true peak −1.0 dBTP), duration/sync/stop-words/AIGC/readability — pass; run остался в
`REVIEW`. «Одобрить» доступно только при наличии отчёта и не при `fail`.

**M2 — ядро фабрики работает** (тема → черновик → QC → review). Остатки перенесены:
retry/next-candidate Pixabay → M4.6, ручная замена сцены → M4.4, cost ledger → M4.3.

## M3 — Animated Factory (в работе)

Переход от стоковых клипов (Pixabay) к оригинальным анимированным видео. Порядок слайсов
пересобран 2026-11-10 после read-only аудита: сначала data-driven renderer и режиссёрские
рецепты, затем сквозная история на двух темах, и только потом asset library, AI-генерация и
production hardening. Причина — не строить очередь и asset system до того, как доказана
визуальная связность. Решения: `docs/adr/0014-m3-renderer-first-roadmap.md` и
`docs/adr/0015-subject-assets-and-mvp-formats.md`. Контракт
раскадровки и базовая архитектура — ADR-0012; исследования:
`docs/workspace/research/2026-11-08-ai-video-production-research.md`,
`docs/workspace/research/2026-11-10-asset-pipeline-and-format-research.md`; брифы:
`docs/workspace/plans/2026-11-08-animated-factory-plan.md`; промпт ближайшей сессии:
`docs/workspace/plans/2026-11-10-m3-4-scene-recipes-session.md`.

| ID | Задача | Owner | Статус |
|---|---|---|---|
| M3.1 | Контракт раскадровки `peertoreel.storyboard.v1` + фикстура «−15°» + ADR-0012 | агент | DONE |
| M3.2 | Render worker (Remotion): bootstrap, рендер сцен-клипов из фикстуры | агент | DONE |
| M3.3 | Renderer foundation: произвольный storyboard JSON, params, local assets, явные ошибки неизвестных компонентов | агент | DONE |
| M3.4 | Scene Recipes v1: 5 рецептов × 2–3 варианта композиции + слои (вкл. local subject SVG) + starter pack | агент | DONE |
| M3.5 | End-to-end animation spike: 2 темы, DeepSeek → Remotion (+ local starter SVGs) → FFmpeg, без облачных AI-ассетов | агент | DONE |
| M3.5.1 | Episode в UI (прототип): режим run'а, две стадии `episode_plan`/`episode_render`, превью раскадровки, Pixabay-картинки, гейт сценария и ревью без QC | агент | DONE |
| M3.6a | Asset Library core: metadata/hash/variants, resolver Tier 0→cache→provider→fallback, SVG + OKLab нормализация, fake `ImageProvider`, style preset `studio_flat_2d_v1`, renderer input props | агент | DONE |
| M3.6a.1 | Asset Library persistence: `DrizzleAssetRepository` (`assets`/`asset_variants`), порт `AssetBlobStore` + S3-адаптер, `assets:import`, `render-storyboard --persist`, Testcontainers integration | агент | DONE |
| M3.6b.1 | Provider readiness: alias `key → hash`, metadata-refresh, ledger `provider_usage`, Tier 0 в палитре, скелеты Recraft/FLUX.2 без платных вызовов | агент | DONE |
| M3.6b.2 | DeepSeek SVG провайдер: `LlmJsonClient`, allowlist, ledger на attempt, `source: 'llm'`, миграция `0011`, `--provider=deepseek-svg`, пилот 10×3×3 | агент | DONE |
| M3.6b.3 | Приглушённый пресет `studio_flat_2d_v2`, скругления в промпте, `thinking: off`, пилот 10×3 (30/30, $0.0146) | агент | DONE |
| M3.6b.4 | Числовой PLAN по референсу geom-test, правила силуэта/пропорций, thinking по умолчанию (bus/palm/pirate: 9/9, $0.071) | агент | DONE |
| M3.6b.5 | Третья тема `wifi-wall` + acceptance M3.6: generated subjects (`subject/<slug>` + `fallbackIcon` + `prompt`), fallback после ошибки провайдера, ledger per attempt, budget stop-crank, `DEEPSEEK_SVG_FORCE_FAILURE`, плоская проекция (правило + санитайзер) | агент | DONE |
| M3.6b.5.1 | Структурный guard SVG: верхняя грань над корпусом и любой `transform` → invalid attempt → corrective retry → fallback; коды в `provider_usage.meta` | агент | DONE |
| M3.6b.6 | Raster-cutout: PNG-декодер `fast-png`, trim по alpha, cutout-политика 8–75 %, ветвление резолвера по encoding, persist PNG | агент | DONE |
| M3.6b.7.1 | `cartoon-character` рига: 5 эмоций, позы idle/wave, anchor, цвета в params, чистая `characterLayers`, SVG-компонент и кадры приёмки | агент | DONE |
| M3.6b.7.2 | Персонаж в рецептах: слот `character`, слой в hook-hero/fact-object/cta, эмоции директором, общий `CharacterSvg` | агент | DONE |
| M3.6b.7.3 | Аксессуары `glasses`/`scarf`/`hat` и поза `point` на z-зонах blueprint; golden без аксессуаров не изменился | агент | DONE |
| M3.6b.7.4 | Semantic layer: `CharacterPlan` (entity/strategy/accessories), роль из `scene.part`, resolver в слот `character`, demo `storyboard:from-plan` | агент | DONE |
| M3.6b.7.4.1 | Генерация частей персонажа (head/torso/hands) через `ImageProvider` — отменена: текстуры не совпадают с ригом, артефакты одежды и ладоней | агент | CANCELLED |
| M3.6b.7.5 | Identity персонажа и animal-риг (`standalone_character`) | агент | TODO |
| M3.7 | Production hardening: `scene_clip`, per-scene regeneration, `scene-render` queue, vision QC, review UI, cost | агент | TODO |
| M3.8.1 | Frame relations R1: `dialogue` как слоты + контракт + один вариант, `frame`-id как алиас (ADR-0018) | агент | DONE |
| M3.8.2 | R2 закрыт: композиция как данные, конвейер операций, пресеты с capabilities, лаборатория с `{composition, preset}`; прогон 6/6, контракт 3/3, C без нового кода, разнообразие 2/6 (доминирующая 5/6) | агент | DONE |
| M3.8.3 | R3: сигнатура кадра + seeded shuffle-bag без повторов в окне (разнообразие R2 схлопывается — следующий шаг) | агент | NEXT |
| M3.8.4a | R4a: отношения `set` (2/4/6 → row/2×2/3×2) и `sequence` (3–5 шагов); `role`/`order` как семантические поля; `grid` в реальном кадре | агент | DONE |
| M3.8.4 | R4b: `comparison` как отношение + оценка `set`/`sequence`/`dialogue` по четырём критериям (semantic/structural correctness, visual distinction, content preservation) | агент | DONE |
| M3.8.5 | R5: measure-bake со слоем `resolved` (авторское дерево не мутирует), fit без изменения смысла (`needs-replan`), 0 `tree-overflow` на 20 сценах | агент | TODO |
| M3.8.6 | R6: директор отдаёт отношение + типизированные юниты; серия 20–30 сцен (попытки, стоимость, сигнатуры) | агент | TODO |
| M3.8.7 | R7: история композиций в БД + метрики использования отношений/вариантов для управления выбором (исследование, возможно отдельный ADR) | агент | TODO |

**M3.1 закрыт 2026-11-09.** Добавлены `packages/contracts/src/json.ts`,
`timings.ts`, `storyboard.ts` (`peertoreel.storyboard.v1`), фикстура «−15°» на 6 сцен с
детерминированными `word_timings`, типы артефактов `storyboard_json`/`scene_clip`, русские
ярлыки в web и ADR-0012. `DerivedWord`/`derivedWordsSchema` перенесены из worker в contracts;
worker собирается. Проверено: contracts 102 теста, worker 96, web 124; `pnpm check` зелёный.
Никаких изменений в `visuals_json`, render/FFmpeg, API, БД, очередях и UI-страницах нет.

**M3.2 закрыт 2026-11-09.** Добавлены `apps/render-worker` (Remotion 4.0.542, React 19),
композиция `Scene`, компоненты `parallax-city`/`kinetic-typography` + общий `SceneObjects`,
fallback-маппинг для ещё не реализованных компонентов, CLI `render-fixture` и
`infra/render-worker.Dockerfile`. Фикстура рендерится в 6 беззвучных клипов
1080×1920/30/h264/`yuv420p`; 140.1 с на dev-машине, 147.6 с в контейнере;
`buildVisualConcatArgs` склеивает их в 60-секундный трек. Docker-образ с закреплённым
Chrome Headless Shell 158.0.8127.2 собирается, рендер идёт под non-root. `pnpm check` —
445 тестов. Важно: это fixture-renderer; API/worker/S3, параметры и ассеты в нём ещё не
подключены — это M3.3+.

**M3.3 — Renderer foundation (закрыт 2026-11-10).** Remotion принимает любой валидный
`storyboard.v1` (или отдельную сцену), а не только встроенную фикстуру; fixture-импорт остался
только в CLI. Итог ниже фиксирует acceptance.
- `implementation.params`/`fallback.params` доходят до компонентов; для каждого
  `componentId` есть Zod-схема параметров и дефолты в contracts.
- Семантика params явная: отсутствие params/поля → defaults; некорректное значение →
  default для этого поля + диагностическое предупреждение с path; неизвестный
  `componentId` → ошибка. Молчаливая замена некорректного входа запрещена.
- `mapping.ts` возвращает разрешённую сцену (`componentId`, `params`, `source`,
  `diagnostics`); компонент получает только `componentId`/`params` и не знает, почему
  выбран этот компонент.
- Общий video target (1080×1920/30, H.264, `yuv420p`, BT.709, без аудио) вынесен в contracts
  как спецификация; Remotion и FFmpeg мапят её в свои параметры independently. Длительность
  считается из `scene.durationSec`.
- Механизм локальных ассетов: `public/` + `staticFile` (или эквивалент в input props), без
  AI-генерации и без Asset Library.
- Неизвестный компонент не маскируется под `kinetic-typography`: если ни `implementation`,
  ни объявленный `fallback` не реализованы, рендер падает с типизированной ошибкой.
  Существующая фикстура остаётся рендерящейся за счёт явного реализованного fallback.
- CLI `render-storyboard --input <json> [--scene <idx>] [--out <dir>]`; `render-fixture`
  остаётся shortcut. В репозитории есть `examples/custom-storyboard.json`, не выведенный из
  фикстуры.
- **Acceptance:** фикстура рендерится; `examples/custom-storyboard.json` рендерится через
  CLI; изменение params видно в кадре; некорректные params дают диагностику, а не тихий
  default; неизвестный компонент даёт понятную ошибку; длительность/тайминги соответствуют
  входу; в core render path нет fixture-специфичных импортов; детерминизм проверен на
  одинаковом seed, изменении seed и независимости от порядка сцен.

**Итог M3.3.** Добавлены `storyboard.components.ts` (6 схем/defaults + per-field diagnostics),
`video.ts` (единая спецификация), resolved scene в `mapping.ts` с
`UnsupportedSceneComponentError`, param-aware `ParallaxCity`/`KineticTypography`, общий
`public/` + `staticFile` + resolver ассетов, CLI `render-storyboard`, манифест с diagnostics и
boundary test. Fixture CTA fallback переведён на реализованный `kinetic-typography`;
`image-parallax` stretch не взят (M3.6). FFmpeg/Remotion мапят video target раздельно;
цветовые флаги не добавлялись, потому что `ffprobe` уже показывает BT.709. Проверено:
`pnpm check` — 485 тестов; фикстура 143.3 с, custom 75.0 с; concat 28.0 с; одинаковый
SHA-256 для сцены в полном прогоне, одиночно и после другой сцены; изменение seed меняет
кадр; invalid params пишут diagnostics в лог/манифест; unsupported component завершает CLI
ошибкой; Docker-образ `peertoreel-render-worker:m3-3` собирается. Полная сборка с озвучкой —
отдельная проверка (см. `SESSION_LOG.md`).

**M3.4 — Scene Recipes v1.** Пять рецептов: `hook-hero`, `fact-object`, `comparison`,
`process`, `cta`; у каждого 2–3 варианта композиции. Рецепт — это способ визуально объяснить
мысль (слоты, камера, движение, допустимые примитивы), а не шаблон расположения элементов.
`SceneObjects` разделяется на переиспользуемые слои: текст/pill (вкл. HUD-чипы), частицы, свет,
overlay, персонаж, chart и `image`/`subject` (рендер локальных SVG/PNG через M3.3
`resolveAssetKey` + `assetUrl`). Добавляется небольшой локальный стартовый пакет плоских SVG без
запечённого текста в `apps/render-worker/public/assets/starter/` под showcase и будущие темы
M3.5 (ADR-0015). **Acceptance:** один storyboard смешивает ≥3 рецепта (включая предметный слот из
`starter/`); два рендера одной сцены детерминированы; ролик не выглядит как одинаковые карточки;
каталог рецептов доступен будущему DeepSeek-режиссёру.

**Итог M3.4.** Форма контракта зафиксирована в ADR-0016: `implementation.type = 'recipe'` с
`recipeId`/`variant`/`slots`, `programmatic` остаётся escape hatch. Добавлены
`packages/contracts/src/storyboard.recipes.ts` (5 рецептов × 2 варианта, slot specs, layer plan,
camera hint, `STARTER_ASSET_KEYS`/`STARTER_ASSET_CATALOG`), слот-диагностика с семантикой
`parseComponentParams`, `subject` в `sceneObjectKindSchema` и `preset: 'backdrop'` у
`kinetic-typography`. В render worker: `recipes.ts` (единственный resolution), `camera.ts`
(shot/movement/speed/parallax), слои `components/layers/*`, рабочий `image`/`subject` через
`resolveAssetKey` + `assetUrl`, manifest с `recipeId`/`variant`/slot diagnostics. В
`public/assets/starter/` лежат 12 authored SVG без `<text>`; `examples/recipe-showcase.json`
смешивает все 5 рецептов. Проверено: contracts 137 тестов, render-worker 84; showcase 78.5 с,
фикстура 135.9 с, custom 77.7 с; все клипы 1080×1920/30/h264/`yuv420p`/BT.709 без аудио;
SHA-256 сцены совпадает в полном прогоне, одиночно и после другой сцены; смена варианта меняет
кадр; неизвестные recipeId/variant/slot/assetKey дают Zod-путь и exit 1; невалидный optional
slot рендерится с diagnostics в манифесте. Камера теперь влияет на кадры fixture/custom
(`shot`/`parallax` — требование M3.4), длительности и состав сцен не менялись. Полная сборка
showcase с озвучкой и FFmpeg concat — задача M3.5.

**M3.5 — End-to-end animation spike.** Две темы: «Почему у собак мокрый нос?» и «Почему дома
строят из кирпича?». DeepSeek выдаёт `storyboard.v1` (используя каталог рецептов M3.4 и список
ключей локального стартового пакета `public/assets/starter/`), render worker рендерит сцены,
FFmpeg собирает ролик. Без облачной AI-генерации ассетов и без очереди `scene-render`: допустим
CLI/скрипт и ручная сборка существующим `buildVisualConcatArgs`. **Acceptance:** два ролика
30–60 с, ≥5 сцен каждый, связная история с предметным слоем (собака/нос, кирпич/дом), разные
визуальные сетапы, отсутствие per-topic кода; визуальный review фиксирует, что подход работает.
**Не входит:** production queue, облачный `ImageProvider`, R2 Asset Library, vision QC.

**Итог M3.5.** Добавлены `packages/contracts/src/storyboard.director.ts` (драфт 5–8 сцен:
recipeId/variant/slots, без таймингов) и CLI `storyboard:episode` в `apps/worker`:
DeepSeek → ElevenLabs (или spike-fallback) → `buildStoryboardFromDraft` → render-storyboard →
`buildVisualConcatArgs` → `renderDraft`. Промпт собирается из каталога рецептов и
`STARTER_ASSET_KEYS`, тайминги выводятся из реальной озвучки, а не из LLM. Оба ролика собраны:
«собака» — 7 сцен / 50.4 с / 86 слов, «кирпичи» — 6 сцен / 46.0 с / 75 слов; LLM с первой
попытки (2511/916 и 2512/795 токенов). Оба — 1080×1920/30, h264 + AAC, BT.709; сцены
146/137 с, concat 3.2/3.3 с, финальная сборка 6.4/5.5 с. Визуальный review: разные рецепты,
предметный слой и ASS-субтитры читаются, per-topic кода нет. Из-за исчерпанной квоты
ElevenLabs (осталось 290 кредитов) спайк озвучен `--tts google`: точные длительности сцен,
word timings — пропорциональная оценка; production-путь voiceover остаётся ElevenLabs,
провайдер записан в manifest.

**Итог M3.5.1 (прототип, 2026-11-11).** Episode — второй режим run'а, а не замена
production-пайплайна. Добавлены `runs.mode` (`pipeline`/`episode`), стадии `episode_plan`
(`DRAFT → SCRIPT_READY`) и `episode_render` (`SCRIPT_READY → REVIEW`), `GET /runs/:id/storyboard`,
чекбокс режима на странице прогонов и превью раскадровки на гейте сценария. `episode_plan`
использует DeepSeek, Google TTS и Pixabay; `episode_render` — Remotion + FFmpeg. Pixabay
закрывает только subject-слоты: сначала теги стартового ключа, затем описание сцены
(`lang: ru`), не больше двух запросов на слот. Episode-ревью не запускает QC: «Одобрить»
доступно без `qc_report`, в UI явно показано «QC не запускался»; pipeline-гейт не ослаблен.
DeepSeek-генерация ассетов (вместо Pixabay) остаётся открытым вопросом и в этот слайс не
входит.

**M3.6 — Asset Library + Asset Generator.** После spike становится видно, каких объектов не
хватает в стартовом пакете. Добавляются: общая библиотека ассетов, metadata и content hash,
версии/варианты, проверка лицензий (`commercialUse: true`), трёхуровневый `AssetResolver`
(Tier 0 локальный стартовый пакет / кэш R2 → Tier 1 Recraft V4/V4.1 Vector SVG или FLUX.2
`[klein] 4B` + Vectorize → Tier 2 FLUX.2 `[klein]`/`[pro]` + BiRefNet v2 cutout), обязательная
нормализация стиля (`svgo` + OKLab квантование палитры в `style.assetPalette`, стикер-контур для
растра), параметрический rig `cartoon-character` (5 эмоций по `syncToWord` + аксессуары) и
первый style preset (`studio_flat_2d_v1`, ADR-0015). Процедурные объекты, SVG и AI-иллюстрации
сосуществуют; реальные фото и AI-схемы с текстом в flat 2D не попадают.

**M3.6 разделён на M3.6a / M3.6b (2026-11-11).** M3.6a закрывает инфраструктуру без платных
вызовов, M3.6b — реальные провайдеры и полный acceptance. Причина: в окружении M3.6a нет
`RECRAFT_API_KEY`/`FAL_KEY`, а проверять непроверенные вызовы нельзя.

**Итог M3.6a.** Добавлены `packages/contracts/src/assets.ts` (metadata, `AssetRequest`/
`AssetResolution`, порты `AssetResolver`/`ImageProvider`, typed-ошибки, `buildAssetObjectKey`),
`packages/contracts/src/style.ts` (`STYLE_PRESETS`, `studio_flat_2d_v1`), optional
`assetPalette` в `storyboardStyleSchema`, таблицы `assets`/`asset_variants` + миграция `0008`
(unique `content_hash`, check `commercial_use = true`), helper `buildAssetObjectKey` в
`packages/storage`, новый пакет `packages/assets` (SHA-256 dedup, `AssetRepository` +
in-memory fake, `TieredAssetResolver`, `normalizeSvg` с OKLab-квантованием, alpha-проверки
растра, `createFakeImageProvider`, preset→style) и renderer input props
`assets?: Record<key, { url }>` (`SubjectLayer` берёт URL из props, локальный ключ — fallback).
CLI получил `--resolve-assets [--provider=fake]`, манифест — `assets.resolutions`/`usage`;
`examples/recipe-showcase.json` переведён на `studio_flat_2d_v1`. **Проверено:** `pnpm check`
зелёный (contracts 153, assets 42, render-worker 89 тестов), showcase 79.5 с / fixture 137.1 с /
custom 78.2 с, все клипы 1080×1920/30/h264/`yuv420p`/BT.709; showcase резолвит `dog-snout` и
`scent-wave` как Tier 0 и передаёт их data-URI в props; миграция применена на локальный
Postgres, unique content hash и check `commercial_use` проверены живыми INSERT'ами. **Не
проверено:** реальные Recraft/fal.ai/BiRefNet вызовы (нет ключей), raster-cutout decode/trim,
`cartoon-character`, третья тема — это M3.6b. Подробности: ADR-0017, `SESSION_LOG.md`.

**Итог M3.6a.1.** Добавлены `DrizzleAssetRepository` в `packages/db` (транзакционный upsert
`assets` по `(key, style_id)` + вариантов по `(asset_id, variant_id)`, удаление устаревших
вариантов, маппинг `AssetRecord ↔ rows` с `buildAssetId`), порт `AssetBlobStore` +
`InMemoryAssetBlobStore`, `AssetLibraryService` (байты → строки, hash-hit без второго `put`,
presigned URL в `variants[0].url`), `S3AssetBlobStore` и `ObjectStorage.objectExists` (HEAD),
CLI `assets:import` и `render-storyboard --persist`. **Проверено:** `pnpm check` зелёный (680
тестов); `assets:import` дважды — 12 записей, второй прогон `добавлено 0, уже было 12`; БД
содержит 12 `assets`/12 `asset_variants` с content-addressed `object_key`; presigned URL отдаёт
`image/svg+xml`, SHA-256 скачанных байтов совпадает с `content_hash`; `--persist` рендерит
showcase 5 сцен (80.0 с) с `assets.persisted: true`, `ffprobe` без изменений
(1080×1920/30, h264, `yuv420p`, BT.709); provider-ассет (`--provider=fake --persist`) в первом
прогоне `tier: provider`, во втором — `tier: cache`, `cacheHit: true`, `providerRequests: 0`,
`costUsd: null`, байты в S3 совпадают с `content_hash` (регрессия «пустой объект» закрыта
тестом с репозиторием, отбрасывающим `url`); Postgres-адаптер проверен Testcontainers-тестом
(round-trip, идемпотентность, hash-hit, `listByStyle`, удаление варианта, уникальность
`content_hash`, check `commercial_use`). **Не проверено:** живой R2 (только локальный
SeaweedFS), реальные платные провайдеры — M3.6b. Hash-хит не обновляет metadata (повторный
import не перезапишет теги), persist принимает один набор байтов на запись; alias-строки key→hash
остаются предусловием M3.6b.

**Итог M3.6b.1.** Добавлены `asset_aliases` (`(key, style_id) → content_hash`, unique по
паре, без FK: удалённые байты → `null`) и append-only `provider_usage` (`cost_usd` nullable,
`run_id` FK `set null`); миграция `0010_powerful_wong.sql`. `AssetRepository` расширен
`findByAlias`/`saveAlias` (in-memory + Drizzle); резолвер в cache-tier идёт
`findByKey → findByAlias → tag-match`, поэтому второй ключ при hash-хите даёт `tier: cache`,
`cacheHit: true`, `providerRequests: 0` и провайдер не вызывается. `AssetLibraryService.persist`
пишет alias при чужом ключе и обновляет `tags`/`license`/`metadata` только когда меняется
`(key, styleId)` и каталог реально отличается (идентичный повторный импорт не пишет ничего).
Леджер пишется декоратором `recordingImageProvider` через порт `ProviderUsageWriter`;
Drizzle-писатель — `DrizzleProviderUsageWriter`; в CLI он включён в `--persist`, `cost_usd: 0`
для fake, `null` для неизмеренной стоимости. Новый `packages/providers` — скелеты `recraft`
(`recraftv4_styles_vector`, native SVG, `controls.colors` из `assetPalette`) и `flux`
(FLUX.2 `[klein] 4B`, raster): `enabled` из `RECRAFT_API_KEY`/`FAL_KEY`, без ключа
`ProviderUnavailableError` и ни одного запроса, чистые мапперы и записанные фикстуры, классификация
retryable/terminal, лицензии по политике (`recraft-terms`, `apache-2.0`, `flux [dev]`
non-commercial). 12 стартовых SVG перекрашены в `studio_flat_2d_v1.assetPalette` и хранятся
нормализованными: исключение ADR-0017 D5 снято, хэши изменились, 12 прежних объектов остались
сиротами в S3 (ключи — в записи сессии). **Проверено:** `pnpm check` зелёный (767 тестов);
`assets:import` дважды — первый прогон `добавлено 12`, второй `добавлено 0, уже было 12`, в БД
12 `assets`/12 `asset_variants`, `object_key` обновились; живой прогон alias/metadata-refresh на
Postgres+S3 (alias: `cache`, `providerRequests: 0`, 1 строка alias, запись-владелец не мутирована;
правка `tags` обновила запись без новых строк); один вызов fake-провайдера → одна строка
`provider_usage` с `cost_usd = 0`; `render-storyboard --resolve-assets --persist` (showcase, 5 сцен,
79.5 с) с `assets.persisted: true`, `ffprobe` 1080×1920/30, h264, `yuv420p`, BT.709.
**Не проверено:** реальные Recraft/fal.ai вызовы (нет ключей, это M3.6b.2), живой R2, визуальный
review перекрашенных иконок.

**M3.6b.2 — DeepSeek SVG провайдер (DONE 2026-11-12).** `DeepSeekSvgProvider` за портом
`ImageProvider` в `packages/providers`; `LlmJsonClient` в контрактах (один вызов = одна попытка,
клиент не ретраит), поэтому леджер пишется на каждый attempt: `units = prompt + completion`,
`cost_usd` = токены × тариф из env (`LLM_INPUT_USD_PER_MTOK`/`LLM_OUTPUT_USD_PER_MTOK`
обязательны при включённом провайдере; без них — fail fast, не ноль). Allowlist отвергает
`text`/`image`/`filter`/`mask`/`script`/внешние `href`/`url(...)`, лимиты ≤200 КБ и ≤500
элементов, затем `normalizeSvg`; невалидный ответ — один corrective retry, дальше
`InvalidAssetError`. `ASSET_SOURCES += 'llm'` и миграция `0011`; CLI
`--provider=deepseek-svg` требует `--persist`, чтобы расход попал в `provider_usage`.
Промпт геометрический (400×400, PLAN-комментарий, примитивы, симметрия, ≤5 цветов),
`thinking: enabled`, 3 кандидата. Пилот 10 объектов × 3 прогона × 3 кандидата:
**87/90 структурно пригодных (96.7%)**, `normalizeSvg` 87/90, `maxColorDistance = 0` во всех
успешных, факт **$0.208** за 90 вызовов, средняя латентность 18 с. Провал — `pirate` (органика)
6/9: `thinking` съедает бюджет вывода (пустой content при 16k completion-токенов); нужен
отдельный режим для органики или Recraft только для hero. Визуальный балл 1–5 остаётся за
человеком: 87 SVG и `gallery.html` в `apps/render-worker/out/m3-6b-2/pilot/`. Recraft/FLUX.2
остаются parked.

**Остаток M3.6b.** raster-cutout закрыт в M3.6b.6 (PNG decode `fast-png`, alpha occupancy
8–75 %, trim; sticker outline — отдельный срез), третья тема и полный M3.6 acceptance — M3.6b.5.
Остаётся `cartoon-character` rig с 5 эмоциями и аксессуарами. Предусловия alias `key→hash` и
выравнивание палитры 12 стартовых SVG закрыты в M3.6b.1.

**M3.6b.3 — приглушённый стиль и стоимость (DONE 2026-11-12).** Новый пресет
`studio_flat_2d_v2` (flat 2D, палитра 16 слотов: ink/surface/paper/amber/sky/coral/sage/danger,
насыщенность ~40–50%) и он же дефолт; `studio_flat_2d_v1` сохранён для старых записей. Tier 0
перекрашен `recolor:starter` (`paddingRatio: 0`, идемпотентно) и импортирован под v2; миграция
`0012` меняет только default `style_id`, старые 12 строк v1 остаются. Промпт: скругления
(`rx ≥ 8%` меньшей стороны), фоновый `<rect>` без `rx`, запрет обводки мелких деталей,
8–15 примитивов, 3–5 цветов из палитры. `thinking` выключен, `max_tokens` 1600. Пилот 10×3:
**30/30 годных**, `maxColorDistance = 0`, **$0.0146** за 30 вызовов (≈$0.00049 за кандидата,
4.7× дешевле), completion 259–1327 токенов (было 2 000–16 000), средняя латентность 3.3 с
(было 18 с). Визуальная проверка новой палитры — за человеком
(`apps/render-worker/out/m3-6b-3/pilot/gallery.html`).

**M3.6b.4 — числовой PLAN и silhouette rules (DONE 2026-11-12).** Референс
`C:\Temp\opencode\geom-test` показал, чего не хватало: PLAN — это чертёж с координатами
каждого элемента, порядком слоёв, габаритом объекта и формулой зеркала, а не описание.
Промпт переписан по этому образцу и дополнен правилами силуэта: голова/плод/солнце/мяч —
`circle`/`ellipse` (не прямоугольник), животное — `ellipse`/капсулы, техника — скруглённые
`rect`; детали внутри силуэта с отступом 8–16; окна/клавиши разделяются промежутком, а не
второй заливкой; колесо — концентрические круги разных цветов, арка шире шины; 10–18
примитивов. `thinking` снова **включён по умолчанию** (`max_tokens` 16000: рассуждение
считается в тот же бюджет, 6000 давало пустой content). A/B на bus/palm/pirate: **9/9
годных**, $0.071 за 9 вызовов (≈$0.008 с ретраями, $0.003–0.006 за кандидата), 16–115 с.
Без thinking — дешевле в 10×, но «каша» по координатам; think mode оставлен рабочим
режимом. Галерея: `apps/render-worker/out/m3-6b-5/pilot/gallery.html`.

**M3.6b.5 — третья тема и acceptance M3.6 (DONE 2026-11-13).** Тема `wifi-wall`: 7 сцен,
6 subject-слотов, 5 generated (83%), `subject/wifi-router` и `subject/brick-wall-section` →
`tier: provider`, 2 вызова, **$0.005104**. Subject-слот теперь принимает `subject/<slug>`
только с `fallbackIcon` и `prompt` (ADR-0016 D10). Резолвер продолжает в `fallbackKey` после
ошибки провайдера и учитывает реальные attempts/cost; `ProviderBudgetError` даёт
`provider_disabled_by_budget` и выключает провайдера до конца прогона. Кэш-прогон — 0 новых
строк ledger. Для детерминированной проверки добавлен `DEEPSEEK_SVG_FORCE_FAILURE=unavailable|empty`.
Первый роутер вышел с изометричной «крышкой»: директор написал «вид три четверти», хинты
перезаписывались последним слотом, провайдер ставил `Объект:` раньше запрета перспективы.
Исправлено: правило `2а` в промпте провайдера, `sanitizeSubjectPrompt`, first-wins хинтов,
промпт в `provider_usage.meta`; ассет перегенерирован. Ролик 48.7 с, 1080×1920/30, h264+aac;
галерея `apps/worker/out/m3-6b-5/gallery.html`.

**M3.6b.6 — raster-cutout (DONE 2026-11-14).** PNG-пайплайн резолвера: `fast-png` (pure JS,
вместо `sharp`), `decodePng`/`trimToAlpha`/`encodePng`; `raster-cutout` проходит alpha-окно
8–75 %, `png` — без окна, оба обрезаются по непрозрачным пикселям; hash считается по обрезанным
байтам. Резолвер ветвится по `encoding` (`utf8`/`base64`), вариант получает `.png`-ключ,
`image/png` и `metadata: { occupancy, trimmedFrom }`. Пустой cutout и непрозрачный фон →
`fallbackKey`/Tier 0. `--persist` работает без изменений. Sticker-outline и webp — отдельно.
Тесты: assets 82, fake-провайдер синтезирует `24×24` cutout, живых вызовов нет.

**M3.6b.7.1 — `cartoon-character` (DONE 2026-11-14).** Новый компонент сцены: процедурный
ведущий из плоских примитивов, 5 эмоций (neutral/happy/surprised/angry/sad), позы idle/wave,
`anchor` left/center/right, цвета в params (`accent`/`skin`/`hair`/`ink`), `bob` для дыхания.
Геометрия — чистая `characterLayers(params, frame, fps)`; React только маппит фигуры в SVG,
поэтому тесты не запускают Chrome. Приёмка: `examples/cartoon-character.json`, 5 клипов
3 с, 1080×1920/30, кадры в `apps/render-worker/out/m3-6b-7/frames/`. Аксессуары, поза `point`
и интеграция в рецепты — 7.2.

**Research 2026-11-11 (fal.ai vs Recraft, выводы для M3.6b).** Проверены официальные прайсы и
лицензии (платных вызовов нет). Корректировки к ADR-0015/E5–E6: Recraft `$1 = 1 000 units` →
V4 Styles Vector **$0.05**, V4.1 Vector **$0.08**, Vectorize **$0.01** (старые $0.055/0.088/0.011 —
артефакт чтения); FLUX.2 `[klein] 4B` на fal — **$0.005/MP** (было $0.009). Цена пригодного
ассета (r=1.4, оценка): cutout klein+BiRefNet ≈ **$0.010**, vectorized klein+Vectorize ≈ **$0.021**,
native Recraft V4 Styles Vector ≈ **$0.070**; ролик (3–5 ассетов) — $0.04–0.45. Рекомендация:
Tier 1 primary — Recraft `recraftv4_styles_vector` (`style_id` + палитра), economy fallback —
FLUX.2 `[klein]` + Vectorize (break-even: vectorized дешевле, пока его r < 3.3× r_native);
Tier 2 primary — FLUX.2 `[klein]` + BiRefNet v2 (MIT), Bria RMBG — только платный API
(self-host CC BY-NC запрещён). Self-host FLUX.2 `[klein]` (Apache 2.0) окупается с ~290
роликов/день. Важно: у Recraft V4/V4.1 нет `no_text` — «без текста» обеспечивается промптом +
пост-проверкой. Подробности, cost model 100/1 000/10 000 роликов, scorecard альтернатив и
метрики пилота: `docs/workspace/research/2026-11-11-fal-vs-recraft-for-slop-factory.md`.
Статусы M3.6a/M3.6b не меняются.

**M3.7 — Production hardening.** Отдельные `scene_clip` artifacts, per-scene regeneration,
очередь `scene-render` с payload `{runId, sceneIdx}`, vision QC ассетов и готовых сцен,
проверка повторяемости композиций, review UI, учёт стоимости и бюджета. **Acceptance:**
регенерация одной сцены не пересобирает ролик; jobs идемпотентны; vision QC ловит пустые,
off-style и нечитаемые сцены; стоимость генерации записана.

**M3.8 — Frame relations и конструктор кадров (план 2026-12-02, ADR-0018).** Проблема:
единица выбора — `frame id`, и у кадра один зашитый шаблон. Каждый новый приём («сетка
фактов», «сетка иконок», «цифры 2×2») требует нового кадра, разнообразие ограничено слотами и
тремя осями вариации — продукт превращается в альбом фиксированных вёрсток. Решение: единица
выбора — **отношение** (`set`, `sequence`, `comparison`, `hierarchy`, `quantity`, `dialogue`,
`quote`); модуль отношения = слоты + контракт + 2–3 варианта композиции **с объявленной
ёмкостью** (comparison — ровно две стороны, sequence — 3–5 шагов, set — до 6 плиток), поэтому
planner не выбирает вариант, куда контент не помещается. Отношение объявляет и **правило
чтения**: например, `dialogue` — единая последовательность реплик, визуальный порядок совпадает
с порядком реплик, разбиение на параллельные группы запрещено. Правило семантическое, не
layout-специфичное: любая композиция, сохраняющая чтение, легальна. R2 (2026-12-02) показал
границу: **composition variety** (тот же смысл, другая раскладка) отличима от **semantic
variety** (разные способы выразить информацию); первое доказано, второе проверяет R4-lite.
Контент приходит **типизированными
юнитами** (`text`, `number`, `icon`): число — это число с форматом, а не строка, чтобы `2 500`
не стало `2 000` при переносе или обрезке. Вариант и разнообразие выбирает код из seed
(shuffle-bag, без повторов сигнатур в окне). Стиль — пресет **фильма**: он задаёт вид
(палитра, радиусы, типографика, плотность) и **полы читаемости** (минимальный кегль,
межстрочность, контраст, минимальная цель тапа), ниже которых fit не опускается; `ui:lint` их
проверяет. Качество вёрстки — инварианты + **measure-bake**: измерение даёт отдельный слой
`resolved` (авторское дерево не мутирует и остаётся без координат), где `metrics[]` (что
увидел измеритель) и `geometry[]` (что посчитал resolver) разделены. Ключ `resolved` — не хэш
дерева, а `hash(authoredTree, presetId+version, viewport, fontFamily+fontVersion,
typographyVersion, measureEngineVersion, resolvedSchemaVersion)`: смена шрифта или пресета
делает старый `resolved` недействительным. Рендер читает дерево + `resolved`. Fit меняет только геометрию:
размеры, переносы, кегль в диапазоне пресета и выбор **заранее разрешённого варианта того же
отношения**; менять контент, отношение или вариант «на лету» он не может. Не влезло —
`needs-replan` с причиной («не помещается при плотности X»), решение принимает planner; любая
правка текста — отдельная явная попытка, а не тихая обрезка. История для серии («следующий
ролик про подписки не повторяет прошлый») — состояние в БД (темы → сигнатуры, пресеты,
использование отношений), а не файл-история в рендерере. Трек вырос из лаборатории ui-demo
(`refactor/scene-kit-base`: дерево layout/element, `tree/style.ts`, контракты по
`role`/`side`, 474 теста, стиллы «до/после» совпали побайтово). **Acceptance M3.8:** контракт
проходит на всех вариантах отношения; ёмкость фильтрует выбор до seed; compose детерминирован
по seed; в окне фильма нет повторных сигнатур; `resolved`-слой привязан к ключу (дерево +
пресет + viewport + шрифт + версия измерителя), не меняет авторское дерево и устаревает при
смене любого из входов; 0 `tree-overflow` на 20 сценах без правок контента; серия 20–30 сцен с
замером попыток, стоимости и числа уникальных сигнатур. **Открытый вопрос (R7):** метрики
использования отношений/вариантов и механизм управления выбором в промпте — иначе ролики и
LLM снова начнут повторять один приём. **Порядок выполнения (согласован 2026-12-02):** R1 → R2 → R4 → R5 → R3 → R6 → R7 — сначала
доказываем semantic variety, потом индустриализуем качество: идеально измеренный кадр, который
выражает не то отношение, всё равно плохой кадр. **R4a закрыт (2026-12-02):** `set` утверждает
равноправие (2/4/6 → строка/2×2/3×2, плитки без `role`/`order`), `sequence` утверждает порядок
(3–5 шагов, `role: 'step'` и `order`, контракт отвергает пропуск, дубль и перестановку). Порядок
стал семантическим полем, а не эвристикой; `grid` впервые отрендерен реальным кадром.
**Критерии R4b:** semantic correctness (кадр выражает заявленное отношение), structural
correctness (дерево проходит контракт без правок и удалений), visual distinction (отношения
читаются как разные способы подачи), content preservation (все смысловые единицы сохранены,
числа и факты не изменены). **Лаборатория `lab-relations.ts` (2026-12-02):** модель выбирает
отношение сама; серия из трёх тем / 9 кадров ($0.0020) — все числа сохранены, лишних нет,
контракты 9/9, после фикса композиции `ui:lint` 0. Но `dialogue` выбирается только на
разговорной теме, числа повторяются между кадрами, есть кадры с неверным отношением (`set` для
«что входит», `sequence`, где шаг — факт) и заголовок, повторяющий реплику. Вывод: механика
работает, следующий фронт — директор (выбор отношения и переформулировка). R5 (fit) — после
этого.

**R2 переоткрыт (2026-12-03).** Прежняя проверка была круговой: два наших варианта проходили наш
же контракт, независимой композиции не было; правило порядка — эвристика по типу контейнера, а в
семантическом контракте остался `maxWidth ≤ 75`. Новая постановка R2: **композиционный язык из
операций над последовательностью реплик** (ориентация, склейка соседних реплик, связь,
распределение, фокус участника) плюс пресет. Авторство (`side`), визуальный фокус участника
(`speakerHighlight`) и содержательный акцент (`emphasis`) — разные понятия: в чате фокус
показывается заливкой всех реплик участника, а `emphasis` при включённом фокусе не рисуется.
Модель выбирает значения, код валидирует комбинацию по совместимости и affordance пресета,
собирает дерево и проверяет смысл. Приёмка — три кадра: два известных и третий — комбинация,
выбранная моделью, собранная без нового кода; отдельно фиксируются структурная корректность,
попадание в область и читаемость. Результаты R4a/R4b до закрытия R2 считаются исследовательскими.

**Ревизия R2 и результат (2026-12-03).** Вертикальная ёмкость диалога 2–8, горизонталь 2–3.
Богатый диалог из 8 реплик: A — чередование с фокусом на поддержке, B — лента с группировкой
соседних, C — единый поток с фокусом на клиенте (выбор модели). 6/6 валидных, контракт 3/3,
`ui:lint` 0; модель 6/6 заняла свободное фокус-семейство, не повторяя A/B. Матрица 108 сцен /
9 эпизодов — 0 нарушений. Транскрипт остаётся пробелом (нужны секции, а не склейка). Число
уникальных ключей — не метрика: у диалога естественно 4–5 осмысленных прочтений.

**Comparison Level 1 (2026-12-03).** Отношение перестроено с «двух сторон × одного значения» на
N объектов × M критериев. Тип критерия: quantitative (unit, direction), ordinal (levels,
direction), categorical (categories), boolean, temporal (direction). Матрица полная, reference —
на критерий, только quantitative/temporal; дельта и ранг — производные. Представления: дуэль,
таблица в двух ориентациях, парное, рейтинг при direction/ordinal и текстовая дельта. Tree roles
`object`/`criterion`/`cell`; контракт проверяет `cells = objects × criteria`. Демо: 7 кадров,
`ui:lint` 0, тесты 573. Известно: 2×4 по объектам даёт 5 колонок и ломает заголовки; ориентация
по критериям читается лучше.

**Comparison Level 2 (2026-12-03).** `TreeBar` — семантическая длина (`ratio` 0..1 и
`referenceRatio`), не координата; `valueEncoding: text|bar`; общая шкала внутри критерия (min/max
плюс reference) с подписью в шапке; reference-маркер на дорожке; рейтинг с барами выравнивается
фиксированной колонкой объекта 25%. Бары только quantitative; ordinal/categorical — текст.
Демо: 9 кадров, `ui:lint` 0, тесты 580.

**Comparison Level 3 (2026-12-03).** `TreePlot` — семантическая карта компромисса: две
количественные оси (label/min/max/unit), 2–6 подписанных точек, квадранты `mid`. Нормализованные
координаты живут только внутри plot; карточки остаются без x/y. `view: 'tradeoff'`; `xBy`/`yBy`
при >2 количественных критериях; контракт plot отдельный (один plot, точки, подписи осей).
Демо: 10 кадров, `ui:lint` 0, тесты 586.

**Comparison max tests (2026-12-03).** Детерминированная матрица: 70 валидных / 36 отклонённых
комбинаций, 6 эпизодов, `ui:lint` 0; покрыты все views, text/bar, 2–4 объекта, 1–4 критерия,
все kinds, reference и quadrants. Матрица нашла дефект подписи шкалы (`maxLines`), закрыт.
Модельный эксперимент: 4 фикстуры × 8 = 32/32 валидных, 6 уникальных ключей, $0.0036; вместе
с первым прогоном $0.0106 < $0.1. View определяется содержанием (`mixed → table`,
`prices → ranking bar`, `tradeoff → tradeoff`, `flags → duel`); внутри фикстуры view почти не
варьируется — это аргумент за R3. Тесты 596.

**Comparison C0 — модель выбирает содержание (2026-12-05).** Три новые темы по 7–8 фактов
проза (`laptops`, `trips`, `courses`); ответ модели проверяется схемой и правилами «числа только
из фактов», подпись объекта трассируется пословно, reference на каждый quantitative критерий.
Прогон 4×3: 12/12 валидных, 0 ретраев, 0 выдуманных чисел, $0.0042; модель устойчиво берёт
3 объекта × 4 критерия, дистракторы игнорирует. Кадры — `table/criteria-rows`; `ui:lint` даёт 9
ошибок `tree-lines` на длинных значениях («Внутренний паспорт», «Индивидуальный формат») при 3×4
— это C2.3/F2. Тесты 610.

**Comparison C1 — пресеты (2026-12-05).** Стиль сравнения вынесен в `relations/style.ts`:
`plate` (плашки ячеек) и `plain` (без плашек, шире зазоры); affordances заявлены. В отношении не
осталось чисел стиля. Оба пресета проходят все 5 views, контракт и проекция дерева без стилевых
ключей совпадают; демо 10 кейсов на пресет — `ui:lint` 0. Тесты 623.

**Comparison C2 — edge QA (2026-12-05).** Явные ёмкости: таблица — 4 колонки всего, рейтинг —
4 объекта, plot — 6 точек; отказ с причиной `capacity`. Схема принимает 6 объектов. Подписи
plot чередуют стороны, близкие точки идут по дорожкам, крайние подписи прижаты внутрь. Длинный
текст — до 3 строк. Матрица 76/56, 7 эпизодов, `lint 0`. Тесты 634.

**Решение 2026-12-06:** relations заморожены; F/fit и полировка сравнения не делаются.
Работаем над устройством кадра: вертикальный якорь `top/middle/bottom` (сделано), затем
графики (бары, линии) и компоновка кадра. V2–V4, G и H отложены до измерения монотонности на
реальном ролике.

**Следующие срезы (2026-12-06):** C0 — сделано → C1 — сделано → C2 — сделано →
устройство кадра: якорь (сделано) → движок форм: спека + компилятор (сделано) → меню модели
и ретрай (сделано; модель сходится к одному скелету) → масштаб и выравнивание кадра (сделано)
→ портал как контейнер объекта (сделано) → зоны 3×3 и соседство с текстом (сделано) →
спека кадра: full/portal + зоны (сделано) → правило серии без соседних повторов (сделано;
модель даёт 2 места из 10) → код-выбор мест → матрица тел: первые 6 (сделано) → эталонные
кадры по правилам (сделано) → иерархия шрифтов (сделано) → FrameRoot (сделано; растяжения
откатили) → естественные размеры и title сверху (сделано) → материалы, формы единиц и запись
сборки от модели (сделано 2026-12-08; 6 кадров, lint 0, $0.0004) → серия сборок: код против
модели (сделано; код 10/10, модель 9/10) → story-слой: slots → компилятор (сделано
2026-12-10; 4 истории, frame zones + proportions, 749 тестов) → остальные истории +
промпт модели → батч 3 → фильм.
D1/D2 (emphasis движением, транскрипт) — параллельно после C1. Детальная карта:
`docs/workspace/plans/2026-12-05-roadmap-after-comparison.md` (локальная).

**M3 acceptance (пересобран 2026-11-10, дополнен ADR-0015):**
- M3.3: произвольный storyboard JSON рендерится, params влияют на кадр, неизвестный компонент
  падает явно, фикстура зелёная.
- M3.4: пять рецептов с вариантами, ≥3 рецепта в одном ролике, нет «одинаковых карточек»,
  локальный `subject`-слой и стартовый SVG-пак без `<text>`.
- M3.5: две разные темы проходят путь topic → storyboard → сцены → ролик без per-topic кода и
  с предметным слоем из стартового пака.
- M3.6a: asset library/resolver core (Tier 0→cache→provider→fallback), content hash/dedup,
  лицензии, OKLab-нормализация, style preset, renderer input props — DONE.
- M3.6b: реальные Recraft/FLUX.2/BiRefNet вызовы, raster-cutout, `cartoon-character`,
  procedural/SVG/AI coexisting и полный M3.6 acceptance.
- M3.7: `scene_clip`, per-scene regen, `scene-render` queue, vision QC, review UI, cost ledger.
- Общий baseline M3.2 (эксперимент «−15°») сохраняется: 1080×1920/30, ≤15 мин рендера,
  детерминизм, стиль и палитра консистентны.

## M4 — Quality & Ops

| ID | Задача | Статус |
|---|---|---|
| M4.1 | Второй style preset (первый studio flat 2D появляется в M3.6) | TODO |
| M4.2 | Advanced vision QC: артефакты, читаемость на масштабе, сложные офф-стиль кейсы (базовый QC — M3.7) | TODO |
| M4.3 | Cost dashboard и бюджеты (ledger — M3.7) | TODO |
| M4.4 | Ручная замена/тонкая правка сцены в review (per-scene regen — M3.7) | TODO |
| M4.5 | Music + ducking (`@audio/beat`, sidechain в FFmpeg) | TODO |
| M4.6 | Retry/next-candidate для transient-ошибок скачивания Pixabay (fallback-путь) | TODO |
| M4.7 | Мониторинг и операционные улучшения | TODO |
| M4.8 | AI video (MiniMax H3) как опциональные hero-шоты; не дефолт | TODO |

## M5 — Scale & Monetization

| ID | Задача | Статус |
|---|---|---|
| M5.1 | Batch series generation | TODO |
| M5.2 | A/B hooks | TODO |
| M5.3 | Analytics feedback в выбор тем | TODO |
| M5.4 | Multi-platform publish | TODO |

## Следующие сессии

1. **M3.6b — Real asset generation.** Recraft Vector / FLUX.2 + BiRefNet adapters, raster-cutout
   normalization, `cartoon-character`, third topic, full M3.6 acceptance. M3.6a закрыт
   2026-11-11 (resolver, hash/dedup, style preset, renderer props).
2. M3.7 — `scene_clip`, per-scene regeneration, `scene-render` queue, vision QC, review UI, cost.
3. M1.2c — webhooks, rate limiter, выбор аккаунта, автошедулинг (параллельно, когда понадобится
   публичная публикация).

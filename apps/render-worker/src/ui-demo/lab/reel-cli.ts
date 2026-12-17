import { mkdir, writeFile } from 'node:fs/promises';
import { SCENE_FPS } from '../../video-target.js';
import { badge, card, emojiIcon, grid, icon, portal, row, spacer, stack } from '../scene-kit/frames/blocks.js';
import { treeIssues, type TreeNode, type TreeColor, type TreeToken } from '../scene-kit/tree/schema.js';
import type { UiThemeId } from '../scene-kit/themes.js';

/**
 * Still-frame take on the reference reel: same beat grammar (thesis line,
 * accumulating UI cards, one accent word, 3D/emoji anchors, mock app chrome)
 * built only from the tree vocabulary and the existing themes. No motion here:
 * the goal is to see whether the engine can reproduce the final frames.
 */

const OUT = 'out/lab-reel';
const DURATION_SEC = 3;
const SCENE_FRAMES = DURATION_SEC * SCENE_FPS;

interface TextOptions {
  readonly color?: TreeColor;
  readonly align?: 'left' | 'center' | 'right' | 'start' | 'end';
  readonly maxLines?: number;
  readonly role?: 'title';
  readonly wrap?: boolean;
}

function t(value: string, token: TreeToken, options: TextOptions = {}): TreeNode {
  return { type: 'text', value, token, ...options };
}

function caption(value: string, color: TreeColor = 'muted'): TreeNode {
  return t(value, 'caption', { color });
}

function body(value: string, color: TreeColor = 'ink'): TreeNode {
  return t(value, 'body', { color });
}

/** Right-aligned slot inside a row: fills the remaining width and pushes its child to the end. */
function pushRight(child: TreeNode): TreeNode {
  return row([child], { width: 'fill', justify: 'end' });
}

/** A small dark tag pill that sits on top of a surface card. */
function tag(value: string): TreeNode {
  return card([caption(value)], {
    fill: 'background',
    radius: 64,
    paddingX: 16,
    paddingY: 8,
  });
}

/** A surface card that behaves like an app screen row. */
function uiCard(
  children: readonly TreeNode[],
  options: {
    layout?: 'row' | 'stack';
    padding?: number;
    gap?: number;
    align?: 'start' | 'center' | 'end' | 'stretch';
    justify?: 'start' | 'center' | 'end' | 'between';
  } = {},
): TreeNode {
  return card(children, {
    fill: 'surface',
    radius: 28,
    border: true,
    width: 'fill',
    padding: options.padding ?? 32,
    gap: options.gap ?? 16,
    ...(options.layout === undefined ? {} : { layout: options.layout }),
    ...(options.align === undefined ? {} : { align: options.align }),
    ...(options.justify === undefined ? {} : { justify: options.justify }),
  });
}

/** Thesis in the top band, content in the middle band, breathing room below. */
function frame(title: TreeNode, content: TreeNode): TreeNode {
  return stack(
    [
      stack([title], { grow: 3, width: 'fill', band: 'header', justify: 'center', align: 'center' }),
      stack([content], { grow: 8, width: 'fill', band: 'body', justify: 'start', align: 'center' }),
      stack([spacer()], { grow: 2, width: 'fill', band: 'footer' }),
    ],
    { grow: 1, width: 'fill', padding: 64, gap: 24 },
  );
}

const spam = frame(
  stack(
    [
      t('ОТ ВСЕХ', 'headline', { color: 'ink', align: 'center', role: 'title', maxLines: 1 }),
      t('СПАМ-ЗВОНКОВ?', 'headline', { color: 'accent', align: 'center', maxLines: 1 }),
    ],
    { align: 'center', gap: 0 },
  ),
  stack(
    [
      uiCard(
        [
          icon('bell', 48),
          stack([body('+7 495 ••• •• 17', 'surfaceInk'), caption('сейчас')], { gap: 4, width: 'fill' }),
          badge('вероятно спам', 'surface'),
        ],
        { layout: 'row', gap: 16 },
      ),
      uiCard(
        [
          icon('bell', 48),
          stack([body('+7 800 ••• •• 03', 'surfaceInk'), caption('сегодня')], { gap: 4, width: 'fill' }),
          badge('вероятно спам', 'surface'),
        ],
        { layout: 'row', gap: 16 },
      ),
      uiCard(
        [
          icon('bell', 48),
          stack([body('+7 913 ••• •• 58', 'surfaceInk'), caption('выгодное предложение')], {
            gap: 4,
            width: 'fill',
          }),
          badge('спам', 'surface'),
        ],
        { layout: 'row', gap: 16 },
      ),
      row([icon('bell', 144), icon('locked', 144)], { justify: 'center', gap: 48 }),
    ],
    { width: 'fill', gap: 16, align: 'stretch' },
  ),
);

const america = frame(
  row(
    [
      t('В', 'headline', { color: 'ink', role: 'title', maxLines: 1 }),
      t('Америке', 'headline', { color: 'accent', maxLines: 1 }),
    ],
    { justify: 'center', gap: 16 },
  ),
  stack(
    [
      uiCard(
        [
          row(
            [
              emojiIcon('🔍', 36),
              caption('поиск людей'),
              pushRight(caption('$0.99', 'accent')),
            ],
            { gap: 12, align: 'center' },
          ),
          t('+1 212 ••• •• 48', 'card', { color: 'surfaceInk' }),
          row(
            [
              badge('номер', 'surface'),
              badge('адрес', 'surface'),
              badge('возраст', 'surface'),
              badge('родственники', 'surface'),
            ],
            { gap: 8 },
          ),
          card([body('купить профиль', 'accentInk'), emojiIcon('🖱️', 36)], {
            fill: 'accent',
            radius: 64,
            paddingX: 24,
            paddingY: 12,
            layout: 'row',
            justify: 'center',
            gap: 12,
            align: 'center',
          }),
        ],
        { gap: 16 },
      ),
      row([icon('airplane', 160), icon('coin', 128)], { justify: 'center', gap: 48 }),
    ],
    { width: 'fill', gap: 24, align: 'stretch' },
  ),
);

const chatWork = frame(
  stack(
    [
      t('с Chat', 'headline', { color: 'ink', align: 'center', role: 'title', maxLines: 1 }),
      row(
        [
          t('на', 'headline', { color: 'ink', maxLines: 1 }),
          card([t('Work', 'headline', { color: 'accentInk', maxLines: 1 })], {
            fill: 'accent',
            radius: 64,
            paddingX: 24,
            paddingY: 4,
          }),
        ],
        { justify: 'center', gap: 16 },
      ),
    ],
    { align: 'center', gap: 0 },
  ),
  stack(
    [
      uiCard(
        [
          row([emojiIcon('💬', 36), caption('ChatGPT')], { gap: 12, align: 'center' }),
          t('чем могу помочь?', 'card', { color: 'ink' }),
          row([body('спроси что-нибудь', 'muted'), t('↑', 'body', { color: 'muted' })], {
            justify: 'between',
            gap: 12,
            width: 'fill',
          }),
        ],
        { gap: 16 },
      ),
      row(
        [
          card([body('chat', 'accentInk')], {
            fill: 'accent',
            radius: 64,
            paddingX: 24,
            paddingY: 8,
          }),
          body('work', 'muted'),
        ],
        { justify: 'center', gap: 16 },
      ),
    ],
    { width: 'fill', gap: 24, align: 'stretch' },
  ),
);

const tile = (emoji: string, label: string): TreeNode =>
  card([emojiIcon(emoji, 72), t(label, 'body', { color: 'surfaceInk', align: 'center' })], {
    fill: 'surface',
    radius: 24,
    border: true,
    padding: 24,
    gap: 12,
    align: 'center',
    justify: 'center',
  });

const check = frame(
  t('проверь', 'headline', { color: 'accent', align: 'center', role: 'title', maxLines: 1 }),
  grid(
    [
      tile('🔍', 'поисковики'),
      tile('📣', 'объявления'),
      tile('📚', 'справочники компаний'),
      tile('📄', 'сайты с резюме'),
    ],
    { columns: 2, gap: 16, width: 'fill' },
  ),
);

const tableCells: readonly TreeNode[] = [
  caption('где'),
  caption('что видно'),
  caption('как убрать'),
  t('объявление', 'body', { color: 'ink' }),
  t('номер, имя', 'body', { color: 'ink' }),
  row([badge('удалить')]),
  t('резюме', 'body', { color: 'ink' }),
  t('номер, город', 'body', { color: 'ink' }),
  row([badge('скрыть')]),
  t('справочник', 'body', { color: 'ink' }),
  t('номер', 'body', { color: 'ink' }),
  row([badge('запрос')]),
];

const table = frame(
  t('вернёт таблицу', 'headline', { color: 'ink', align: 'center', role: 'title', maxLines: 1 }),
  uiCard([grid(tableCells, { columns: 3, gap: 16, width: 'fill', align: 'center' })]),
);

const feature = frame(
  t('а теперь фишка', 'headline', { color: 'ink', align: 'center', role: 'title', maxLines: 1 }),
  stack(
    [
      emojiIcon('✏️', 144),
      uiCard(
        [
          row([caption('ChatGPT'), pushRight(badge('Work'))], { gap: 12, align: 'center' }),
          t('таблица готова · нашёл твой номер на трёх сайтах', 'body', {
            color: 'ink',
            wrap: true,
            maxLines: 2,
          }),
          caption('пишешь дальше →'),
        ],
        { gap: 12 },
      ),
    ],
    { width: 'fill', gap: 24, align: 'center' },
  ),
);

const companyRow = (name: string, note: string): TreeNode =>
  uiCard(
    [
      emojiIcon('📣', 40),
      stack([body(name, 'surfaceInk'), caption(note)], { gap: 4, width: 'fill' }),
      tag('реклама'),
    ],
    { padding: 24, gap: 16, layout: 'row' },
  );

const companies = frame(
  row(
    [
      card([t('вот компании', 'headline', { color: 'accentInk', align: 'center', role: 'title', maxLines: 1 })], {
        fill: 'accent',
        radius: 64,
        paddingX: 32,
        paddingY: 12,
      }),
    ],
    { justify: 'center' },
  ),
  stack(
    [
      companyRow('сервис займов', 'звонит 4 раза в неделю'),
      companyRow('салон окон', 'звонит каждый день'),
      companyRow('медцентр', 'звонит с разных номеров'),
      emojiIcon('📣', 128),
    ],
    { width: 'fill', gap: 16, align: 'stretch' },
  ),
);

const request = frame(
  stack(
    [
      t('составь', 'headline', { color: 'ink', align: 'center', role: 'title', maxLines: 1 }),
      row(
        [
          t('каждой', 'headline', { color: 'ink', maxLines: 1 }),
          t('письмо', 'headline', { color: 'accent', maxLines: 1 }),
        ],
        { justify: 'center', gap: 16 },
      ),
    ],
    { align: 'center', gap: 0 },
  ),
  stack(
    [
      uiCard(
        [
          row(
            [
              emojiIcon('💬', 32),
              caption('ChatGPT'),
              pushRight(
                card([caption('Work')], { fill: 'accent', radius: 64, paddingX: 16, paddingY: 8 }),
              ),
            ],
            { gap: 12, align: 'center' },
          ),
          t(
            'Составь каждой письмо: отзываю согласие на обработку персональных данных и требую прекратить рекламные звонки.',
            'body',
            { color: 'surfaceInk', wrap: true, maxLines: 3 },
          ),
        ],
        { gap: 16 },
      ),
      row(
        [
          card([body('отзываю согласие', 'ink')], {
            fill: 'none',
            border: true,
            marker: 'start',
            radius: 12,
            padding: 16,
          }),
          card([body('требую прекратить', 'ink')], {
            fill: 'none',
            border: true,
            marker: 'start',
            radius: 12,
            padding: 16,
          }),
        ],
        { justify: 'center', gap: 16 },
      ),
    ],
    { width: 'fill', gap: 16, align: 'stretch' },
  ),
);

const after = frame(
  stack(
    [
      t('после', 'headline', { color: 'ink', align: 'center', role: 'title', maxLines: 1 }),
      t('требования', 'headline', { color: 'accent', align: 'center', maxLines: 1 }),
    ],
    { align: 'center', gap: 0 },
  ),
  stack(
    [
      uiCard(
        [
          emojiIcon('📞', 48),
          stack([body('салон окон', 'surfaceInk'), caption('входящий звонок')], {
            gap: 4,
            width: 'fill',
          }),
          tag('реклама'),
        ],
        { layout: 'row', gap: 16 },
      ),
      row([emojiIcon('🔴', 24), body('звонить нельзя', 'ink')], { justify: 'center', gap: 8 }),
      row(
        [
          card([t('не имеет права', 'headline', { color: 'accentInk', align: 'center', maxLines: 1 })], {
            fill: 'accent',
            radius: 64,
            paddingX: 32,
            paddingY: 12,
          }),
        ],
        { justify: 'center' },
      ),
      emojiIcon('🔨', 160),
    ],
    { width: 'fill', gap: 24, align: 'center' },
  ),
);

const bonus = frame(
  row(
    [
      t('и', 'headline', { color: 'ink', role: 'title', maxLines: 1 }),
      t('бонус', 'headline', { color: 'accent', maxLines: 1 }),
    ],
    { justify: 'center', gap: 16 },
  ),
  stack(
    [
      row(
        [
          emojiIcon('🎁', 160),
          card(
            [
              t('СЕН.', 'caption', { color: 'alert', align: 'center' }),
              t('1', 'headline', { color: 'ink', align: 'center' }),
              caption('2025 года'),
            ],
            { fill: 'surface', radius: 24, border: true, padding: 24, gap: 4, align: 'center' },
          ),
        ],
        { justify: 'center', gap: 32, align: 'center' },
      ),
      uiCard(
        [
          t('отказ от массовых и автоматических звонков', 'body', {
            color: 'ink',
            align: 'center',
            wrap: true,
            maxLines: 2,
          }),
          row([badge('по закону')], { justify: 'center' }),
        ],
        { gap: 16 },
      ),
    ],
    { width: 'fill', gap: 24, align: 'stretch' },
  ),
);

const statement = frame(
  stack(
    [
      t('бесплатное', 'headline', { color: 'ink', align: 'center', role: 'title', maxLines: 1 }),
      t('заявление', 'headline', { color: 'ink', align: 'center', maxLines: 1 }),
    ],
    { align: 'center', gap: 0 },
  ),
  portal(
    [
      card(
        [
          row([caption('приложение оператора'), pushRight(badge('бесплатно', 'surface'))], {
            gap: 12,
            align: 'center',
          }),
          t('отказ от массовых вызовов', 'card', { color: 'ink' }),
          caption('роботы и автоматические обзвоны'),
          row(
            [
              card([body('подать заявление', 'background'), emojiIcon('🖱️', 36)], {
                fill: 'ink',
                radius: 64,
                paddingX: 24,
                paddingY: 12,
                layout: 'row',
                gap: 12,
                align: 'center',
              }),
            ],
            { justify: 'end' },
          ),
        ],
        { fill: 'background', radius: 20, border: true, padding: 32, gap: 16 },
      ),
    ],
    { label: 'приложение оператора', width: 'fill' },
  ),
);

const scheduleRow = (time: string): TreeNode =>
  row(
    [
      body(time, 'ink'),
      row([emojiIcon('🔴', 20), caption('спам', 'alert')], { gap: 8, align: 'center' }),
    ],
    { justify: 'between', gap: 8, align: 'center' },
  );

const schedule = frame(
  t('со следующего дня', 'headline', { color: 'ink', align: 'center', role: 'title', maxLines: 1 }),
  row(
    [
      uiCard(
        [
          caption('сегодня'),
          scheduleRow('9:12'),
          scheduleRow('11:40'),
          scheduleRow('14:05'),
          scheduleRow('18:30'),
        ],
        { gap: 16 },
      ),
      uiCard(
        [caption('завтра'), icon('full-moon', 112), body('звонков нет', 'ink')],
        { align: 'center', justify: 'center' },
      ),
    ],
    { gap: 16, align: 'stretch', width: 'fill' },
  ),
);

interface ReelCase {
  readonly id: string;
  readonly themeId: UiThemeId;
  readonly tree: TreeNode;
}

const CASES: readonly ReelCase[] = [
  { id: '01-spam', themeId: 'studio-dark', tree: spam },
  { id: '02-america', themeId: 'studio-dark', tree: america },
  { id: '03-chat-work', themeId: 'studio-light', tree: chatWork },
  { id: '04-check', themeId: 'studio-dark', tree: check },
  { id: '05-table', themeId: 'studio-light', tree: table },
  { id: '06-feature', themeId: 'studio-lime', tree: feature },
  { id: '07-companies', themeId: 'studio-dark', tree: companies },
  { id: '08-request', themeId: 'studio-dark', tree: request },
  { id: '09-after', themeId: 'studio-dark', tree: after },
  { id: '10-bonus', themeId: 'studio-dark', tree: bonus },
  { id: '11-statement', themeId: 'studio-light', tree: statement },
  { id: '12-schedule', themeId: 'studio-light', tree: schedule },
];

async function main(): Promise<void> {
  await mkdir(OUT, { recursive: true });

  const scenes = CASES.map((entry) => ({
    id: entry.id,
    device: 'tree' as const,
    anchor: 'auto' as const,
    scale: 'full' as const,
    zoom: 1,
    align: 'start' as const,
    durationSec: DURATION_SEC,
    revealSec: 0.4,
    narration: entry.id,
    themeId: entry.themeId,
    tree: entry.tree,
  }));

  const stills = CASES.map(
    (_, index) => index * SCENE_FRAMES + Math.round(SCENE_FRAMES * 0.75),
  );
  const broken = CASES.flatMap((entry) =>
    treeIssues(entry.tree).map((issue) => `${entry.id}: ${issue}`),
  );

  await writeFile(
    `${OUT}/episode.json`,
    `${JSON.stringify(
      { schemaVersion: 1, themeId: 'studio-dark', captions: false, speech: [], scenes },
      null,
      2,
    )}\n`,
    'utf8',
  );

  await writeFile(
    `${OUT}/summary.json`,
    `${JSON.stringify(
      {
        cases: CASES.map((entry) => ({
          id: entry.id,
          theme: entry.themeId,
          issues: treeIssues(entry.tree),
        })),
        stills,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(`reel: ${String(CASES.length)} cases, ${String(broken.length)} broken`);
  console.log(`lint: pnpm --filter @peertoreel/render-worker ui:lint -- --input ${OUT}/episode.json`);
  console.log(
    `stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${OUT}/episode.json --out ${OUT}/render --stills ${stills.join(',')} --stills-only`,
  );

  if (broken.length > 0) throw new Error(broken.join(' | '));
}

void main();

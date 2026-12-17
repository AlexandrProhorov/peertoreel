import { mkdir, writeFile } from 'node:fs/promises';
import { SCENE_FPS } from '../../video-target.js';
import { badge, card, emojiIcon, grid, icon, row, selection, stack } from '../scene-kit/frames/blocks.js';
import { compileBeat } from '../scene-kit/beats/compile.js';
import type {
  ResolvedFrameItem,
  ResolvedFramePlan,
  ResolvedFrameShelf,
  ThesisPlan,
} from '../scene-kit/beats/plan.js';
import type { TreeNode, TreeColor, TreeToken } from '../scene-kit/tree/schema.js';
import type { UiThemeId } from '../scene-kit/themes.js';

/**
 * Beat-plan prototype: six reference archetypes laid out by proportion.
 * The purpose is geometry parity with the reference reel (shelves, bleed
 * surfaces, corner anchors, thesis filling the width) before any LLM or style.
 */

const OUT = 'out/render';
const EPISODE = `${OUT}/lab-beat-episode.json`;
const SUMMARY = `${OUT}/lab-beat-summary.json`;
const DURATION_SEC = 3;
const SCENE_FRAMES = DURATION_SEC * SCENE_FPS;

interface TextOptions {
  readonly color?: TreeColor;
  readonly align?: 'left' | 'center' | 'right' | 'start' | 'end';
  readonly maxLines?: number;
  readonly role?: 'title';
  readonly wrap?: boolean;
  readonly weight?: 400 | 500 | 600 | 700 | 800;
}

function t(value: string, token: TreeToken, options: TextOptions = {}): TreeNode {
  return { type: 'text', value, token, ...options };
}

function caption(value: string, color: TreeColor = 'muted', weight: 400 | 500 | 600 | 700 = 400): TreeNode {
  return t(value, 'caption', { color, weight });
}

function rowTitle(value: string, color: TreeColor = 'surfaceInk'): TreeNode {
  return t(value, 'body', { color, weight: 700 });
}

/** A dark/light chip on a panel: background fill with a hairline, not a badge. */
function chip(value: string): TreeNode {
  return card([t(value, 'caption', { color: 'surfaceInk', weight: 500 })], {
    fill: 'background',
    border: true,
    radius: 64,
    paddingX: 16,
    paddingY: 8,
  });
}

function pushRight(child: TreeNode): TreeNode {
  return row([child], { width: 'fill', justify: 'end' });
}

function panel(
  children: readonly TreeNode[],
  options: {
    layout?: 'row' | 'stack';
    padding?: number;
    gap?: number;
    align?: 'start' | 'center' | 'end' | 'stretch';
    justify?: 'start' | 'center' | 'end' | 'between';
    fill?: TreeColor;
    radius?: number;
  } = {},
): TreeNode {
  return card(children, {
    fill: options.fill ?? 'surface',
    radius: options.radius ?? 40,
    border: true,
    width: 'fill',
    padding: options.padding ?? 48,
    gap: options.gap ?? 24,
    ...(options.layout === undefined ? {} : { layout: options.layout }),
    ...(options.align === undefined ? {} : { align: options.align }),
    ...(options.justify === undefined ? {} : { justify: options.justify }),
  });
}

function thesis(
  lines: readonly (readonly (string | { readonly text: string; readonly accent?: boolean })[])[],
  options: { align?: 'center' | 'left'; plate?: 'none' | 'accent'; linePlates?: readonly ('none' | 'accent')[] } = {},
): ThesisPlan {
  return {
    lines: lines.map((parts, index) => ({
      segments: parts.map((part) =>
        typeof part === 'string' ? { text: part } : { text: part.text, ...(part.accent === true ? { accent: true } : {}) },
      ),
      plate: options.linePlates?.[index] ?? 'none',
    })),
    align: options.align ?? 'center',
    plate: options.plate ?? 'none',
  };
}

interface LegacyShelf {
  readonly share: number;
  readonly role: 'air' | 'thesis' | 'block';
  readonly align?: 'start' | 'center' | 'end' | 'stretch';
  readonly justify?: 'start' | 'center' | 'end' | 'between';
  readonly padding?: number;
  readonly paddingX?: number;
  readonly paddingY?: number;
  readonly block?: TreeNode;
}

interface LegacyPlan {
  readonly thesis: ThesisPlan;
  readonly shelves: readonly LegacyShelf[];
}

function isAnchorNode(node: TreeNode): boolean {
  if (node.type === 'icon') return true;
  if (node.type === 'row' || node.type === 'stack') {
    return node.children.length > 0 && node.children.every(isAnchorNode);
  }
  return false;
}

/** Fixture helper: turns the reference reel's shelves into the 3/10/3 resolved plan. */
function resolveLegacyPlan(id: string, themeId: UiThemeId, legacy: LegacyPlan): ResolvedFramePlan {
  const bodyShelves: ResolvedFrameShelf[] = [];
  const footerItems: ResolvedFrameItem[] = [];
  let headerThesis: ResolvedFrameItem | undefined;

  legacy.shelves.forEach((shelf, index) => {
    const shelfId = `${id}-s${String(index)}`;
    if (shelf.role === 'thesis') {
      headerThesis = { item: { id: `${shelfId}-thesis`, type: 'thesis' } };
      return;
    }
    if (shelf.role !== 'block' || shelf.block === undefined) return;
    const node = shelf.block;
    if (isAnchorNode(node)) {
      footerItems.push({
        item: {
          id: `${shelfId}-block`,
          type: 'block',
          kind: 'anchor',
          intent: 'fixture',
          ...(shelf.align === undefined ? {} : { align: shelf.align }),
          ...(shelf.justify === undefined ? {} : { justify: shelf.justify }),
        },
        node,
      });
      return;
    }
    bodyShelves.push({
      shelf: {
        id: shelfId,
        share: shelf.share,
        flow: 'stack',
        ...(shelf.align === undefined ? {} : { align: shelf.align }),
        ...(shelf.justify === undefined ? {} : { justify: shelf.justify }),
        ...(shelf.padding === undefined ? {} : { padding: shelf.padding }),
        ...(shelf.paddingX === undefined ? {} : { paddingX: shelf.paddingX }),
        ...(shelf.paddingY === undefined ? {} : { paddingY: shelf.paddingY }),
      },
      items: [{ item: { id: `${shelfId}-block`, type: 'block', kind: 'panel', intent: 'fixture' }, node }],
    });
  });

  if (bodyShelves.length === 0 && footerItems.length > 0) {
    const [first, ...rest] = footerItems;
    if (first !== undefined) {
      bodyShelves.push({ shelf: { id: `${id}-body`, share: 1, flow: 'stack' }, items: [first] });
      footerItems.length = 0;
      footerItems.push(...rest);
    }
  }
  const thesisItem: ResolvedFrameItem = headerThesis ?? {
    item: { id: `${id}-thesis`, type: 'thesis' },
  };
  return {
    id,
    themeId,
    thesis: legacy.thesis,
    header: { band: { flow: 'stack' }, items: [thesisItem] },
    body: bodyShelves,
    footer: { band: { flow: 'stack', gap: 16, align: 'stretch' }, items: footerItems },
  };
}

function beat(
  id: string,
  themeId: UiThemeId,
  plan: LegacyPlan,
): { id: string; themeId: UiThemeId; plan: ResolvedFramePlan } {
  return { id, themeId, plan: resolveLegacyPlan(id, themeId, plan) };
}

// 1. Wide app card + corner object (America).
const americaCard = panel(
  [
    row(
      [
        emojiIcon('🔍', 44),
        caption('поиск людей', 'muted', 500),
        pushRight(t('$0.99', 'body', { color: 'accent', weight: 700 })),
      ],
      { gap: 12, align: 'center' },
    ),
    t('+1 212 ••• •• 48', 'card', { color: 'surfaceInk', weight: 700 }),
    row([chip('номер'), chip('адрес'), chip('возраст'), chip('родственники')], { gap: 12 }),
    card([t('купить профиль', 'card', { color: 'accentInk', weight: 700 }), emojiIcon('🖱️', 44)], {
      fill: 'accent',
      radius: 64,
      paddingX: 32,
      paddingY: 24,
      layout: 'row',
      gap: 16,
      justify: 'center',
      align: 'center',
    }),
  ],
  { gap: 24 },
);

const america = beat('01-america', 'studio-dark', {
  thesis: thesis([['В', { text: 'Америке', accent: true }]]),
  shelves: [
    { share: 0.15, role: 'air' },
    { share: 0.09, role: 'thesis' },
    { share: 0.1, role: 'air' },
    { share: 0.24, role: 'block', align: 'stretch', justify: 'center', paddingX: 32, paddingY: 0, block: americaCard },
    { share: 0.05, role: 'air' },
    {
      share: 0.21,
      role: 'block',
      align: 'stretch',
      justify: 'center',
      padding: 48,
      block: row([icon('airplane', 220), icon('coin', 120)], {
        width: 'fill',
        justify: 'between',
        align: 'center',
      }),
    },
    { share: 0.16, role: 'air' },
  ],
});

// 2. Full-bleed table + empty lower half.
const tableCells: readonly TreeNode[] = [
  caption('где'),
  caption('что видно'),
  caption('как убрать'),
  t('объявление', 'card', { color: 'ink', weight: 500 }),
  t('номер, имя', 'card', { color: 'ink', weight: 500 }),
  row([badge('удалить')]),
  t('резюме', 'card', { color: 'ink', weight: 500 }),
  t('номер, город', 'card', { color: 'ink', weight: 500 }),
  row([badge('скрыть')]),
  t('справочник', 'card', { color: 'ink', weight: 500 }),
  t('номер', 'card', { color: 'ink', weight: 500 }),
  row([badge('запрос')]),
];

const tableCard = panel([grid(tableCells, { columns: 3, gap: 24, width: 'fill', align: 'center' })]);

const table = beat('02-table', 'studio-light', {
  thesis: thesis([['вернёт таблицу']]),
  shelves: [
    { share: 0.26, role: 'air' },
    { share: 0.09, role: 'thesis' },
    { share: 0.1, role: 'air' },
    { share: 0.2, role: 'block', align: 'stretch', justify: 'center', paddingX: 32, paddingY: 0, block: tableCard },
    { share: 0.35, role: 'air' },
  ],
});

// 3. 2x2 tile grid.
const tile = (emoji: string, label: string): TreeNode =>
  panel([emojiIcon(emoji, 120), caption(label, 'surfaceInk', 700)], {
    gap: 16,
    align: 'center',
    justify: 'center',
  });

const check = beat('03-check', 'studio-dark', {
  thesis: thesis([[{ text: 'проверь', accent: true }]]),
  shelves: [
    { share: 0.2, role: 'air' },
    { share: 0.09, role: 'thesis' },
    { share: 0.1, role: 'air' },
    {
      share: 0.36,
      role: 'block',
      align: 'stretch',
      justify: 'center',
      padding: 48,
      block: grid(
        [
          tile('🔍', 'поисковики'),
          tile('📣', 'объявления'),
          tile('📚', 'справочники компаний'),
          tile('📄', 'сайты с резюме'),
        ],
        { columns: 2, gap: 24, width: 'fill' },
      ),
    },
    { share: 0.25, role: 'air' },
  ],
});

// 4. Accent-pill thesis + full-bleed rows + corner object.
const companyRow = (name: string, note: string): TreeNode =>
  panel(
    [
      emojiIcon('📣', 64),
      stack([rowTitle(name), caption(note)], { gap: 4, width: 'fill' }),
      chip('реклама'),
    ],
    { layout: 'row', gap: 24 },
  );

const companies = beat('04-companies', 'studio-dark', {
  thesis: thesis([['вот компании']], { plate: 'accent' }),
  shelves: [
    { share: 0.19, role: 'air' },
    { share: 0.09, role: 'thesis', align: 'center' },
    { share: 0.1, role: 'air' },
    {
      share: 0.36,
      role: 'block',
      align: 'stretch',
      justify: 'center',
      paddingX: 32,
      paddingY: 0,
      block: stack([companyRow('сервис займов', 'звонит 4 раза в неделю'), companyRow('салон окон', 'звонит каждый день'), companyRow('медцентр', 'звонит с разных номеров')], {
        width: 'fill',
        gap: 24,
      }),
    },
    { share: 0.05, role: 'air' },
    {
      share: 0.12,
      role: 'block',
      align: 'end',
      justify: 'center',
      paddingX: 32,
      paddingY: 0,
      block: emojiIcon('📣', 200),
    },
    { share: 0.09, role: 'air' },
  ],
});

// 5. Two full-bleed cards side by side.
const scheduleRow = (time: string): TreeNode =>
  row(
    [
      t(time, 'card', { color: 'ink', weight: 600 }),
      row([emojiIcon('🔴', 24), caption('спам', 'alert', 500)], { gap: 8, align: 'center' }),
    ],
    { justify: 'between', gap: 8, align: 'center' },
  );

const todayCard = panel(
  [caption('сегодня', 'muted', 500), scheduleRow('9:12'), scheduleRow('11:40'), scheduleRow('14:05'), scheduleRow('18:30')],
  { gap: 24 },
);

const tomorrowCard = panel([caption('завтра', 'muted', 500), icon('full-moon', 160), t('звонков нет', 'body', { color: 'ink', weight: 600 })], {
  align: 'center',
  justify: 'center',
  gap: 24,
});

const schedule = beat('05-schedule', 'studio-light', {
  thesis: thesis([['со следующего'], ['дня']]),
  shelves: [
    { share: 0.21, role: 'air' },
    { share: 0.17, role: 'thesis' },
    { share: 0.08, role: 'air' },
    {
      share: 0.28,
      role: 'block',
      align: 'stretch',
      justify: 'center',
      paddingX: 32,
      paddingY: 0,
      block: row([todayCard, tomorrowCard], { width: 'fill', gap: 32, align: 'stretch' }),
    },
    { share: 0.26, role: 'air' },
  ],
});

// 6. One thesis + one object, lots of air.
const bonus = beat('06-bonus', 'studio-dark', {
  thesis: thesis([['и', { text: 'бонус', accent: true }]]),
  shelves: [
    { share: 0.17, role: 'air' },
    { share: 0.09, role: 'thesis' },
    { share: 0.15, role: 'air' },
    { share: 0.2, role: 'block', align: 'center', justify: 'center', block: emojiIcon('🎁', 280) },
    { share: 0.39, role: 'air' },
  ],
});

// 7. Prompt card + two selection boxes below.
const promptCard = panel(
  [
    row([emojiIcon('💬', 36), t('Ты', 'body', { color: 'surfaceInk', weight: 700 })], { gap: 12, align: 'center' }),
    stack(
      [
        t('Составь каждой письмо: отзываю', 'body', { color: 'surfaceInk', weight: 400 }),
        t('согласие на обработку персональных', 'body', { color: 'surfaceInk', weight: 400 }),
        t('данных и требую прекратить', 'body', { color: 'surfaceInk', weight: 400 }),
        t('рекламные звонки.', 'body', { color: 'surfaceInk', weight: 400 }),
      ],
      { gap: 0 },
    ),
  ],
  { gap: 24 },
);

const request = beat('07-request', 'studio-dark', {
  thesis: thesis([['составь'], ['каждой', { text: 'письмо', accent: true }]]),
  shelves: [
    { share: 0.12, role: 'air' },
    { share: 0.16, role: 'thesis' },
    { share: 0.1, role: 'air' },
    { share: 0.22, role: 'block', align: 'stretch', justify: 'center', paddingX: 32, paddingY: 0, block: promptCard },
    { share: 0.06, role: 'air' },
    {
      share: 0.18,
      role: 'block',
      align: 'start',
      justify: 'center',
      padding: 48,
      block: stack([selection('отзываю согласие'), selection('требую прекратить')], { gap: 24, align: 'start' }),
    },
    { share: 0.16, role: 'air' },
  ],
});

// 8. Two-line thesis with a full-bleed accent pill + guide card.
const numChip = (value: string): TreeNode =>
  card([t(value, 'caption', { color: 'accentInk', weight: 700 })], {
    fill: 'accent',
    radius: 64,
    paddingX: 16,
    paddingY: 8,
  });

const guideRow = (index: string, label: string): TreeNode =>
  row([numChip(index), t(label, 'card', { color: 'surfaceInk', weight: 500 })], { gap: 24, align: 'center' });

const guideCard = panel(
  [
    row([t('гайд', 'body', { color: 'surfaceInk', weight: 700 }), pushRight(caption('4 шага'))], {
      gap: 12,
      align: 'center',
    }),
    guideRow('1', 'закрыть обзвоны у оператора'),
    guideRow('2', 'найти, где засвечен номер'),
    guideRow('3', 'забрать согласие у компаний'),
    guideRow('4', 'фильтр на телефоне'),
  ],
  { padding: 64, gap: 32 },
);

const telegram = beat('08-telegram', 'studio-dark', {
  thesis: thesis([['в моём'], ['телеграм-канале']], { linePlates: ['none', 'accent'] }),
  shelves: [
    { share: 0.12, role: 'air' },
    { share: 0.18, role: 'thesis' },
    { share: 0.06, role: 'air' },
    { share: 0.36, role: 'block', align: 'stretch', justify: 'center', paddingX: 32, paddingY: 0, block: guideCard },
    { share: 0.28, role: 'air' },
  ],
});

// 9. Three equal tiles in a row (the reference's carousel band).
const carouselTile = (emoji: string, label: string): TreeNode =>
  panel([emojiIcon(emoji, 140), t(label, 'body', { color: 'surfaceInk', weight: 700 }), chip('замолчат')], {
    padding: 32,
    gap: 24,
    align: 'center',
    justify: 'center',
  });

const carousel = beat('09-carousel', 'studio-dark', {
  thesis: thesis([['только', { text: 'учти', accent: true }]]),
  shelves: [
    { share: 0.2, role: 'air' },
    { share: 0.09, role: 'thesis' },
    { share: 0.1, role: 'air' },
    {
      share: 0.28,
      role: 'block',
      align: 'stretch',
      justify: 'center',
      paddingX: 32,
      paddingY: 0,
      block: row([carouselTile('🤖', 'роботы'), carouselTile('🏦', 'банки'), carouselTile('🚴', 'курьеры')], {
        width: 'fill',
        gap: 24,
        align: 'stretch',
        grow: 1,
      }),
    },
    { share: 0.33, role: 'air' },
  ],
});

const BEATS = [america, table, check, companies, schedule, bonus, request, telegram, carousel] as const;

async function main(): Promise<void> {
  await mkdir(OUT, { recursive: true });

  const built = BEATS.map((entry) => ({ ...entry, compiled: compileBeat(entry.plan) }));

  const scenes = built.map(({ id, themeId, compiled }) => ({
    id,
    device: 'tree' as const,
    anchor: 'auto' as const,
    scale: 'full' as const,
    zoom: 1,
    align: 'start' as const,
    durationSec: DURATION_SEC,
    revealSec: 0.4,
    narration: id,
    themeId,
    tree: compiled.tree,
  }));

  const stills = built.map((_, index) => index * SCENE_FRAMES + Math.round(SCENE_FRAMES * 0.75));

  await writeFile(
    EPISODE,
    `${JSON.stringify({ schemaVersion: 1, themeId: 'studio-dark', captions: false, speech: [], scenes }, null, 2)}\n`,
    'utf8',
  );

  await writeFile(
    SUMMARY,
    `${JSON.stringify(
      {
        beats: built.map(({ id, compiled }) => ({
          id,
          thesis: compiled.thesis,
          shelves: compiled.shelves,
        })),
        stills,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(`beat-reel: ${String(built.length)} beats`);
  for (const { id, compiled } of built) {
    console.log(`  ${id}: thesis=${compiled.thesis.token} (${String(Math.round(compiled.thesis.maxLineWidth))}px)`);
  }
  console.log(`lint: pnpm --filter @peertoreel/render-worker ui:lint -- --input ${EPISODE}`);
  console.log(
    `stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${EPISODE} --out ${OUT} --name lab-beat --stills ${stills.join(',')} --stills-only`,
  );
}

void main();

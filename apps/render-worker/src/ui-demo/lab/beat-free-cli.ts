import { mkdir, writeFile } from 'node:fs/promises';
import { framePlanSchema, type FramePlan } from '@peertoreel/contracts';
import { SCENE_FPS } from '../../video-target.js';
import { assembleFramePlan, type DetailerFill } from '../scene-kit/beats/architect.js';
import { compileBeat } from '../scene-kit/beats/compile.js';
import { badge, card, icon, row, text } from '../scene-kit/frames/blocks.js';
import type { TreeNode } from '../scene-kit/tree/schema.js';

/**
 * Fixture CLI: proves the free FramePlan parameters without any LLM —
 * anchor left/right, four-card carousel and the orbit relation.
 */

const OUT = 'out/render';
const EPISODE = `${OUT}/lab-beat-free-episode.json`;
const SUMMARY = `${OUT}/lab-beat-free-summary.json`;
const DURATION_SEC = 3;
const SCENE_FRAMES = DURATION_SEC * SCENE_FPS;

const thesis = {
  lines: [{ segments: [{ text: 'тест', accent: true }], plate: 'none' as const }],
  align: 'center' as const,
  plate: 'none' as const,
};

function panelNode(title: string, value: string): TreeNode {
  return card(
    [
      text(title, 'caption', { color: 'muted', weight: 500 }),
      text(value, 'card', { color: 'surfaceInk', weight: 700 }),
      row([badge('чип')]),
    ],
    { fill: 'surface', border: true, radius: 40, padding: 48, gap: 24, width: 'fill' },
  );
}

function cardNode(label: string, value: string): TreeNode {
  return card(
    [icon('bell', 48), text(label, 'body', { color: 'surfaceInk', weight: 700 }), text(value, 'caption', { color: 'muted' })],
    { fill: 'surface', border: true, radius: 40, padding: 32, gap: 16, align: 'center', width: 'fill', grow: 1 },
  );
}

function sidePlan(id: string, side: 'start' | 'end'): { plan: FramePlan; fill: DetailerFill } {
  const panel = { id: 'panel', type: 'block' as const, kind: 'panel' as const, intent: 'карточка' };
  const anchor = { id: 'anchor', type: 'block' as const, kind: 'anchor' as const, count: 1, intent: 'объект', align: side };
  return {
    plan: framePlanSchema.parse({
      id,
      themeId: 'studio-light',
      thesis,
      header: { items: [{ id: 'thesis', type: 'thesis' }] },
      body: {
        shelves: [{ id: 'body', share: 1, items: [panel] }],
      },
      footer: { items: [anchor] },
    }),
    fill: {
      blocks: {
        panel: panelNode('сервис', '800 ₽'),
        anchor: row([icon('bell', 220)], { justify: side === 'start' ? 'start' : 'end', width: 'fill' }),
      },
      relations: {},
    },
  };
}

const carouselPlan: { plan: FramePlan; fill: DetailerFill } = {
  plan: framePlanSchema.parse({
    id: 'carousel-4',
    themeId: 'studio-dark',
    thesis,
    header: { items: [{ id: 'thesis', type: 'thesis' }] },
    body: {
      shelves: [
        {
          id: 'body',
          share: 1,
          items: [{ id: 'cards', type: 'block', kind: 'cards', count: 4, intent: 'четыре карточки' }],
        },
      ],
    },
    footer: { items: [{ id: 'footer-pill', type: 'decor', shape: 'pill', text: '4 карточки' }] },
  }),
  fill: {
    blocks: {
      cards: row(
        [
          cardNode('звонок', '48'),
          cardNode('банк', 'кредит'),
          cardNode('салон', 'окна'),
          cardNode('клиника', 'услуги'),
        ],
        { gap: 16, width: 'fill', align: 'center', grow: 1 },
      ),
    },
    relations: {},
  },
};

const orbitPlan: { plan: FramePlan; fill: DetailerFill } = {
  plan: framePlanSchema.parse({
    id: 'orbit',
    themeId: 'studio-dark',
    thesis,
    header: { items: [{ id: 'thesis', type: 'thesis' }] },
    body: {
      shelves: [
        {
          id: 'ring',
          share: 1,
          items: [{ id: 'orbit', type: 'relation', relation: 'orbit', variant: 'ring', intent: 'шесть спутников' }],
        },
      ],
    },
    footer: { items: [{ id: 'footer-pill', type: 'decor', shape: 'pill', text: '4 звонка' }] },
  }),
  fill: {
    blocks: {},
    relations: {
      orbit: {
        center: { value: '4', label: 'звонка' },
        items: [
          { title: 'Банк', note: 'кредит' },
          { title: 'Салон', note: 'окна' },
          { title: 'Клиника', note: 'услуги' },
          { title: 'Банкомат', note: 'комиссия' },
          { title: 'Оператор', note: 'тариф' },
          { title: 'Курьер', note: 'заказ' },
        ],
      },
    },
  },
};

const scatterPlan: { plan: FramePlan; fill: DetailerFill } = {
  plan: framePlanSchema.parse({
    id: 'footer-scatter',
    themeId: 'studio-light',
    thesis,
    header: { items: [{ id: 'thesis', type: 'thesis' }] },
    body: {
      shelves: [
        {
          id: 'body',
          share: 1,
          items: [{ id: 'panel', type: 'block', kind: 'panel', intent: 'карточка' }],
        },
      ],
    },
    footer: {
      items: [
        {
          id: 'scatter',
          type: 'composite',
          intent: 'разбросанные пилюли в невидимых ячейках',
          blueprint: {
            type: 'grid',
            columns: 3,
            rows: 2,
            gap: 12,
            children: [
              { type: 'badge', value: 'доставка' },
              { type: 'spacer' },
              { type: 'badge', value: 'сбор', tone: 'accent' },
              { type: 'spacer' },
              { type: 'badge', value: 'чаевые' },
              { type: 'spacer' },
            ],
          },
        },
      ],
    },
  }),
  fill: { blocks: { panel: panelNode('сервис', '800 ₽') }, relations: {} },
};

const accentPlan: { plan: FramePlan; fill: DetailerFill } = {
  plan: framePlanSchema.parse({
    id: 'footer-accent',
    themeId: 'studio-dark',
    thesis,
    header: { items: [{ id: 'thesis', type: 'thesis' }] },
    body: {
      shelves: [
        {
          id: 'body',
          share: 1,
          items: [{ id: 'panel', type: 'block', kind: 'panel', intent: 'карточка' }],
        },
      ],
    },
    footer: {
      items: [
        {
          id: 'accent',
          type: 'text',
          role: 'accent',
          lines: [
            {
              segments: [{ text: 'итог ' }, { text: 'проверен', accent: true }],
              plate: 'none',
            },
          ],
        },
      ],
    },
  }),
  fill: { blocks: { panel: panelNode('сервис', '800 ₽') }, relations: {} },
};

const uiChatPlan: { plan: FramePlan; fill: DetailerFill } = {
  plan: framePlanSchema.parse({
    id: 'ui-chat',
    category: 'visual-helper',
    themeId: 'studio-dark',
    thesis,
    header: { items: [{ id: 'thesis', type: 'thesis' }] },
    body: {
      shelves: [
        {
          id: 'body',
          share: 1,
          items: [
            {
              id: 'helper',
              type: 'ui',
              artifact: 'переписка с поддержкой',
              intent: 'показать ответ поддержки',
              blueprint: {
                type: 'stack',
                gap: 12,
                children: [
                  {
                    type: 'row',
                    justify: 'start',
                    align: 'end',
                    gap: 8,
                    children: [
                      {
                        type: 'card',
                        fill: 'background',
                        border: true,
                        radius: 64,
                        padding: 12,
                        children: [{ type: 'text', value: 'А', token: 'caption' }],
                      },
                      {
                        type: 'card',
                        fill: 'surface',
                        border: true,
                        radius: 24,
                        padding: 16,
                        children: [{ type: 'text', value: 'Когда доставите?', token: 'body' }],
                      },
                    ],
                  },
                  {
                    type: 'row',
                    justify: 'end',
                    align: 'end',
                    gap: 8,
                    children: [
                      {
                        type: 'card',
                        fill: 'accent',
                        radius: 24,
                        padding: 16,
                        children: [{ type: 'text', value: 'Уже в пути', token: 'body', color: 'accentInk' }],
                      },
                      {
                        type: 'card',
                        fill: 'background',
                        border: true,
                        radius: 64,
                        padding: 12,
                        children: [{ type: 'text', value: 'курьер', token: 'caption' }],
                      },
                    ],
                  },
                ],
              },
            },
          ],
        },
      ],
    },
    footer: { items: [{ id: 'pill', type: 'decor', shape: 'pill', text: 'ответ' }] },
  }),
  fill: { blocks: {}, relations: {} },
};

const uiCalendarPlan: { plan: FramePlan; fill: DetailerFill } = {
  plan: framePlanSchema.parse({
    id: 'ui-calendar',
    category: 'visual-helper',
    themeId: 'studio-light',
    thesis,
    header: { items: [{ id: 'thesis', type: 'thesis' }] },
    body: {
      shelves: [
        {
          id: 'body',
          share: 1,
          items: [
            {
              id: 'helper',
              type: 'ui',
              artifact: 'календарь записи',
              intent: 'выбрать свободный слот',
              blueprint: {
                type: 'stack',
                gap: 12,
                children: [
                  {
                    type: 'row',
                    justify: 'between',
                    align: 'center',
                    children: [
                      { type: 'text', value: 'Запись', token: 'card' },
                      { type: 'badge', value: 'март', tone: 'accent' },
                    ],
                  },
                  {
                    type: 'grid',
                    columns: 2,
                    gap: 12,
                    children: [
                      {
                        type: 'card',
                        fill: 'surface',
                        border: true,
                        radius: 24,
                        padding: 16,
                        children: [{ type: 'text', value: 'пн 10:00', token: 'body' }],
                      },
                      {
                        type: 'card',
                        fill: 'surface',
                        border: true,
                        radius: 24,
                        padding: 16,
                        children: [{ type: 'text', value: 'вт 12:30', token: 'body' }],
                      },
                      {
                        type: 'card',
                        fill: 'surface',
                        border: true,
                        radius: 24,
                        padding: 16,
                        children: [{ type: 'text', value: 'ср 15:00', token: 'body' }],
                      },
                      {
                        type: 'card',
                        fill: 'surface',
                        border: true,
                        radius: 24,
                        padding: 16,
                        children: [{ type: 'text', value: 'чт 18:15', token: 'body' }],
                      },
                    ],
                  },
                ],
              },
            },
          ],
        },
      ],
    },
    footer: { items: [{ id: 'anchor', type: 'block', kind: 'anchor', count: 1, intent: 'иконка слота' }] },
  }),
  fill: { blocks: { anchor: icon('bell', 200) }, relations: {} },
};

const CASES = [
  sidePlan('anchor-left', 'start'),
  sidePlan('anchor-right', 'end'),
  carouselPlan,
  orbitPlan,
  scatterPlan,
  accentPlan,
  uiChatPlan,
  uiCalendarPlan,
];

async function main(): Promise<void> {
  await mkdir(OUT, { recursive: true });
  const built = CASES.map(({ plan, fill }) => {
    const resolved = assembleFramePlan(plan, fill);
    const compiled = compileBeat(resolved);
    return { plan, compiled, signature: compiled.signature };
  });
  const scenes = built.map(({ plan, compiled }) => ({
    id: plan.id,
    device: 'tree' as const,
    anchor: 'auto' as const,
    scale: 'full' as const,
    zoom: 1,
    align: 'start' as const,
    durationSec: DURATION_SEC,
    revealSec: 0.4,
    narration: plan.id,
    themeId: plan.themeId,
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
        cases: built.map(({ plan, compiled, signature }) => ({
          id: plan.id,
          category: plan.category,
          uiArtifact: plan.body.shelves.flatMap((shelf) => shelf.items).find((item) => item.type === 'ui')?.artifact ?? null,
          signature,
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
  console.log(`beat-free: ${String(built.length)} frames -> ${EPISODE}`);
  console.log(
    `stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${EPISODE} --out ${OUT} --name lab-beat-free --stills ${stills.join(',')} --stills-only`,
  );
}

void main();

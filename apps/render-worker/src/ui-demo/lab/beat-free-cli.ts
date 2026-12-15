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
  const reverse = side === 'end';
  const panel = { id: 'panel', type: 'block' as const, kind: 'panel' as const, intent: 'карточка', share: 1.4 };
  const anchor = { id: 'anchor', type: 'block' as const, kind: 'anchor' as const, count: 1, intent: 'объект', share: 0.6, align: side };
  return {
    plan: framePlanSchema.parse({
      id,
      themeId: 'studio-light',
      thesis,
      shelves: [
        { id: 'title', share: 0.15, items: [{ id: 'thesis', type: 'thesis' }] },
        {
          id: 'body',
          share: 0.35,
          flow: 'row',
          gap: 24,
          paddingX: 32,
          align: 'stretch',
          items: reverse ? [panel, anchor] : [anchor, panel],
        },
        { id: 'air', share: 0.5, items: [] },
      ],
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
    shelves: [
      { id: 'title', share: 0.15, items: [{ id: 'thesis', type: 'thesis' }] },
      {
        id: 'body',
        share: 0.35,
        paddingX: 32,
        items: [{ id: 'cards', type: 'block', kind: 'cards', count: 4, intent: 'четыре карточки' }],
      },
      { id: 'air', share: 0.5, items: [] },
    ],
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
        { gap: 16, width: 'fill', align: 'stretch', grow: 1 },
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
    shelves: [
      { id: 'title', share: 0.2, items: [{ id: 'thesis', type: 'thesis' }] },
      {
        id: 'ring',
        share: 0.8,
        paddingX: 32,
        paddingY: 24,
        items: [{ id: 'orbit', type: 'relation', relation: 'orbit', variant: 'ring', intent: 'три спутника' }],
      },
    ],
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
        ],
      },
    },
  },
};

const CASES = [sidePlan('anchor-left', 'start'), sidePlan('anchor-right', 'end'), carouselPlan, orbitPlan];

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

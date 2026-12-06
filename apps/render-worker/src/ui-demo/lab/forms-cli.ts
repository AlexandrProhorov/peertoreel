import { mkdir, writeFile } from 'node:fs/promises';
import { SCENE_FPS } from '../../video-target.js';
import type { FrameAnchor } from '../scene-kit/tree/anchor.js';
import { treeIssues } from '../scene-kit/tree/schema.js';
import { compileForm } from '../scene-kit/forms/compile.js';
import { FORM_FIXTURES } from '../scene-kit/forms/fixtures.js';

const OUT = 'out/lab-forms';
const DURATION_SEC = 3;
const SCENE_FRAMES = DURATION_SEC * SCENE_FPS;

interface FormCase {
  readonly id: string;
  readonly label: string;
  readonly anchor: FrameAnchor;
  readonly tree: ReturnType<typeof compileForm>['tree'];
  readonly key: string;
}

function buildCases(): FormCase[] {
  const cases: FormCase[] = [];

  for (const fixture of FORM_FIXTURES) {
    const built = compileForm(fixture.spec);
    const anchors: FrameAnchor[] = fixture.id === 'feed' ? ['top', 'middle', 'bottom'] : ['top'];
    for (const anchor of anchors) {
      cases.push({
        id: `${fixture.id}-${anchor}`,
        label: `${fixture.label} ${anchor === 'top' ? 'сверху' : anchor === 'middle' ? 'по центру' : 'снизу'}`,
        anchor,
        tree: built.tree,
        key: built.key,
      });
    }
  }

  return cases;
}

async function main(): Promise<void> {
  const cases = buildCases();
  await mkdir(OUT, { recursive: true });

  const scenes = cases.map((entry) => ({
    id: entry.id,
    device: 'tree' as const,
    anchor: entry.anchor,
    durationSec: DURATION_SEC,
    revealSec: 0.4,
    narration: entry.label,
    themeId: 'studio-dark',
    tree: entry.tree,
  }));

  const stills = cases.map(
    (_, index) => index * SCENE_FRAMES + Math.round(SCENE_FRAMES * 0.75),
  );
  const broken = cases.flatMap((entry) =>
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
        cases: cases.map((entry) => ({
          id: entry.id,
          key: entry.key,
          anchor: entry.anchor,
          issues: treeIssues(entry.tree),
        })),
        stills,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(`forms lab: ${String(cases.length)} cases, ${String(broken.length)} broken`);
  console.log(`lint: pnpm --filter @peertoreel/render-worker ui:lint -- --input ${OUT}/episode.json`);
  console.log(
    `stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${OUT}/episode.json --out ${OUT}/render --stills ${stills.join(',')} --stills-only`,
  );

  if (broken.length > 0) throw new Error(broken.join(' | '));
}

void main();

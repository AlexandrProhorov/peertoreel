import { mkdir, writeFile } from 'node:fs/promises';
import { SCENE_FPS } from '../../video-target.js';
import { treeIssues } from '../scene-kit/tree/schema.js';
import { StorySpecError, compileFrame } from '../scene-kit/stories/compile.js';
import { FRAME_EXAMPLES } from '../scene-kit/stories/examples.js';
import { STORY_NAMES } from '../scene-kit/stories/schema.js';

const OUT = 'out/lab-stories';
const DURATION_SEC = 3;
const SCENE_FRAMES = DURATION_SEC * SCENE_FPS;

const REQUESTS = STORY_NAMES.map((story) => FRAME_EXAMPLES[story]);

async function main(): Promise<void> {
  await mkdir(OUT, { recursive: true });

  const built = REQUESTS.map((request) => {
    try {
      return compileFrame(request);
    } catch (error: unknown) {
      if (error instanceof StorySpecError) {
        const first = request.forms[0];
        const label = first !== undefined && 'story' in first ? first.story : 'blocks';
        throw new Error(
          `${label}: ${error.issues.map((issue) => `${issue.code}: ${issue.message}`).join('; ')}`,
        );
      }
      throw error;
    }
  });

  const scenes = built.map((frame) => ({
    id:
      frame.forms[0] === undefined
        ? 'frame'
        : frame.forms[0].story === null
          ? 'blocks'
          : `${frame.forms[0].story}-${frame.forms[0].variant}`,
    device: 'tree' as const,
    anchor: frame.placement.anchor,
    scale: frame.placement.width,
    zoom: frame.placement.zoom ?? 1,
    align: frame.placement.align,
    durationSec: DURATION_SEC,
    revealSec: 0.4,
    narration: frame.key,
    themeId: 'studio-dark',
    tree: frame.tree,
  }));

  const stills = built.map(
    (_, index) => index * SCENE_FRAMES + Math.round(SCENE_FRAMES * 0.75),
  );
  const broken = built.flatMap((frame) =>
    treeIssues(frame.tree).map((issue) => `${frame.key}: ${issue}`),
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
        stories: built.map((frame) => ({
          key: frame.key,
          layout: frame.layout,
          forms: frame.forms.map((form) => ({
            story: form.story,
            variant: form.variant,
            key: form.key,
            unitScale: form.unitScale,
            fit: form.fit,
            count: form.count,
          })),
          placement: frame.placement,
          issues: treeIssues(frame.tree),
        })),
        stills,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(`stories: ${String(built.length)} frames, ${String(broken.length)} broken`);
  console.log(`lint: pnpm --filter @peertoreel/render-worker ui:lint -- --input ${OUT}/episode.json`);
  console.log(
    `stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${OUT}/episode.json --out ${OUT}/render --stills ${stills.join(',')} --stills-only`,
  );

  if (broken.length > 0) throw new Error(broken.join(' | '));
}

void main();

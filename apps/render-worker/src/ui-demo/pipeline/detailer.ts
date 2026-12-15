import path from 'node:path';
import type { ArchitectPlan, BeatBrief } from '@peertoreel/contracts';
import {
  assembleBeatPlan,
  detailerBlocksSchema,
} from '../scene-kit/beats/architect.js';
import type { BeatArchetype } from '../scene-kit/beats/archetypes.js';
import { compileBeat, type CompiledBeat } from '../scene-kit/beats/compile.js';
import type { BeatPlan } from '../scene-kit/beats/plan.js';
import { blockShelfIndices } from '../scene-kit/beats/series.js';
import type { TreeNode } from '../scene-kit/tree/schema.js';
import { addUsage, emptyUsage, type StageContext, type Usage } from './context.js';
import {
  beatScene,
  chat,
  makeEpisode,
  measureEpisode,
  parseJson,
} from './support.js';

export interface DetailerPrompts {
  readonly system: string;
  readonly user: string;
}

export interface DetailerStageResult {
  readonly blocks: Record<string, TreeNode>;
  readonly beatPlan: BeatPlan;
  readonly compiled: CompiledBeat;
  readonly lint: string[];
  readonly usage: Usage;
  readonly attempts: number;
}

/** Stage 3: fill the block shelves with frame-vocabulary subtrees; DOM lint is the retry gate. */
export async function runDetailerStage(
  brief: BeatBrief,
  architect: ArchitectPlan,
  archetype: BeatArchetype,
  ctx: StageContext,
  prompts: DetailerPrompts,
  lintOutDir: string,
): Promise<DetailerStageResult> {
  const base = prompts.user
    .replace('{{brief}}', JSON.stringify(brief, null, 2))
    .replace('{{plan}}', JSON.stringify(architect, null, 2))
    .replace('{{shelfIndices}}', blockShelfIndices(archetype).join(', '));
  const usage = emptyUsage();
  let problems = '';

  for (let attempt = 1; attempt <= 4; attempt += 1) {
    const user =
      problems.length === 0
        ? base
        : `${base}\n\nПрошлый ответ не прошёл проверку (включая замер DOM):\n${problems}\n\nВерни только исправленный JSON.`;
    const result = await chat(ctx.credentials, prompts.system, user, ctx.think, 6000);
    addUsage(usage, result.usage);
    const raw = parseJson(result.content);
    if (raw === null) {
      problems = '- [json] ответ не является JSON-объектом';
      continue;
    }
    if (raw.error === 'plan-gap') throw new Error(`plan-gap (detailer ${brief.id}): ${String(raw.missing ?? 'unknown')}`);
    const parsed = detailerBlocksSchema.safeParse(raw);
    if (!parsed.success) {
      problems = parsed.error.issues
        .slice(0, 8)
        .map((issue) => `- [schema] ${issue.path.join('.')}: ${issue.message}`)
        .join('\n');
      continue;
    }
    try {
      const candidatePlan = assembleBeatPlan(architect, parsed.data.blocks);
      const candidateCompiled = compileBeat(candidatePlan);
      const episode = makeEpisode([
        beatScene({ id: brief.id, themeId: architect.themeId, tree: candidateCompiled.tree, narration: brief.thesis }),
      ]);
      const outcome = await measureEpisode(episode, path.join(lintOutDir, `${brief.id}-lint`));
      if (!outcome.ok) {
        const errors = outcome.violations.filter((violation) => violation.severity === 'error');
        const lines: string[] = outcome.probeErrors.map((item) => `- [probe] ${item}`);
        for (const violation of errors) {
          const y = violation.rect === undefined ? null : violation.rect.y / 1920;
          const shelfIndex = y === null ? -1 : candidateCompiled.shelves.findIndex((shelf) => y >= shelf.top - 0.02 && y <= shelf.top + shelf.height + 0.02);
          const archShelf = shelfIndex >= 0 ? architect.shelves[shelfIndex] : undefined;
          const shelfLabel =
            archShelf === undefined
              ? 'кадр'
              : archShelf.role === 'block'
                ? `полка ${String(shelfIndex)} (${archShelf.kind})`
                : `полка ${String(shelfIndex)} (${archShelf.role})`;
          const rect = violation.rect === undefined ? '' : ` [x=${String(Math.round(violation.rect.x))} y=${String(Math.round(violation.rect.y))} w=${String(Math.round(violation.rect.width))} h=${String(Math.round(violation.rect.height))}]`;
          const hint = violation.message.includes('tall')
            ? ' — уменьши высоту содержимого: padding карточки до 32, gap до 16, иконку до 120 или убери строку'
            : violation.message.includes('wide')
              ? ' — сократи строку или уменьши кегль на шаг'
              : '';
          lines.push(`- [${violation.rule}] ${shelfLabel}: ${violation.message}${rect}${hint}`);
        }
        problems = lines.join('\n');
        console.log(`  [${brief.id}] detailer attempt ${String(attempt)}: lint issues, retrying`);
        continue;
      }
      const lint = outcome.violations.map(
        (violation) => `[${violation.severity}] ${violation.rule} ${violation.element}: ${violation.message}`,
      );
      return {
        blocks: parsed.data.blocks,
        beatPlan: candidatePlan,
        compiled: candidateCompiled,
        lint,
        usage,
        attempts: attempt,
      };
    } catch (error: unknown) {
      problems =
        error instanceof Error
          ? error.message
              .split('; ')
              .map((item) => `- ${item}`)
              .join('\n')
          : String(error);
    }
  }
  throw new Error(`detailer stage failed for ${brief.id}:\n${problems}`);
}

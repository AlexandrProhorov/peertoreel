import {
  architectFillSchema,
  type ArchitectPlan,
  type BeatBrief,
} from '@peertoreel/contracts';
import { checkArchitectPlan, normalizeArchitectPlan } from '../scene-kit/beats/architect.js';
import type { BeatArchetype } from '../scene-kit/beats/archetypes.js';
import { archetypeSkeleton, composeArchitectPlan, SeriesAssemblyError } from '../scene-kit/beats/series.js';
import { addUsage, emptyUsage, type StageContext, type Usage } from './context.js';
import { chat, parseJson } from './support.js';

export interface ArchitectPrompts {
  readonly system: string;
  readonly user: string;
}

export interface ArchitectStageResult {
  readonly plan: ArchitectPlan;
  readonly archetype: BeatArchetype;
  readonly repairs: string[];
  readonly usage: Usage;
  readonly attempts: number;
}

/** Stage 2: fill the code-assigned archetype with theme, thesis and intents. */
export async function runArchitectStage(
  brief: BeatBrief,
  archetype: BeatArchetype,
  notes: readonly string[],
  ctx: StageContext,
  prompts: ArchitectPrompts,
): Promise<ArchitectStageResult> {
  const briefJson = JSON.stringify(brief, null, 2);
  const skeletonJson = JSON.stringify(archetypeSkeleton(archetype), null, 2);
  const revisionBlock = notes.length === 0 ? '' : `Замечания Critic’а к этому биту:\n${notes.map((note) => `- ${note}`).join('\n')}\n`;
  const base = prompts.user
    .replace('{{brief}}', briefJson)
    .replace('{{archetype}}', skeletonJson)
    .replace('{{revision}}', revisionBlock);
  const usage = emptyUsage();
  let problems = '';

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const user = problems.length === 0 ? base : `${base}\n\nПрошлый ответ не прошёл проверку:\n${problems}\n\nВерни только исправленный JSON.`;
    const result = await chat(ctx.credentials, prompts.system, user, ctx.think, 4000);
    addUsage(usage, result.usage);
    const raw = parseJson(result.content);
    if (raw === null) {
      problems = '- [json] ответ не является JSON-объектом';
      continue;
    }
    if (raw.error === 'plan-gap') throw new Error(`plan-gap (architect ${brief.id}): ${String(raw.missing ?? 'unknown')}`);
    const parsed = architectFillSchema.safeParse(raw);
    if (!parsed.success) {
      problems = parsed.error.issues
        .slice(0, 8)
        .map((issue) => `- [schema] ${issue.path.join('.')}: ${issue.message}`)
        .join('\n');
      continue;
    }
    if (parsed.data.archetypeId !== archetype.id) {
      problems = `- [archetype] archetypeId must be "${archetype.id}", got "${parsed.data.archetypeId}"`;
      continue;
    }
    try {
      const composed = composeArchitectPlan(brief.id, archetype, parsed.data);
      const repaired = normalizeArchitectPlan(composed);
      const issues = checkArchitectPlan(repaired.plan);
      const errors = issues.filter((issue) => issue.level === 'error');
      if (errors.length > 0) {
        problems = errors.map((issue) => `- [${issue.rule}] ${issue.message}`).join('\n');
        continue;
      }
      return { plan: repaired.plan, archetype, repairs: repaired.repairs, usage, attempts: attempt };
    } catch (error: unknown) {
      problems =
        error instanceof SeriesAssemblyError
          ? error.issues.map((issue) => `- ${issue}`).join('\n')
          : error instanceof Error
            ? error.message
            : String(error);
    }
  }
  throw new Error(`architect stage failed for ${brief.id}:\n${problems}`);
}

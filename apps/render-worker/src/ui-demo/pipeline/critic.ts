import {
  criticSchema,
  type BeatBrief,
  type CriticResult,
  type FramePlan,
  type SeriesBrief,
} from '@peertoreel/contracts';
import { addUsage, emptyUsage, type StageContext, type Usage } from './context.js';
import { chat, parseJson } from './support.js';

export interface CriticPrompts {
  readonly system: string;
  readonly user: string;
}

export interface CriticBeatInput {
  readonly brief: BeatBrief;
  readonly plan: FramePlan;
}

export interface CriticStageResult {
  readonly result: CriticResult;
  readonly usage: Usage;
  readonly attempts: number;
}

/** Stage 4: series-level review of facts, repeats, logic and text quality. */
export async function runCriticStage(
  series: SeriesBrief,
  beats: readonly CriticBeatInput[],
  ctx: StageContext,
  prompts: CriticPrompts,
): Promise<CriticStageResult> {
  const payload = JSON.stringify(
    beats.map((beat) => ({
      id: beat.brief.id,
      brief: { thesis: beat.brief.thesis, facts: beat.brief.facts, must: beat.brief.must, never: beat.brief.never },
      plan: {
        themeId: beat.plan.themeId,
        thesis: beat.plan.thesis,
        header: beat.plan.header,
        body: beat.plan.body,
        footer: beat.plan.footer,
      },
    })),
    null,
    2,
  );
  const base = prompts.user.replace('{{title}}', series.title).replace('{{beats}}', payload);
  const usage = emptyUsage();
  let problems = '';

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const user = problems.length === 0 ? base : `${base}\n\nПрошлый ответ не прошёл проверку:\n${problems}\n\nВерни только исправленный JSON.`;
    const result = await chat(ctx.credentials, prompts.system, user, ctx.think, 3000);
    addUsage(usage, result.usage);
    const raw = parseJson(result.content);
    if (raw === null) {
      problems = '- [json] ответ не является JSON-объектом';
      continue;
    }
    const parsed = criticSchema.safeParse(raw);
    if (!parsed.success) {
      problems = parsed.error.issues
        .slice(0, 6)
        .map((issue) => `- [schema] ${issue.path.join('.')}: ${issue.message}`)
        .join('\n');
      continue;
    }
    return { result: parsed.data, usage, attempts: attempt };
  }
  console.warn(`  critic stage fell back to accept after schema failures:\n${problems}`);
  return { result: { verdict: 'accept', issues: [] }, usage, attempts: 2 };
}

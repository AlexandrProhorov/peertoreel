import {
  seriesBriefSchema,
  topicBriefSchema,
  type SeriesBrief,
  type TopicBrief,
} from '@peertoreel/contracts';
import { validateSeriesBrief } from '../scene-kit/beats/series.js';
import { addUsage, emptyUsage, type StageContext, type Usage } from './context.js';
import { chat, parseJson } from './support.js';

export interface BeatsPrompts {
  readonly system: string;
  readonly user: string;
}

export interface BeatsStageResult {
  readonly brief: SeriesBrief;
  readonly usage: Usage;
  readonly attempts: number;
}

/** Stage 1: topic + raw facts -> SeriesBrief (6-8 beat briefs). */
export async function runBeatsStage(
  topicInput: TopicBrief,
  ctx: StageContext,
  prompts: BeatsPrompts,
): Promise<BeatsStageResult> {
  const topic = topicBriefSchema.parse(topicInput);
  const base = prompts.user
    .replace('{{topic}}', JSON.stringify(topic, null, 2))
    .replace('{{beatsCount}}', String(topic.beatsCount));
  const usage = emptyUsage();
  let problems = '';

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const user = problems.length === 0 ? base : `${base}\n\nПрошлый ответ не прошёл проверку:\n${problems}\n\nВерни только исправленный JSON.`;
    const result = await chat(ctx.credentials, prompts.system, user, ctx.think, 5000);
    addUsage(usage, result.usage);
    const raw = parseJson(result.content);
    if (raw === null) {
      problems = '- [json] ответ не является JSON-объектом';
      continue;
    }
    if (raw.error === 'plan-gap') throw new Error(`plan-gap (beats): ${String(raw.missing ?? 'unknown')}`);
    const parsed = seriesBriefSchema.safeParse(raw);
    if (!parsed.success) {
      problems = parsed.error.issues
        .slice(0, 8)
        .map((issue) => `- [schema] ${issue.path.join('.')}: ${issue.message}`)
        .join('\n');
      continue;
    }
    const issues = validateSeriesBrief(topic, parsed.data);
    if (issues.length > 0) {
      problems = issues.map((issue) => `- ${issue}`).join('\n');
      continue;
    }
    return { brief: parsed.data, usage, attempts: attempt };
  }
  throw new Error(`beats stage failed for ${topic.id}:\n${problems}`);
}

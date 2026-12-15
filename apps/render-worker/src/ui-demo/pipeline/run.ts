import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  topicBriefSchema,
  type BeatBrief,
  type CriticResult,
  type FramePlan,
  type SeriesBrief,
  type TopicBrief,
} from '@peertoreel/contracts';
import type { CompiledBeat } from '../scene-kit/beats/compile.js';
import type { ResolvedFramePlan } from '../scene-kit/beats/plan.js';
import { runArchitectStage } from './architect.js';
import { runBeatsStage } from './beats.js';
import { addUsage, emptyUsage, tokensOf, type Credentials, type StageContext, type Usage } from './context.js';
import { runCriticStage } from './critic.js';
import { runDetailerStage } from './detailer.js';
import { beatScene, makeEpisode, readPrompt, stillFrames } from './support.js';

export interface TopicPipelineOptions {
  readonly seed: number;
  readonly think: boolean;
  readonly durationSec: number;
  readonly outRoot: string;
  readonly credentials: Credentials;
}

export interface BeatRun {
  readonly brief: BeatBrief;
  readonly plan: FramePlan;
  readonly blocks: Record<string, unknown>;
  readonly relations: Record<string, Record<string, unknown>>;
  readonly resolved: ResolvedFramePlan;
  readonly compiled: CompiledBeat;
  readonly signature: string;
  readonly lint: string[];
  readonly repairs: string[];
  readonly attempts: { readonly architect: number; readonly detailer: number };
  readonly usage: { readonly architect: Usage; readonly detailer: Usage };
}

export interface TopicPipelineResult {
  readonly topic: TopicBrief;
  readonly series: SeriesBrief;
  readonly beats: readonly BeatRun[];
  readonly critic: CriticResult;
  readonly criticRounds: number;
  readonly usage: {
    readonly beats: Usage;
    readonly architect: Usage;
    readonly detailer: Usage;
    readonly critic: Usage;
    readonly total: Usage;
  };
  readonly seriesDir: string;
  readonly episodePath: string;
  readonly reportPath: string;
  readonly frames: readonly number[];
  readonly durationSec: number;
  readonly elapsedSec: number;
}

/** Seed only sets diversity constraints; it never picks a structural template. */
function constraintLines(seed: number, previous: BeatRun | undefined): string[] {
  const lines = [`seed ${String(seed)}: сочини композицию под содержание бита, не бери готовый шаблон из примеров`];
  if (previous !== undefined) {
    lines.push(`не повторяй макро-сигнатуру предыдущего бита: ${previous.signature}`);
    lines.push(`не повторяй тему предыдущего бита: ${previous.plan.themeId}`);
    lines.push('смени вид полок, угол/якорь или порядок блоков относительно предыдущего бита');
  }
  return lines;
}

export async function runTopicPipeline(
  topicInput: TopicBrief,
  options: TopicPipelineOptions,
): Promise<TopicPipelineResult> {
  const topic = topicBriefSchema.parse(topicInput);
  const startedAt = Date.now();
  const ctx: StageContext = { credentials: options.credentials, think: options.think };
  const seriesDir = path.join(options.outRoot, topic.id);
  await mkdir(seriesDir, { recursive: true });

  const beatsPrompts = { system: await readPrompt('beats-system.md'), user: await readPrompt('beats-user.md') };
  const architectPrompts = { system: await readPrompt('architect-system.md'), user: await readPrompt('architect-user.md') };
  const detailerPrompts = {
    system: await readPrompt('detailer-system.md'),
    user: await readPrompt('detailer-user.md'),
  };
  const criticPrompts = { system: await readPrompt('critic-system.md'), user: await readPrompt('critic-user.md') };

  // Stage 1: topic -> series of beat briefs.
  const beatsStage = await runBeatsStage(topic, ctx, beatsPrompts);
  const series = beatsStage.brief;
  await writeFile(path.join(seriesDir, 'series-brief.json'), `${JSON.stringify(series, null, 2)}\n`, 'utf8');
  console.log(`topic ${topic.id}: ${String(series.beats.length)} beat(s), title: ${series.title}`);

  const usage = {
    beats: beatsStage.usage,
    architect: emptyUsage(),
    detailer: emptyUsage(),
    critic: emptyUsage(),
  };

  const designBeat = async (
    brief: BeatBrief,
    constraints: readonly string[],
    notes: readonly string[],
  ): Promise<BeatRun> => {
    const extra = [...constraints, ...notes.map((note) => `Critic: ${note}`)];
    const architect = await runArchitectStage(brief, extra, ctx, architectPrompts);
    addUsage(usage.architect, architect.usage);
    for (const repair of architect.repairs) console.log(`  [${brief.id}] repair: ${repair}`);
    const detailer = await runDetailerStage(brief, architect.plan, ctx, detailerPrompts, seriesDir);
    addUsage(usage.detailer, detailer.usage);
    for (const line of detailer.lint) console.log(`  [${brief.id}] lint: ${line}`);
    console.log(
      `  beat ${brief.id}: theme=${architect.plan.themeId}, thesis=${detailer.compiled.thesis.token} (${String(
        Math.round(detailer.compiled.thesis.maxLineWidth),
      )}px), signature=${detailer.compiled.signature}, attempts=${String(architect.attempts)}/${String(
        detailer.attempts,
      )}, tokens=${String(tokensOf(architect.usage) + tokensOf(detailer.usage))}`,
    );
    return {
      brief,
      plan: architect.plan,
      blocks: detailer.blocks,
      relations: detailer.relations,
      resolved: detailer.resolved,
      compiled: detailer.compiled,
      signature: detailer.compiled.signature,
      lint: detailer.lint,
      repairs: architect.repairs,
      attempts: { architect: architect.attempts, detailer: detailer.attempts },
      usage: { architect: architect.usage, detailer: detailer.usage },
    };
  };

  // Stage 2 + 3: architect + detailer per beat; adjacent beats must differ in macro-signature.
  const beats: BeatRun[] = [];
  for (const brief of series.beats) {
    const previous = beats[beats.length - 1];
    const constraints = constraintLines(Math.trunc(options.seed), previous);
    let accepted = await designBeat(brief, constraints, []);
    if (previous !== undefined && accepted.signature === previous.signature) {
      console.log(`  [${brief.id}] signature repeated "${accepted.signature}", retrying with constraint`);
      accepted = await designBeat(
        brief,
        [...constraints, `макро-сигнатура "${accepted.signature}" повторилась — собери другой кадр`],
        [],
      );
    }
    beats.push(accepted);
  }

  // Stage 4: critic, with one revision pass for flagged beats.
  const criticInput = () => beats.map((beat) => ({ brief: beat.brief, plan: beat.plan }));
  let criticStage = await runCriticStage(series, criticInput(), ctx, criticPrompts);
  addUsage(usage.critic, criticStage.usage);
  let critic = criticStage.result;
  let criticRounds = 1;
  console.log(`critic round 1: ${critic.verdict}${critic.issues.length > 0 ? ` (${String(critic.issues.length)} issue(s))` : ''}`);
  for (const issue of critic.issues) console.log(`  [${issue.kind}] ${issue.beatId}: ${issue.message}`);

  if (critic.verdict === 'revise') {
    const byBeat = new Map<string, string[]>();
    for (const issue of critic.issues) {
      const list = byBeat.get(issue.beatId) ?? [];
      list.push(`[${issue.kind}] ${issue.message}`);
      byBeat.set(issue.beatId, list);
    }
    const revised: BeatRun[] = [];
    for (const [index, brief] of series.beats.entries()) {
      const notes = byBeat.get(brief.id);
      if (notes === undefined) {
        const existing = beats[index];
        if (existing !== undefined) revised.push(existing);
        continue;
      }
      console.log(`  revising ${brief.id}...`);
      const previous = revised[revised.length - 1];
      revised.push(await designBeat(brief, constraintLines(Math.trunc(options.seed), previous), notes));
    }
    for (const [index, beat] of revised.entries()) beats[index] = beat;
    criticRounds = 2;
    criticStage = await runCriticStage(series, criticInput(), ctx, criticPrompts);
    addUsage(usage.critic, criticStage.usage);
    critic = criticStage.result;
    console.log(`critic round 2: ${critic.verdict}${critic.issues.length > 0 ? ` (${String(critic.issues.length)} issue(s))` : ''}`);
    for (const issue of critic.issues) console.log(`  [${issue.kind}] ${issue.beatId}: ${issue.message}`);
  }

  // Stage 5: deterministic builder -> UiEpisode + artifacts.
  const scenes = beats.map((beat) =>
    beatScene({
      id: `${series.id}-${beat.brief.id}`,
      themeId: beat.plan.themeId,
      tree: beat.compiled.tree,
      narration: beat.brief.thesis,
      durationSec: options.durationSec,
    }),
  );
  const episode = makeEpisode(scenes);
  const frames = stillFrames(scenes);
  const sceneFrames = scenes.map((scene) => Math.max(1, Math.round(scene.durationSec * 30)));
  const durationSec = sceneFrames.reduce((sum, count) => sum + count, 0) / 30;

  const episodePath = path.join(seriesDir, 'episode.json');
  await writeFile(episodePath, `${JSON.stringify(episode, null, 2)}\n`, 'utf8');
  for (const beat of beats) {
    const beatDir = path.join(seriesDir, 'beats', beat.brief.id);
    await mkdir(beatDir, { recursive: true });
    await writeFile(path.join(beatDir, 'architect.json'), `${JSON.stringify(beat.plan, null, 2)}\n`, 'utf8');
    await writeFile(
      path.join(beatDir, 'blocks.json'),
      `${JSON.stringify({ blocks: beat.blocks, relations: beat.relations }, null, 2)}\n`,
      'utf8',
    );
    await writeFile(path.join(beatDir, 'resolved.json'), `${JSON.stringify(beat.resolved, null, 2)}\n`, 'utf8');
    await writeFile(path.join(beatDir, 'lint.json'), `${JSON.stringify({ violations: beat.lint, ok: true }, null, 2)}\n`, 'utf8');
  }

  const total = emptyUsage();
  addUsage(total, usage.beats);
  addUsage(total, usage.architect);
  addUsage(total, usage.detailer);
  addUsage(total, usage.critic);
  const elapsedSec = Math.round(((Date.now() - startedAt) / 1000) * 10) / 10;
  const reportPath = path.join(seriesDir, 'report.json');
  const signatures = beats.map((beat) => beat.signature);
  const report = {
    id: topic.id,
    title: series.title,
    topic,
    seed: options.seed,
    think: options.think,
    beatsCount: series.beats.length,
    signatures,
    uniqueSignatures: new Set(signatures).size,
    beats: beats.map((beat) => ({
      id: beat.brief.id,
      signature: beat.signature,
      themeId: beat.plan.themeId,
      thesisToken: beat.compiled.thesis.token,
      thesisWidth: Math.round(beat.compiled.thesis.maxLineWidth),
      thesisLines: beat.plan.thesis.lines.length,
      lint: beat.lint,
      repairs: beat.repairs,
      attempts: beat.attempts,
      usage: beat.usage,
    })),
    critic,
    criticRounds,
    usage,
    totalTokens: tokensOf(total),
    elapsedSec,
    frames: sceneFrames,
    durationSec,
  };
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  return {
    topic,
    series,
    beats,
    critic,
    criticRounds,
    usage: { ...usage, total },
    seriesDir,
    episodePath,
    reportPath,
    frames,
    durationSec,
    elapsedSec,
  };
}

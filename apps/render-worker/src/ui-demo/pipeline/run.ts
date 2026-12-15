import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  topicBriefSchema,
  type ArchitectPlan,
  type BeatBrief,
  type CriticResult,
  type SeriesBrief,
  type TopicBrief,
} from '@peertoreel/contracts';
import { BEAT_ARCHETYPES, seriesArchetypeOrder, type BeatArchetype } from '../scene-kit/beats/archetypes.js';
import type { CompiledBeat } from '../scene-kit/beats/compile.js';
import type { BeatPlan } from '../scene-kit/beats/plan.js';
import { requireArchetype } from '../scene-kit/beats/series.js';
import type { TreeNode } from '../scene-kit/tree/schema.js';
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
  readonly archetype: BeatArchetype;
  readonly architect: ArchitectPlan;
  readonly blocks: Record<string, TreeNode>;
  readonly beatPlan: BeatPlan;
  readonly compiled: CompiledBeat;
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
  const architectPrompts = {
    system: await readPrompt('architect-fill-system.md'),
    user: await readPrompt('architect-fill-user.md'),
  };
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

  const deck = seriesArchetypeOrder(BEAT_ARCHETYPES.length, Math.trunc(options.seed));
  const planned = series.beats.map((brief, index) => ({
    brief,
    archetype: requireArchetype(deck[index] ?? 'panel-anchor'),
  }));
  const fallbackPool = deck.slice(series.beats.length).map((id) => requireArchetype(id));
  for (const [index, entry] of planned.entries()) {
    console.log(`  ${String(index + 1)}. ${entry.brief.id}: ${entry.archetype.id}`);
  }

  const usage = {
    beats: beatsStage.usage,
    architect: emptyUsage(),
    detailer: emptyUsage(),
    critic: emptyUsage(),
  };

  const designBeat = async (
    brief: BeatBrief,
    archetype: BeatArchetype,
    notes: readonly string[],
  ): Promise<BeatRun> => {
    const architect = await runArchitectStage(brief, archetype, notes, ctx, architectPrompts);
    addUsage(usage.architect, architect.usage);
    for (const repair of architect.repairs) console.log(`  [${brief.id}] repair: ${repair}`);
    const detailer = await runDetailerStage(brief, architect.plan, architect.archetype, ctx, detailerPrompts, seriesDir);
    addUsage(usage.detailer, detailer.usage);
    for (const line of detailer.lint) console.log(`  [${brief.id}] lint: ${line}`);
    console.log(
      `  beat ${brief.id}: archetype=${architect.archetype.id}, theme=${architect.plan.themeId}, thesis=${detailer.compiled.thesis.token} (${String(
        Math.round(detailer.compiled.thesis.maxLineWidth),
      )}px), attempts=${String(architect.attempts)}/${String(detailer.attempts)}, tokens=${String(
        tokensOf(architect.usage) + tokensOf(detailer.usage),
      )}`,
    );
    return {
      brief,
      archetype: architect.archetype,
      architect: architect.plan,
      blocks: detailer.blocks,
      beatPlan: detailer.beatPlan,
      compiled: detailer.compiled,
      lint: detailer.lint,
      repairs: architect.repairs,
      attempts: { architect: architect.attempts, detailer: detailer.attempts },
      usage: { architect: architect.usage, detailer: detailer.usage },
    };
  };

  // Stage 2 + 3: architect + detailer per beat. If the assigned archetype cannot
  // fit the beat at all, try the next still-unused archetype from the deck.
  let beats: BeatRun[] = [];
  const usedArchetypes = new Set<string>();
  for (const [index, entry] of planned.entries()) {
    const reserved = new Set(planned.slice(index + 1).map((item) => item.archetype.id));
    const candidates = [
      entry.archetype,
      ...fallbackPool.filter((candidate) => !usedArchetypes.has(candidate.id) && !reserved.has(candidate.id)),
    ];
    let accepted: BeatRun | null = null;
    let lastError: unknown = null;
    for (const candidate of candidates) {
      try {
        accepted = await designBeat(entry.brief, candidate, []);
        usedArchetypes.add(candidate.id);
        if (candidate.id !== entry.archetype.id) {
          console.log(`  [${entry.brief.id}] fallback archetype: ${entry.archetype.id} -> ${candidate.id}`);
        }
        break;
      } catch (error: unknown) {
        lastError = error;
        console.log(`  [${entry.brief.id}] archetype ${candidate.id} failed: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`);
      }
    }
    if (accepted === null) {
      throw lastError instanceof Error ? lastError : new Error(`beat ${entry.brief.id} failed on every archetype`);
    }
    beats.push(accepted);
  }

  // Stage 4: critic, with one revision pass for flagged beats.
  const criticInput = () => beats.map((beat) => ({ brief: beat.brief, architect: beat.architect }));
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
    for (const [index, entry] of planned.entries()) {
      const notes = byBeat.get(entry.brief.id);
      if (notes === undefined) {
        const existing = beats[index];
        if (existing !== undefined) revised.push(existing);
        continue;
      }
      console.log(`  revising ${entry.brief.id}...`);
      const previous = beats[index];
      revised.push(await designBeat(entry.brief, previous?.archetype ?? entry.archetype, notes));
    }
    beats = revised;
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
      themeId: beat.architect.themeId,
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
    await writeFile(path.join(beatDir, 'architect.json'), `${JSON.stringify(beat.architect, null, 2)}\n`, 'utf8');
    await writeFile(path.join(beatDir, 'blocks.json'), `${JSON.stringify({ blocks: beat.blocks }, null, 2)}\n`, 'utf8');
    await writeFile(path.join(beatDir, 'beat-plan.json'), `${JSON.stringify(beat.beatPlan, null, 2)}\n`, 'utf8');
    await writeFile(path.join(beatDir, 'lint.json'), `${JSON.stringify({ violations: beat.lint, ok: true }, null, 2)}\n`, 'utf8');
  }

  const total = emptyUsage();
  addUsage(total, usage.beats);
  addUsage(total, usage.architect);
  addUsage(total, usage.detailer);
  addUsage(total, usage.critic);
  const elapsedSec = Math.round(((Date.now() - startedAt) / 1000) * 10) / 10;
  const reportPath = path.join(seriesDir, 'report.json');
  const report = {
    id: topic.id,
    title: series.title,
    topic,
    seed: options.seed,
    think: options.think,
    beatsCount: series.beats.length,
    archetypeDeck: deck,
    archetypesUsed: new Set(beats.map((beat) => beat.archetype.id)).size,
    archetypesTotal: BEAT_ARCHETYPES.length,
    archetypes: beats.map((beat) => ({ beatId: beat.brief.id, archetypeId: beat.archetype.id })),
    beats: beats.map((beat) => ({
      id: beat.brief.id,
      archetype: beat.archetype.id,
      themeId: beat.architect.themeId,
      thesisToken: beat.compiled.thesis.token,
      thesisWidth: Math.round(beat.compiled.thesis.maxLineWidth),
      thesisLines: beat.architect.thesis.lines.length,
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

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  FRAME_CATEGORY_TITLES,
  seriesBriefSchema,
  topicBriefSchema,
  type BeatBrief,
  type CriticResult,
  type FilmBeatRole,
  type FrameCategory,
  type FramePlan,
  type SeriesBrief,
  type TopicBrief,
} from '@peertoreel/contracts';
import type { CompiledBeat } from '../scene-kit/beats/compile.js';
import { collectPlanCompositeIcons, footerFamily } from '../scene-kit/beats/architect.js';
import { collectTreeIcons } from '../scene-kit/beats/composite.js';
import { planUiItem, uiArtifactKey, uiSkeleton } from '../scene-kit/beats/ui.js';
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
  /** Build a semantic film: hook variants, text beats, composites and UI helpers. */
  readonly film?: boolean;
}

export interface WorkBeat {
  readonly brief: BeatBrief;
  readonly requiredCategory?: FrameCategory;
  readonly role?: FilmBeatRole;
  readonly roleNote?: string;
}

/** Explicit film roles: category describes the frame, role describes its job in the film. */
export function buildFilmWorkBeats(series: SeriesBrief): WorkBeat[] {
  if (series.beats.length < 5) throw new Error('film mode needs at least 5 beat briefs');
  const [hook, second, third, fourth, fifth] = series.beats;
  if (hook === undefined || second === undefined || third === undefined || fourth === undefined || fifth === undefined) {
    throw new Error('film mode needs at least 5 beat briefs');
  }
  const clone = (source: BeatBrief, id: string): BeatBrief => ({ ...source, id });
  return [
    {
      brief: clone(hook, 'hook-explainer'),
      requiredCategory: 'explainer',
      role: 'hook',
      roleNote:
        'Семантическая роль: ХУК-объясняльщик. Первый кадр ролика: резкий тезис + композитный приём (поток/ветвление/до-после/схема), который сразу объясняет интригу.',
    },
    {
      brief: clone(hook, 'hook-helper'),
      requiredCategory: 'visual-helper',
      role: 'hook',
      roleNote:
        'Семантическая роль: ХУК-помогатор. Собери из кирпичей plan-level ui-элемент: имитацию узнаваемого пользовательского артефакта (чек, чат, уведомление, табло, трекер, форма — что уместно), через который сразу видна проблема или обещание. Артефакт не бери готовым, сочини структуру сам.',
    },
    {
      brief: clone(hook, 'hook-template'),
      requiredCategory: 'relation-template',
      role: 'hook',
      roleNote:
        'Семантическая роль: ХУК-трафарет. Используй отношение (quantity/comparison/orbit/sequence/set), которое само по себе цепляет цифрой, сравнением или орбитой; оно должно занимать ≥50 % body или быть единственным содержимым body.',
    },
    {
      brief: clone(second, 'beat-text-1'),
      requiredCategory: 'explainer',
      role: 'text-beat',
      roleNote:
        'Битовый текстовый кадр: без тяжёлой карточки и сложной схемы; крупный текст/цитата/заметка (text role quote/note/accent/voiceover-tail), минимум декора.',
    },
    {
      brief: clone(third, 'beat-text-2'),
      requiredCategory: 'explainer',
      role: 'text-beat',
      roleNote:
        'Битовый текстовый кадр-акцент: крупная типографика, плашка или цитата; без composite-card, panel и list.',
    },
    {
      brief: clone(fourth, 'beat-composite'),
      requiredCategory: 'explainer',
      role: 'composite-beat',
      roleNote:
        'Композитный кадр: схема/поток/до-после/ветвление из примитивов и второй композитный приём в футере.',
    },
    {
      brief: clone(fifth, 'beat-helper'),
      requiredCategory: 'visual-helper',
      role: 'helper-beat',
      roleNote:
        'Визуальный помогатор: имитация UI-артефакта с плотным содержанием фактов. Собери plan-level ui-элемент из кирпичей; артефакт и его структура не должны повторять уже собранные visual-helper-кадры серии.',
    },
  ];
}

export interface BeatRun {
  readonly brief: BeatBrief;
  readonly role?: FilmBeatRole;
  readonly plan: FramePlan;
  readonly uiArtifact?: string;
  readonly uiSkeleton?: string;
  readonly blocks: Record<string, unknown>;
  readonly relations: Record<string, Record<string, unknown>>;
  readonly resolved: ResolvedFramePlan;
  readonly compiled: CompiledBeat;
  readonly signature: string;
  readonly footerFamily: string;
  readonly icons: readonly string[];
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
function constraintLines(
  seed: number,
  previous: BeatRun | undefined,
  usedSignatures: readonly string[],
  usedIcons: readonly string[],
): string[] {
  const lines = [`seed ${String(seed)}: сочини композицию под содержание бита, не бери готовый шаблон из примеров`];
  if (usedSignatures.length > 0) {
    lines.push(`не повторяй макро-сигнатуры уже собранных битов: ${usedSignatures.join(' ; ')}`);
  }
  if (usedIcons.length > 0) {
    lines.push(`не повторяй иконки/эмодзи из других битов: ${usedIcons.join(', ')}`);
  }
  if (previous !== undefined) {
    lines.push(`не повторяй тему предыдущего бита: ${previous.plan.themeId}`);
    lines.push('смени композицию body-полок, композитный приём или угол/якорь в футере относительно предыдущего бита');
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
  let series = beatsStage.brief;
  let work: WorkBeat[] = series.beats.map((brief) => ({ brief }));
  if (options.film) {
    work = buildFilmWorkBeats(series);
    series = seriesBriefSchema.parse({ ...series, beats: work.map((entry) => entry.brief) });
  }
  await writeFile(path.join(seriesDir, 'series-brief.json'), `${JSON.stringify(series, null, 2)}\n`, 'utf8');
  console.log(`topic ${topic.id}${options.film ? ' [film]' : ''}: ${String(series.beats.length)} beat(s), title: ${series.title}`);

  const usage = {
    beats: beatsStage.usage,
    architect: emptyUsage(),
    detailer: emptyUsage(),
    critic: emptyUsage(),
  };

  const designBeat = async (
    entry: WorkBeat,
    constraints: readonly string[],
    notes: readonly string[],
    forbiddenSignatures: ReadonlySet<string>,
    forbiddenIcons: ReadonlySet<string>,
    forbiddenFooterFamilies: ReadonlySet<string>,
    forbiddenUiSkeletons: ReadonlySet<string>,
    forbiddenUiArtifacts: ReadonlySet<string>,
  ): Promise<BeatRun> => {
    const { brief, requiredCategory, role } = entry;
    const categoryLine =
      requiredCategory === undefined
        ? []
        : [`категория кадра строго: ${requiredCategory} (${FRAME_CATEGORY_TITLES[requiredCategory]})`];
    const baseExtra = [...constraints, ...categoryLine, ...notes.map((note) => `Critic: ${note}`)];
    const architectUsage = emptyUsage();
    const detailerUsage = emptyUsage();
    let architectAttempts = 0;
    let detailerAttempts = 0;
    let planFeedback: string[] = [];

    for (let planAttempt = 1; planAttempt <= 2; planAttempt += 1) {
      const extra = [...baseExtra, ...planFeedback];
      const architect = await runArchitectStage(
        brief,
        extra,
        ctx,
        architectPrompts,
        forbiddenSignatures,
        forbiddenIcons,
        forbiddenFooterFamilies,
        requiredCategory,
        forbiddenUiSkeletons,
        forbiddenUiArtifacts,
      );
      addUsage(usage.architect, architect.usage);
      addUsage(architectUsage, architect.usage);
      architectAttempts += architect.attempts;
      for (const repair of architect.repairs) console.log(`  [${brief.id}] repair: ${repair}`);
      try {
        const detailer = await runDetailerStage(
          brief,
          architect.plan,
          ctx,
          detailerPrompts,
          seriesDir,
          forbiddenIcons,
        );
        addUsage(usage.detailer, detailer.usage);
        addUsage(detailerUsage, detailer.usage);
        detailerAttempts += detailer.attempts;
        for (const line of detailer.lint) console.log(`  [${brief.id}] lint: ${line}`);
        const icons = new Set<string>([
          ...collectTreeIcons(detailer.compiled.tree),
          ...collectPlanCompositeIcons(architect.plan),
        ]);
        console.log(
          `  beat ${brief.id}: theme=${architect.plan.themeId}, thesis=${detailer.compiled.thesis.token} (${String(
            Math.round(detailer.compiled.thesis.maxLineWidth),
          )}px), signature=${detailer.compiled.signature}, attempts=${String(architectAttempts)}/${String(
            detailerAttempts,
          )}, tokens=${String(tokensOf(architectUsage) + tokensOf(detailerUsage))}`,
        );
        const uiItem = planUiItem(architect.plan);
        return {
          brief,
          ...(role === undefined ? {} : { role }),
          plan: architect.plan,
          ...(uiItem === undefined
            ? {}
            : { uiArtifact: uiItem.artifact, uiSkeleton: uiSkeleton(uiItem) }),
          blocks: detailer.blocks,
          relations: detailer.relations,
          resolved: detailer.resolved,
          compiled: detailer.compiled,
          signature: detailer.compiled.signature,
          footerFamily: footerFamily(architect.plan),
          icons: [...icons],
          lint: detailer.lint,
          repairs: architect.repairs,
          attempts: { architect: architectAttempts, detailer: detailerAttempts },
          usage: { architect: architectUsage, detailer: detailerUsage },
        };
      } catch (error: unknown) {
        if (planAttempt === 2) throw error;
        const message = error instanceof Error ? error.message : String(error);
        console.log(`  [${brief.id}] detailer failed on this plan, asking architect to recompose`);
        planFeedback = [
          `Прошлый план не уложился в кадр (detailer): ${message.slice(0, 700)}`,
          'Собери более просторный план: меньше элементов и строк в body-полках, больше share ключевым полкам, не ставь тяжёлые блоки в узкие row-колонки, проверь длину строк в маленьких полках; футер оставь лёгким (якорь/подпись/декор).',
        ];
      }
    }
    throw new Error(`beat ${brief.id} could not be composed`);
  };

  // Stage 2 + 3: architect + detailer per beat; every beat must have a new macro-signature.
  const beats: BeatRun[] = [];
  const seenSignatures = new Set<string>();
  const seenIcons = new Set<string>();
  const seenFooterFamilies = new Set<string>();
  const seenUiSkeletons = new Set<string>();
  const seenUiArtifacts = new Set<string>();
  for (const entry of work) {
    const previous = beats[beats.length - 1];
    const constraints = constraintLines(Math.trunc(options.seed), previous, [...seenSignatures], [...seenIcons]);
    if (entry.roleNote !== undefined) constraints.push(entry.roleNote);
    if (seenFooterFamilies.size > 0) {
      constraints.push(
        `не повторяй семейства футера: ${[...seenFooterFamilies].join(' ; ')}. Выбери другое семейство (text:quote/note/accent/voiceover-tail, tags, scatter, icons, composite-card, selection, list, anchor).`,
      );
    }
    if (seenUiArtifacts.size > 0) {
      constraints.push(
        `не повторяй UI-артефакты и их скелеты из серии: артефакты — ${[...seenUiArtifacts].join(', ')}; собери другой артефакт или другую интерфейсную структуру из кирпичей.`,
      );
    }
    if (!beats.some((beat) => beat.signature.includes('relation:'))) {
      constraints.push(
        'в серии ещё не использовано ни одного relation: если смысл бита — сравнение, шаги, иерархия, одно число, диалог или набор равных — вызови подходящее relation вместо composite',
      );
    }
    const accepted = await designBeat(
      entry,
      constraints,
      [],
      seenSignatures,
      seenIcons,
      seenFooterFamilies,
      seenUiSkeletons,
      seenUiArtifacts,
    );
    seenSignatures.add(accepted.signature);
    if (accepted.footerFamily.length > 0) seenFooterFamilies.add(accepted.footerFamily);
    for (const icon of accepted.icons) seenIcons.add(icon);
    if (accepted.uiSkeleton !== undefined) seenUiSkeletons.add(accepted.uiSkeleton);
    if (accepted.uiArtifact !== undefined) seenUiArtifacts.add(uiArtifactKey(accepted.uiArtifact));
    beats.push(accepted);
  }

  // Stage 4: critic, with one revision pass for flagged beats.
  const criticInput = () =>
    beats.map((beat) => ({
      brief: beat.brief,
      plan: beat.plan,
      ...(beat.role === undefined ? {} : { role: beat.role }),
    }));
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
    for (const [index, entry] of work.entries()) {
      const brief = entry.brief;
      const notes = byBeat.get(brief.id);
      if (notes === undefined) {
        const existing = beats[index];
        if (existing !== undefined) revised.push(existing);
        continue;
      }
      console.log(`  revising ${brief.id}...`);
      const previous = revised[revised.length - 1];
      const otherBeats = beats.filter((_, position) => position !== index);
      const forbidden = new Set(otherBeats.map((beat) => beat.signature));
      const forbiddenIcons = new Set(otherBeats.flatMap((beat) => beat.icons));
      const forbiddenFooters = new Set(otherBeats.map((beat) => beat.footerFamily));
      const forbiddenUiSkeletons = new Set(
        otherBeats.flatMap((beat) => (beat.uiSkeleton === undefined ? [] : [beat.uiSkeleton])),
      );
      const forbiddenUiArtifacts = new Set(
        otherBeats.flatMap((beat) => (beat.uiArtifact === undefined ? [] : [uiArtifactKey(beat.uiArtifact)])),
      );
      revised.push(
        await designBeat(
          entry,
          [
            ...constraintLines(Math.trunc(options.seed), previous, [...forbidden], [...forbiddenIcons]),
            `не повторяй семейства футера: ${[...forbiddenFooters].join(' ; ')}`,
            ...(forbiddenUiArtifacts.size === 0
              ? []
              : [
                  `не повторяй UI-артефакты и их скелеты из серии: ${[...forbiddenUiArtifacts].join(', ')}`,
                ]),
          ],
          notes,
          forbidden,
          forbiddenIcons,
          forbiddenFooters,
          forbiddenUiSkeletons,
          forbiddenUiArtifacts,
        ),
      );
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
  const uiList = beats.flatMap((beat) =>
    beat.uiArtifact === undefined || beat.uiSkeleton === undefined
      ? []
      : [{ id: beat.brief.id, artifact: beat.uiArtifact, skeleton: beat.uiSkeleton }],
  );
  const report = {
    id: topic.id,
    title: series.title,
    topic,
    seed: options.seed,
    think: options.think,
    beatsCount: series.beats.length,
    signatures,
    uniqueSignatures: new Set(signatures).size,
    roles: beats.map((beat) => beat.role ?? null),
    footerFamilies: beats.map((beat) => beat.footerFamily),
    uiHelpers: uiList,
    uniqueUiSkeletons: new Set(uiList.map((entry) => entry.skeleton)).size,
    uniqueUiArtifacts: new Set(uiList.map((entry) => uiArtifactKey(entry.artifact))).size,
    beats: beats.map((beat) => ({
      id: beat.brief.id,
      role: beat.role ?? null,
      category: beat.plan.category,
      uiArtifact: beat.uiArtifact ?? null,
      uiSkeleton: beat.uiSkeleton ?? null,
      signature: beat.signature,
      footerFamily: beat.footerFamily,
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

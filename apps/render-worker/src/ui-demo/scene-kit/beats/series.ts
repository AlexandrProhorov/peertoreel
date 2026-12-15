import {
  architectFillSchema,
  architectPlanSchema,
  beatBriefSchema,
  criticIssueSchema,
  criticSchema,
  seriesBriefSchema,
  type ArchitectFill,
  type ArchitectPlan,
  type BeatBrief,
  type CriticResult,
  type SeriesBrief,
  type TopicBrief,
} from '@peertoreel/contracts';
import { archetypeById, type BeatArchetype } from './archetypes.js';

export {
  architectFillSchema,
  beatBriefSchema,
  criticIssueSchema,
  criticSchema,
  seriesBriefSchema,
};
export type { ArchitectFill, BeatBrief, CriticResult, SeriesBrief };

export function blockShelfIndices(archetype: BeatArchetype): string[] {
  return archetype.shelves
    .map((shelf, index) => (shelf.role === 'block' ? String(index) : null))
    .filter((value): value is string => value !== null);
}

export class SeriesAssemblyError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(issues.join('; '));
    this.name = 'SeriesAssemblyError';
    this.issues = issues;
  }
}

/** Compose the full ArchitectPlan from the code-owned archetype and the model's fill. */
export function composeArchitectPlan(id: string, archetype: BeatArchetype, fill: ArchitectFill): ArchitectPlan {
  const expected = new Set(blockShelfIndices(archetype));
  const issues: string[] = [];
  for (const key of Object.keys(fill.intents)) {
    if (!expected.has(key)) issues.push(`intent "${key}" does not match a block shelf (expected: ${[...expected].join(', ')})`);
  }
  for (const key of expected) {
    if ((fill.intents[key] ?? '').trim().length === 0) issues.push(`block shelf ${key} has no intent`);
  }
  if (issues.length > 0) throw new SeriesAssemblyError(issues);

  const shelves = archetype.shelves.map((shelf, index) => {
    if (shelf.role !== 'block') return { share: shelf.share, role: shelf.role };
    const kind = shelf.kind;
    if (kind === undefined) throw new SeriesAssemblyError([`archetype ${archetype.id} shelf ${String(index)} has no kind`]);
    return {
      share: shelf.share,
      role: 'block' as const,
      kind,
      intent: fill.intents[String(index)] ?? '',
      ...(shelf.align === undefined ? {} : { align: shelf.align }),
      ...(shelf.justify === undefined ? {} : { justify: shelf.justify }),
      ...(shelf.padding === undefined ? {} : { padding: shelf.padding }),
      ...(shelf.paddingX === undefined ? {} : { paddingX: shelf.paddingX }),
      ...(shelf.paddingY === undefined ? {} : { paddingY: shelf.paddingY }),
    };
  });

  const parsed = architectPlanSchema.safeParse({ id, themeId: fill.themeId, thesis: fill.thesis, shelves });
  if (!parsed.success) {
    throw new SeriesAssemblyError(parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`));
  }
  return parsed.data;
}

export function archetypeSkeleton(archetype: BeatArchetype): unknown {
  return {
    id: archetype.id,
    title: archetype.title,
    blockShelves: archetype.shelves
      .map((shelf, index) => ({ shelf, index }))
      .filter(({ shelf }) => shelf.role === 'block')
      .map(({ shelf, index }) => ({ index, kind: shelf.kind, hint: shelf.hint })),
  };
}

const BEAT_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Semantic checks for the topic -> beats stage result beyond the Zod shape. */
export function validateSeriesBrief(topic: TopicBrief, brief: SeriesBrief): string[] {
  const issues: string[] = [];
  if (brief.id !== topic.id) issues.push(`series id must be "${topic.id}", got "${brief.id}"`);
  if (brief.beats.length !== topic.beatsCount) {
    issues.push(`expected exactly ${String(topic.beatsCount)} beats, got ${String(brief.beats.length)}`);
  }
  const ids = new Set<string>();
  const facts = new Map<string, string>();
  for (const beat of brief.beats) {
    if (!BEAT_SLUG.test(beat.id)) issues.push(`beat id "${beat.id}" is not a lowercase latin slug`);
    if (ids.has(beat.id)) issues.push(`duplicate beat id "${beat.id}"`);
    ids.add(beat.id);
    if (beat.facts.length < 1 || beat.facts.length > 6) {
      issues.push(`beat "${beat.id}" needs 1-6 facts, got ${String(beat.facts.length)}`);
    }
    for (const fact of beat.facts) {
      const key = fact.trim().toLowerCase();
      const previous = facts.get(key);
      if (previous !== undefined) issues.push(`fact repeated in "${previous}" and "${beat.id}": ${fact}`);
      else facts.set(key, beat.id);
    }
  }
  return issues;
}

export function requireArchetype(id: string): BeatArchetype {
  const archetype = archetypeById(id);
  if (archetype === undefined) throw new Error(`Unknown archetype "${id}"`);
  return archetype;
}

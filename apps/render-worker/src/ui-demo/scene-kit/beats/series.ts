import {
  beatBriefSchema,
  criticIssueSchema,
  criticSchema,
  seriesBriefSchema,
  type BeatBrief,
  type CriticResult,
  type SeriesBrief,
  type TopicBrief,
} from '@peertoreel/contracts';

export {
  beatBriefSchema,
  criticIssueSchema,
  criticSchema,
  seriesBriefSchema,
};
export type { BeatBrief, CriticResult, SeriesBrief };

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

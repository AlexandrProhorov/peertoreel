import { describe, expect, it } from 'vitest';
import { framePlanSchema, seriesBriefSchema, type CriticResult, type FramePlan } from '@peertoreel/contracts';
import { filterHookRepeats, type CriticBeatInput } from './critic.js';
import { buildFilmWorkBeats } from './run.js';
import { uiRepeatProblem } from './architect.js';
import { planUiItem, uiArtifactKey, uiSkeleton } from '../scene-kit/beats/ui.js';

const thesis = { lines: [{ segments: [{ text: 'тест' }] }] };

function seriesBrief() {
  return seriesBriefSchema.parse({
    id: 'series',
    title: 'Серия',
    beats: Array.from({ length: 5 }, (_, index) => ({
      id: `beat-${String(index + 1)}`,
      thesis: `Тезис ${String(index + 1)}`,
      object: 'объект',
      facts: [`факт ${String(index + 1)}`],
    })),
  });
}

function uiPlan(id: string, artifact: string, variant: 'rows' | 'grid'): FramePlan {
  const blueprint =
    variant === 'rows'
      ? {
          type: 'card' as const,
          fill: 'surface' as const,
          padding: 24,
          gap: 12,
          children: [
            { type: 'row' as const, justify: 'between' as const, children: [
              { type: 'text' as const, value: 'итог', token: 'card' as const },
              { type: 'text' as const, value: '398 ₽', token: 'card' as const },
            ] },
            { type: 'row' as const, justify: 'between' as const, children: [
              { type: 'text' as const, value: 'доставка', token: 'body' as const },
              { type: 'text' as const, value: '299 ₽', token: 'body' as const },
            ] },
          ],
        }
      : {
          type: 'stack' as const,
          gap: 12,
          children: [
            { type: 'row' as const, justify: 'between' as const, children: [
              { type: 'text' as const, value: 'Запись', token: 'card' as const },
              { type: 'badge' as const, value: 'март' },
            ] },
            { type: 'grid' as const, columns: 2, gap: 12, children: [
              { type: 'card' as const, fill: 'surface' as const, children: [{ type: 'text' as const, value: 'пн 10:00', token: 'body' as const }] },
              { type: 'card' as const, fill: 'surface' as const, children: [{ type: 'text' as const, value: 'вт 12:30', token: 'body' as const }] },
            ] },
          ],
        };
  return framePlanSchema.parse({
    id,
    category: 'visual-helper',
    themeId: 'studio-dark',
    thesis,
    header: { items: [{ id: 'thesis', type: 'thesis' }] },
    body: {
      shelves: [
        {
          id: 'main',
          share: 1,
          items: [{ id: 'helper', type: 'ui', artifact, intent: 'показать факт', blueprint }],
        },
      ],
    },
    footer: { items: [{ id: 'pill', type: 'decor', shape: 'pill', text: 'итог' }] },
  });
}

describe('film roles', () => {
  it('assigns explicit film roles independently from categories', () => {
    const work = buildFilmWorkBeats(seriesBrief());
    expect(work.map((entry) => entry.role)).toEqual([
      'hook',
      'hook',
      'hook',
      'text-beat',
      'text-beat',
      'composite-beat',
      'helper-beat',
    ]);
    expect(work.map((entry) => entry.requiredCategory)).toEqual([
      'explainer',
      'visual-helper',
      'relation-template',
      'explainer',
      'explainer',
      'explainer',
      'visual-helper',
    ]);
    expect(work.every((entry) => entry.role !== undefined && entry.roleNote !== undefined)).toBe(true);
  });
});

describe('critic hook repeats', () => {
  const brief = seriesBrief().beats[0]!;
  const beats: CriticBeatInput[] = [
    { brief: { ...brief, id: 'hook-1' }, plan: uiPlan('hook-1', 'чек', 'rows'), role: 'hook' },
    { brief: { ...brief, id: 'hook-2' }, plan: uiPlan('hook-2', 'чек', 'rows'), role: 'hook' },
    { brief: { ...brief, id: 'text-1' }, plan: uiPlan('text-1', 'чек', 'rows'), role: 'text-beat' },
  ];

  it('ignores repeat between two hook variants', () => {
    const result: CriticResult = {
      verdict: 'revise',
      issues: [
        { beatId: 'hook-1', kind: 'repeat', otherBeatId: 'hook-2', message: 'оба про одно' },
        { beatId: 'hook-2', kind: 'ui', message: 'не читается как интерфейс' },
      ],
    };
    expect(filterHookRepeats(result, beats)).toEqual({
      verdict: 'revise',
      issues: [{ beatId: 'hook-2', kind: 'ui', message: 'не читается как интерфейс' }],
    });
  });

  it('keeps a hook repeat against a non-hook and turns empty revise into accept', () => {
    const hookVsBeat: CriticResult = {
      verdict: 'revise',
      issues: [{ beatId: 'hook-1', kind: 'repeat', otherBeatId: 'text-1', message: 'повтор мысли' }],
    };
    expect(filterHookRepeats(hookVsBeat, beats)).toEqual(hookVsBeat);
    const hookVsHook: CriticResult = {
      verdict: 'revise',
      issues: [{ beatId: 'hook-1', kind: 'repeat', otherBeatId: 'hook-2', message: 'варианты хука' }],
    };
    expect(filterHookRepeats(hookVsHook, beats)).toEqual({ verdict: 'accept', issues: [] });
  });
});

describe('UI series anti-repeat', () => {
  const first = uiPlan('first', 'чек доставки', 'rows');
  const second = uiPlan('second', 'чек доставки', 'rows');

  it('blocks a repeated ui skeleton and a repeated artifact within a series', () => {
    const item = planUiItem(first)!;
    const skeleton = uiSkeleton(item);
    expect(uiRepeatProblem(second, new Set([skeleton]), new Set())).toContain('[ui-repeat] скелет');
    expect(
      uiRepeatProblem(second, new Set(), new Set([uiArtifactKey(item.artifact)])),
    ).toContain('[ui-repeat] артефакт');
  });

  it('allows a different artifact with a different skeleton', () => {
    const other = uiPlan('other', 'календарь записи', 'grid');
    const firstItem = planUiItem(first)!;
    const otherItem = planUiItem(other)!;
    expect(
      uiRepeatProblem(
        other,
        new Set([uiSkeleton(firstItem)]),
        new Set([uiArtifactKey(firstItem.artifact)]),
      ),
    ).toBeUndefined();
    expect(uiSkeleton(otherItem)).not.toBe(uiSkeleton(firstItem));
  });
});

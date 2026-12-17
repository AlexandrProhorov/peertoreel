import { describe, expect, it } from 'vitest';
import { compileFrame, planFrame } from './compile.js';
import { FRAME_EXAMPLES, STORY_REJECTS } from './examples.js';
import { buildStoryMenu, renderStoryMenuMarkdown } from './menu.js';
import { STORY_NAMES, STORY_VARIANTS } from './schema.js';

describe('story menu', () => {
  it('lists every story and variant from the schema', () => {
    const menu = buildStoryMenu();

    expect(menu.stories.map((story) => story.story)).toEqual([...STORY_NAMES]);

    for (const story of menu.stories) {
      expect(story.variants).toEqual(STORY_VARIANTS[story.story]);
    }
  });

  it('compiles every example and reports the real key', () => {
    const menu = buildStoryMenu();

    for (const story of menu.stories) {
      const built = compileFrame(FRAME_EXAMPLES[story.story]);

      expect(story.compiled.key).toBe(built.key);
      expect(story.compiled.unitScale).toBe(built.forms[0]?.unitScale);
      expect(story.compiled.count).toBe(built.forms[0]?.count);
      expect(story.compiled.layout).toBe(built.layout.kind);
    }
  });

  it('derives slot limits from the schema, not from prose', () => {
    const menu = buildStoryMenu();
    const limits = (story: string): string => {
      const entry = menu.stories.find((item) => item.story === story);

      return JSON.stringify(entry?.slots);
    };

    expect(limits('settings')).toContain('"maxItems":8');
    expect(limits('table')).toContain('"maxItems":4');
    expect(limits('gallery')).toContain('"maxItems":6');
    expect(limits('hero')).toContain('"maxLength":28');
  });

  it('shows a reject example that the compiler actually refuses', () => {
    const menu = buildStoryMenu();

    for (const story of menu.stories) {
      const planned = planFrame(STORY_REJECTS[story.story].request);

      expect(planned.issues.length).toBeGreaterThan(0);
      expect(story.reject.issues).toEqual(planned.issues);
      expect(story.reject.reason.length).toBeGreaterThan(0);
    }
  });

  it('only lists rules that a real rejection enforces', () => {
    const menu = buildStoryMenu();
    const withRules = menu.stories.filter((story) => story.rules.length > 0);

    expect(withRules.length).toBeGreaterThan(0);

    for (const story of withRules) {
      const issues = story.reject.issues.join(' ');

      for (const rule of story.rules) expect(issues).toContain(rule);
    }
  });

  it('is deterministic', () => {
    expect(buildStoryMenu()).toEqual(buildStoryMenu());
  });

  it('renders every story into the markdown menu', () => {
    const markdown = renderStoryMenuMarkdown(buildStoryMenu());

    for (const story of STORY_NAMES) {
      expect(markdown).toContain(`## ${story}`);
    }
    expect(markdown).toContain('{story, variant, slots}');
  });
});

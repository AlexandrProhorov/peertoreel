import { line, stack, text } from '../frames/blocks.js';
import type { TreeNode } from '../tree/schema.js';
import { caption } from './frame.js';
import { RECIPES } from './recipes.js';
import { recipeDefinition } from './recipe.js';
import {
  STORY_VARIANTS,
  heroSlotsSchema,
  type StoryDefinition,
  type StoryName,
} from './schema.js';

const hero: StoryDefinition = {
  story: 'hero',
  variants: STORY_VARIANTS.hero,
  slots: heroSlotsSchema,
  axis: 'vertical',
  fullBleed: true,
  unitScale: 'large',
  placement: { width: 'full', anchor: 'auto', align: 'center' },
  fit: 'scale-first',
  countUnit: 'values',
  count: () => 1,
  build: (slots) => {
    const data = heroSlotsSchema.parse(slots);
    const children: TreeNode[] = [];
    if (data.eyebrow !== undefined) children.push(caption(data.eyebrow));
    children.push(text(data.value, 'poster', { align: 'center', maxLines: 1 }));
    if (data.note !== undefined) {
      children.push(text(data.note, 'body', { color: 'muted', align: 'center' }));
    }
    if (data.details !== undefined) {
      children.push(line({ color: 'muted', thickness: 1 }));
      children.push(stack(data.details.map((detail) => caption(detail)), { gap: 4, align: 'center' }));
    }

    return stack(children, {
      grow: 1,
      width: 'fill',
      padding: 64,
      gap: 24,
      justify: 'between',
      align: 'center',
    });
  },
};

/**
 * Every list-like form is a recipe (data + blocks); only the full-bleed poster
 * stays a hand-built story. A new form is a record in `recipes.ts`.
 */
export const STORY_DEFINITIONS: Record<StoryName, StoryDefinition> = {
  hero,
  settings: recipeDefinition(RECIPES.settings),
  table: recipeDefinition(RECIPES.table),
  gallery: recipeDefinition(RECIPES.gallery),
  profile: recipeDefinition(RECIPES.profile),
  pricing: recipeDefinition(RECIPES.pricing),
  poll: recipeDefinition(RECIPES.poll),
};

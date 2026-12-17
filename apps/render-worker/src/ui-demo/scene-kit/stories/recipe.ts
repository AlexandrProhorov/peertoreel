import { stack } from '../frames/blocks.js';
import type { z } from 'zod';
import type { TreeNode } from '../tree/schema.js';
import { BLOCKS, withReveal, type BlockName } from './form-blocks.js';
import type { StoryDefinition, StoryFit, StoryName, StoryPlacement } from './schema.js';
import type { UnitScale } from '../tree/units.js';

/**
 * A form recipe is data: an ordered list of blocks plus the axes the engine
 * owns (unit, placement, count). The compiler turns it into a form; there is no
 * per-form `build()` function, so a new form is another record.
 */

export interface RecipeSection {
  readonly block: BlockName;
}

export interface FormRecipe {
  readonly name: StoryName;
  readonly variants: readonly string[];
  readonly slots: z.ZodType<unknown>;
  readonly sections: readonly RecipeSection[];
  /** Gap between sections; recipes that read as one card use 12. */
  readonly gap?: number;
  readonly axis: 'vertical' | 'horizontal';
  readonly unitScale: UnitScale;
  readonly chooseUnit?: (slots: unknown) => UnitScale;
  /** Slot field whose length is the form's count (rows, tiers, options, …). */
  readonly countFrom: string;
  readonly countUnit: StoryDefinition['countUnit'];
  readonly placement: StoryPlacement;
  readonly fit: StoryFit;
  readonly rules?: readonly string[];
}

export function recipeDefinition(recipe: FormRecipe): StoryDefinition {
  return {
    story: recipe.name,
    variants: recipe.variants,
    slots: recipe.slots,
    ...(recipe.rules === undefined ? {} : { rules: recipe.rules }),
    axis: recipe.axis,
    unitScale: recipe.unitScale,
    ...(recipe.chooseUnit === undefined ? {} : { chooseUnit: recipe.chooseUnit }),
    countUnit: recipe.countUnit,
    placement: recipe.placement,
    fit: recipe.fit,
    count: (slots) => {
      const parsed: Record<string, unknown> = recipe.slots.parse(slots) as Record<string, unknown>;
      const value = parsed[recipe.countFrom];

      return Array.isArray(value) ? value.length : 0;
    },
    build: (slots, unit) => {
      const parsed: Record<string, unknown> = recipe.slots.parse(slots) as Record<string, unknown>;
      const nodes = recipe.sections
        .map((section, index) => {
          const node = BLOCKS[section.block].build(parsed, unit);

          return node === null ? null : withReveal(node, index);
        })
        .filter((node): node is TreeNode => node !== null);

      return stack(nodes, { gap: recipe.gap ?? 16, width: 'fill' });
    },
  };
}

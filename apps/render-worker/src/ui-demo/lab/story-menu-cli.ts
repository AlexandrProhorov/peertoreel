import { mkdir, writeFile } from 'node:fs/promises';
import { buildStoryMenu, renderStoryMenuMarkdown } from '../scene-kit/stories/menu.js';

const OUT = 'out/lab-story-menu';

async function main(): Promise<void> {
  await mkdir(OUT, { recursive: true });

  const menu = buildStoryMenu();

  await writeFile(`${OUT}/menu.json`, `${JSON.stringify(menu, null, 2)}\n`, 'utf8');
  await writeFile(`${OUT}/menu.md`, renderStoryMenuMarkdown(menu), 'utf8');

  console.log(`stories: ${String(menu.stories.length)}`);
  console.log(
    `keys: ${menu.stories.map((story) => story.compiled.key).join(', ')}`,
  );
  console.log(`rejects: ${menu.stories.map((story) => story.reject.issues.length).join(', ')}`);
  console.log(`menu: ${OUT}/menu.json, ${OUT}/menu.md`);
}

void main();

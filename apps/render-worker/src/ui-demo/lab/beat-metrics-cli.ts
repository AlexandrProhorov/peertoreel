import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { optionValue } from '../pipeline/support.js';
import type { TreeNode } from '../scene-kit/tree/schema.js';

interface EpisodeLike {
  scenes: { id: string; themeId?: string; tree: TreeNode }[];
}

function shape(node: TreeNode): string {
  if (node.type === 'text') return `text:${node.token}`;
  if (node.type === 'badge') return 'badge';
  if (node.type === 'icon') return 'icon';
  if (node.type === 'line') return 'line';
  if (node.type === 'selection') return 'selection';
  if (node.type === 'spacer') return 'gap';
  if (node.type === 'bar') return 'bar';
  if (node.type === 'plot') return 'plot';
  if (node.type === 'portal') return `portal(${node.children.map(shape).join(',')})`;
  if (node.type === 'card') return `card(${node.children.map(shape).join(',')})`;
  const extra = node.type === 'grid' ? `:${String(node.columns ?? '?')}x${String(node.rows ?? '?')}` : '';
  return `${node.type}${extra}(${node.children.map(shape).join(',')})`;
}

function icons(node: TreeNode, out: Record<string, number>): void {
  if (node.type === 'icon') {
    const key = node.name ?? node.emoji ?? '?';
    out[key] = (out[key] ?? 0) + 1;
    return;
  }
  if ('children' in node) for (const child of node.children) icons(child, out);
}

async function main(): Promise<void> {
  const input = optionValue('--input');
  if (input === undefined) throw new Error('--input <episode.json> is required');
  const out = optionValue('--out');
  const episodePath = path.resolve(process.cwd(), input);
  const episode = JSON.parse(await readFile(episodePath, 'utf8')) as EpisodeLike;
  const reportPath = optionValue('--report') ?? episodePath.replace(/-episode\.json$/u, '-report.json');
  interface ReportBeat {
    id?: string;
    role?: string | null;
    category?: string;
    uiArtifact?: string | null;
    uiSkeleton?: string | null;
  }
  interface ReportUi {
    id?: string;
    artifact?: string;
    skeleton?: string;
  }
  let report: {
    signatures?: string[];
    uniqueSignatures?: number;
    roles?: (string | null)[];
    uiHelpers?: ReportUi[];
    uniqueUiSkeletons?: number;
    uniqueUiArtifacts?: number;
    beats?: ReportBeat[];
    critic?: { verdict?: string };
  } = {};
  try {
    report = JSON.parse(await readFile(reportPath, 'utf8')) as typeof report;
  } catch {
    // report is optional
  }
  const iconCounts: Record<string, number> = {};
  const families = new Map<string, string[]>();
  const footerShapes = new Map<string, number>();
  const scenes = episode.scenes.map((scene) => {
    const treeShape = shape(scene.tree);
    const list = families.get(treeShape) ?? [];
    list.push(scene.id);
    families.set(treeShape, list);
    const root = scene.tree;
    const footer = root.type === 'stack' ? root.children[3] : undefined;
    const footerShape = footer === undefined ? 'none' : shape(footer);
    footerShapes.set(footerShape, (footerShapes.get(footerShape) ?? 0) + 1);
    icons(scene.tree, iconCounts);
    const beat = (report.beats ?? []).find(
      (entry) => entry.id !== undefined && (scene.id === entry.id || scene.id.endsWith(`-${entry.id}`)),
    );
    return {
      id: scene.id,
      themeId: scene.themeId ?? null,
      role: beat?.role ?? null,
      category: beat?.category ?? null,
      uiArtifact: beat?.uiArtifact ?? null,
      uiSkeleton: beat?.uiSkeleton ?? null,
      treeShape,
      footerShape,
    };
  });
  const signatures = report.signatures ?? [];
  const relations = [
    ...new Set((signatures.join(' ').match(/relation:([a-z]+)\/[a-z]+/gu) ?? []).map((match) => match.split(':')[1] ?? match)),
  ];
  const composites = (signatures.join(' ').match(/composite:/gu) ?? []).length;
  const uiHelpers = report.uiHelpers ?? [];
  const uiArtifactCounts = new Map<string, string[]>();
  const uiSkeletonCounts = new Map<string, string[]>();
  for (const ui of uiHelpers) {
    if (ui.artifact !== undefined) {
      const list = uiArtifactCounts.get(ui.artifact.toLowerCase()) ?? [];
      list.push(ui.id ?? '?');
      uiArtifactCounts.set(ui.artifact.toLowerCase(), list);
    }
    if (ui.skeleton !== undefined) {
      const list = uiSkeletonCounts.get(ui.skeleton) ?? [];
      list.push(ui.id ?? '?');
      uiSkeletonCounts.set(ui.skeleton, list);
    }
  }
  const categories = scenes.reduce<Record<string, number>>((counts, scene) => {
    const category = scene.category ?? 'unknown';
    counts[category] = (counts[category] ?? 0) + 1;
    return counts;
  }, {});
  const metrics = {
    episode: input,
    scenes: scenes.length,
    scenesMeta: scenes,
    categories,
    roles: report.roles ?? scenes.map((scene) => scene.role),
    uiHelpers,
    uniqueUiSkeletons: report.uniqueUiSkeletons ?? new Set(uiHelpers.map((ui) => ui.skeleton)).size,
    uniqueUiArtifacts: report.uniqueUiArtifacts ?? uiArtifactCounts.size,
    uiRepeats: {
      artifacts: [...uiArtifactCounts.entries()].filter(([, ids]) => ids.length > 1).map(([key, ids]) => ({ key, ids })),
      skeletons: [...uiSkeletonCounts.entries()].filter(([, ids]) => ids.length > 1).map(([key, ids]) => ({ key, ids })),
    },
    shapeFamilies: families.size,
    families: [...families.entries()].map(([shapeKey, ids]) => ({ shape: shapeKey, scenes: ids })),
    icons: iconCounts,
    repeatedIcons: Object.entries(iconCounts).filter(([, count]) => count > 1),
    footerShapes: Object.fromEntries(footerShapes),
    macroSignatures: report.uniqueSignatures ?? new Set(signatures).size,
    relationsUsed: relations,
    compositesUsed: composites,
    critic: report.critic?.verdict ?? null,
  };
  const text = `${JSON.stringify(metrics, null, 2)}\n`;
  if (out !== undefined) {
    await writeFile(path.resolve(process.cwd(), out), text, 'utf8');
    console.log(`metrics -> ${out}`);
  } else {
    console.log(text);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});

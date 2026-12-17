import { FRAME_CATEGORY_TITLES, framePlanSchema, type BeatBrief, type FrameCategory, type FramePlan } from '@peertoreel/contracts';
import {
  checkFramePlan,
  collectPlanCompositeIcons,
  footerFamily,
  normalizeFramePlan,
  planCompositeIconList,
} from '../scene-kit/beats/architect.js';
import { duplicateIcons, invalidIcons } from '../scene-kit/beats/composite.js';
import { frameSignature } from '../scene-kit/beats/compile.js';
import { planUiItem, uiArtifactKey, uiSkeleton } from '../scene-kit/beats/ui.js';
import { RELATIONS } from '../scene-kit/relations/registry.js';
import { addUsage, emptyUsage, type StageContext, type Usage } from './context.js';
import { chat, parseJson } from './support.js';

export interface ArchitectPrompts {
  readonly system: string;
  readonly user: string;
}

export interface ArchitectStageResult {
  readonly plan: FramePlan;
  readonly repairs: string[];
  readonly usage: Usage;
  readonly attempts: number;
}

export function relationsMenu(): string {
  return Object.entries(RELATIONS)
    .map(([id, module]) => `- ${id}: ${Object.keys(module.variants).join(', ')}`)
    .join('\n');
}

/** Addressable series-level anti-repeat check for visual-helper artifacts and their skeletons. */
export function uiRepeatProblem(
  plan: FramePlan,
  forbiddenSkeletons: ReadonlySet<string>,
  forbiddenArtifacts: ReadonlySet<string>,
): string | undefined {
  const uiItem = planUiItem(plan);
  if (uiItem === undefined) return undefined;
  const skeleton = uiSkeleton(uiItem);
  if (forbiddenSkeletons.has(skeleton)) {
    return [
      `- [ui-repeat] скелет ui-элемента «${skeleton}» уже был в серии.`,
      '  Собери другой артефакт или другую интерфейсную структуру из кирпичей: не копируй ту же композицию.',
    ].join('\n');
  }
  if (forbiddenArtifacts.has(uiArtifactKey(uiItem.artifact))) {
    return [
      `- [ui-repeat] артефакт «${uiItem.artifact}» уже был в серии.`,
      '  Выбери другой знакомый артефакт под содержание бита.',
    ].join('\n');
  }
  return undefined;
}

/** Stage 2: compose a free FramePlan from primitives, shelves and relation calls. */
export async function runArchitectStage(
  brief: BeatBrief,
  constraints: readonly string[],
  ctx: StageContext,
  prompts: ArchitectPrompts,
  forbiddenSignatures: ReadonlySet<string> = new Set(),
  forbiddenIcons: ReadonlySet<string> = new Set(),
  forbiddenFooterFamilies: ReadonlySet<string> = new Set(),
  requiredCategory?: FrameCategory,
  forbiddenUiSkeletons: ReadonlySet<string> = new Set(),
  forbiddenUiArtifacts: ReadonlySet<string> = new Set(),
): Promise<ArchitectStageResult> {
  const briefJson = JSON.stringify(brief, null, 2);
  const constraintBlock =
    constraints.length === 0
      ? 'Ограничений на разнообразие нет.'
      : constraints.map((line) => `- ${line}`).join('\n');
  const base = prompts.system.includes('{{relationsMenu}}')
    ? prompts.system.replace('{{relationsMenu}}', relationsMenu())
    : prompts.system;
  const userBase = prompts.user
    .replace('{{brief}}', briefJson)
    .replace('{{constraints}}', constraintBlock)
    .replace('{{id}}', brief.id);
  const usage = emptyUsage();
  let problems = '';

  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const user =
      problems.length === 0
        ? userBase
        : `${userBase}\n\nПрошлый ответ не прошёл проверку:\n${problems}\n\nВерни только исправленный JSON.`;
    const result = await chat(ctx.credentials, base, user, ctx.think, 4000);
    addUsage(usage, result.usage);
    const raw = parseJson(result.content);
    if (raw === null) {
      problems = '- [json] ответ не является JSON-объектом';
      continue;
    }
    if (raw.error === 'plan-gap') throw new Error(`plan-gap (architect ${brief.id}): ${String(raw.missing ?? 'unknown')}`);
    const parsed = framePlanSchema.safeParse(raw);
    if (!parsed.success) {
      const valueAt = (root: unknown, path: readonly PropertyKey[]): unknown => {
        let current = root;
        for (const key of path) {
          if (typeof current !== 'object' || current === null) return undefined;
          current = (current as Record<PropertyKey, unknown>)[key];
        }
        return current;
      };
      problems = parsed.error.issues
        .slice(0, 8)
        .map((issue) => {
          const received = valueAt(raw, issue.path);
          const shown = received === undefined ? '' : ` (получено: ${JSON.stringify(received).slice(0, 80)})`;
          return `- [schema] ${issue.path.join('.')}: ${issue.message}${shown}`;
        })
        .join('\n');
      continue;
    }
    if (parsed.data.id !== brief.id) {
      problems = `- [id] id must be "${brief.id}", got "${parsed.data.id}"`;
      continue;
    }
    if (requiredCategory !== undefined && parsed.data.category !== requiredCategory) {
      problems = `- [category] для этого кадра нужна категория "${requiredCategory}" (${FRAME_CATEGORY_TITLES[requiredCategory]}), got "${parsed.data.category}"`;
      continue;
    }
    const repaired = normalizeFramePlan(parsed.data);
    const issues = checkFramePlan(repaired.plan);
    const errors = issues.filter((issue) => issue.level === 'error');
    if (errors.length > 0) {
      problems = errors.map((issue) => `- [${issue.rule}] ${issue.message}`).join('\n');
      continue;
    }
    const repeatedIcons = [...collectPlanCompositeIcons(repaired.plan)].filter((icon) => forbiddenIcons.has(icon));
    if (repeatedIcons.length > 0) {
      problems = `- [icon-repeat] иконки/эмодзи уже использованы в серии: ${repeatedIcons.join(', ')}. Возьми другие или замени на текст/декор.`;
      continue;
    }
    const planIconList = planCompositeIconList(repaired.plan);
    const withinIcons = duplicateIcons(planIconList);
    if (withinIcons.length > 0) {
      problems = `- [icon-repeat] иконки/эмодзи повторяются внутри одного кадра: ${withinIcons.join(', ')}. Каждая иконка — не более одного раза.`;
      continue;
    }
    const badIcons = invalidIcons(planIconList);
    if (badIcons.length > 0) {
      problems = `- [icon-unknown] непроверенные иконки/эмодзи: ${badIcons.join(', ')}. Используй 3D-имена или проверенный список 💡 🔍 🤖 🧩 ✅ 📄 🔑 🌿 🛡️ ⚙️ 🔔 🔒 🧾 📝 💬.`;
      continue;
    }
    const family = footerFamily(repaired.plan);
    if (forbiddenFooterFamilies.has(family)) {
      problems = `- [footer-family] семейство футера «${family}» уже было в серии. Выбери другое: text:quote, text:note, text:accent, text:voiceover-tail, tags, scatter, icons, composite-card, selection, list, decor или anchor.`;
      continue;
    }
    const uiProblem = uiRepeatProblem(repaired.plan, forbiddenUiSkeletons, forbiddenUiArtifacts);
    if (uiProblem !== undefined) {
      problems = uiProblem;
      continue;
    }
    const signature = frameSignature(repaired.plan);
    if (forbiddenSignatures.has(signature)) {
      problems = [
        `- [signature] макро-сигнатура «${signature}» уже есть в серии.`,
        '  Измени поток полки (stack/row), состав/порядок элементов, долю share или align/угол; не копируй структуру.',
        '  Для visual-helper поменяй не только подпись, но и артефакт/структуру ui-элемента.',
      ].join('\n');
      continue;
    }
    return { plan: repaired.plan, repairs: repaired.repairs, usage, attempts: attempt };
  }
  throw new Error(`architect stage failed for ${brief.id}:\n${problems}`);
}

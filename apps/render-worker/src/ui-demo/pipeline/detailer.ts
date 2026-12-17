import path from 'node:path';
import { z } from 'zod';
import type { BeatBrief, FramePlan } from '@peertoreel/contracts';
import { RELATIONS } from '../scene-kit/relations/registry.js';
import {
  assembleFramePlan,
  contentItemIds,
  detailerFillSchema,
} from '../scene-kit/beats/architect.js';
import { compileBeat, type CompiledBeat } from '../scene-kit/beats/compile.js';
import { duplicateIcons, invalidIcons, treeIconList } from '../scene-kit/beats/composite.js';
import type { ResolvedFramePlan } from '../scene-kit/beats/plan.js';
import { addUsage, emptyUsage, type StageContext, type Usage } from './context.js';
import { beatScene, chat, makeEpisode, measureEpisode, parseJson } from './support.js';

export interface DetailerPrompts {
  readonly system: string;
  readonly user: string;
}

export interface DetailerStageResult {
  readonly blocks: Record<string, unknown>;
  readonly relations: Record<string, Record<string, unknown>>;
  readonly resolved: ResolvedFramePlan;
  readonly compiled: CompiledBeat;
  readonly lint: string[];
  readonly usage: Usage;
  readonly attempts: number;
}

type RelationPlanItem = Extract<FramePlan['body']['shelves'][number]['items'][number], { type: 'relation' }>;

function slotsSchemaHint(relation: RelationPlanItem): string {
  try {
    return JSON.stringify(z.toJSONSchema(RELATIONS[relation.relation].slots));
  } catch {
    return '';
  }
}

function itemRequest(plan: FramePlan): string {
  const items = [
    ...plan.header.items,
    ...plan.body.shelves.flatMap((shelf) => shelf.items),
    ...plan.footer.items,
  ];
  return items
    .flatMap((item) => {
      if (item.type === 'block') {
        return [
          `- blocks["${item.id}"]: ${item.kind}${item.count === undefined ? '' : ` ×${String(item.count)}`} — ${item.intent}`,
        ];
      }
      if (item.type === 'relation') {
        const schema = slotsSchemaHint(item);
        const contractHint =
          item.relation === 'quantity'
            ? '  контракт: value обязан содержать цифру (число или диапазон), иначе это не quantity; label и title — текст.'
            : '';
        return [
          `- relations["${item.id}"]: ${item.relation}/${item.variant} — ${item.intent}`,
          ...(schema.length === 0 ? [] : [`  слоты (JSON Schema): ${schema}`]),
          ...(contractHint.length === 0 ? [] : [contractHint]),
        ];
      }
      return [];
    })
    .join('\n');
}

/** Stage 3: fill block items with subtrees and relation items with slots; DOM lint is the gate. */
export async function runDetailerStage(
  brief: BeatBrief,
  architect: FramePlan,
  ctx: StageContext,
  prompts: DetailerPrompts,
  lintOutDir: string,
  forbiddenIcons: ReadonlySet<string> = new Set(),
): Promise<DetailerStageResult> {
  const ids = contentItemIds(architect);
  const iconNote =
    (forbiddenIcons.size === 0
      ? ''
      : `\n\nНе повторяй иконки/эмодзи из других битов серии: ${[...forbiddenIcons].join(', ')}. Выбери другие.`) +
    '\n\nПроверенные иконки: 3D-имена (airplane, envelope, coin, full-moon, red-heart, locked, bell, gear, ledger, candy, crystal-ball, framed-picture, owl, panda) или эмодзи 💡 🔍 🤖 🧩 ✅ 📄 🔑 🌿 🛡️ ⚙️ 🔔 🔒 🧾 📝 💬. Другие эмодзи запрещены.' +
    '\n\nЭлементы type:"composite" и type:"ui" уже собраны Архитектором из примитивов — не добавляй их id в blocks/relations. Не повторяй одну и ту же иконку/эмодзи дважды в кадре или в серии.';
  const base = prompts.user
    .replace('{{brief}}', JSON.stringify(brief, null, 2))
    .replace('{{plan}}', JSON.stringify(architect, null, 2))
    .replace('{{items}}', itemRequest(architect))
    .replace('{{blockIds}}', ids.blocks.join(', ') || 'нет')
    .replace('{{relationIds}}', ids.relations.join(', ') || 'нет') + iconNote;
  const usage = emptyUsage();
  let problems = '';

  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const user =
      problems.length === 0
        ? base
        : `${base}\n\nПрошлый ответ не прошёл проверку (включая замер DOM):\n${problems}\n\nВерни только исправленный JSON.`;
    const result = await chat(ctx.credentials, prompts.system, user, ctx.think, 6000);
    addUsage(usage, result.usage);
    const raw = parseJson(result.content);
    if (raw === null) {
      problems = '- [json] ответ не является JSON-объектом';
      continue;
    }
    if (raw.error === 'plan-gap') throw new Error(`plan-gap (detailer ${brief.id}): ${String(raw.missing ?? 'unknown')}`);
    const parsed = detailerFillSchema.safeParse(raw);
    if (!parsed.success) {
      problems = parsed.error.issues
        .slice(0, 8)
        .map((issue) => `- [schema] ${issue.path.join('.')}: ${issue.message}`)
        .join('\n');
      continue;
    }
    try {
      const resolved = assembleFramePlan(architect, parsed.data);
      const compiled = compileBeat(resolved);
      const iconList = treeIconList(compiled.tree);
      const repeatedIcons = [...new Set(iconList)].filter((icon) => forbiddenIcons.has(icon));
      if (repeatedIcons.length > 0) {
        problems = `- [icon-repeat] иконки/эмодзи уже использованы в серии: ${repeatedIcons.join(', ')}. Выбери другие или замени на текст/декор.`;
        continue;
      }
      const withinIcons = duplicateIcons(iconList);
      if (withinIcons.length > 0) {
        problems = `- [icon-repeat] иконки/эмодзи повторяются внутри одного кадра: ${withinIcons.join(', ')}. Каждая иконка — не более одного раза.`;
        continue;
      }
      const badIcons = invalidIcons(iconList);
      if (badIcons.length > 0) {
        problems = `- [icon-unknown] непроверенные иконки/эмодзи: ${badIcons.join(', ')}. Используй 3D-имена или проверенный список 💡 🔍 🤖 🧩 ✅ 📄 🔑 🌿 🛡️ ⚙️ 🔔 🔒 🧾 📝 💬.`;
        continue;
      }
      const episode = makeEpisode([
        beatScene({ id: brief.id, themeId: architect.themeId, tree: compiled.tree, narration: brief.thesis }),
      ]);
      const outcome = await measureEpisode(episode, path.join(lintOutDir, `${brief.id}-lint`));
      if (!outcome.ok) {
        const errors = outcome.violations.filter((violation) => violation.severity === 'error');
        const lines: string[] = outcome.probeErrors.map((item) => `- [probe] ${item}`);
        for (const violation of errors) {
          const y = violation.rect === undefined ? null : violation.rect.y / 1920;
          const shelf = y === null ? undefined : compiled.shelves.find((entry) => y >= entry.top - 0.02 && y <= entry.top + entry.height + 0.02);
          const rect =
            violation.rect === undefined
              ? ''
              : ` [x=${String(Math.round(violation.rect.x))} y=${String(Math.round(violation.rect.y))} w=${String(Math.round(violation.rect.width))} h=${String(Math.round(violation.rect.height))}]`;
          const hint = violation.message.includes('tall')
            ? ' — уменьши высоту содержимого: padding карточки до 32, gap до 16, иконку до 120 или убери строку'
            : violation.message.includes('wide')
              ? ' — сократи строку, разбей её на две строки короче 18 символов или включи wrap:true и maxLines:2; в узкой колонке row используй body/caption вместо card'
              : '';
          lines.push(`- [${violation.rule}] ${shelf === undefined ? 'кадр' : `полка ${shelf.id}`}: ${violation.message}${rect}${hint}`);
        }
        problems = lines.join('\n');
        console.log(`  [${brief.id}] detailer attempt ${String(attempt)}: lint issues, retrying`);
        continue;
      }
      const lint = outcome.violations.map(
        (violation) => `[${violation.severity}] ${violation.rule} ${violation.element}: ${violation.message}`,
      );
      return {
        blocks: parsed.data.blocks,
        relations: parsed.data.relations,
        resolved,
        compiled,
        lint,
        usage,
        attempts: attempt,
      };
    } catch (error: unknown) {
      problems =
        error instanceof Error
          ? error.message
              .split('; ')
              .map((item) => `- ${item}`)
              .join('\n')
          : String(error);
    }
  }
  throw new Error(`detailer stage failed for ${brief.id}:\n${problems}`);
}

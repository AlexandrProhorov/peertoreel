import { mkdir, writeFile } from 'node:fs/promises';
import type { UiEpisode } from '../spec.js';
import { compileFrame, planFrame, type BuiltFrame } from '../scene-kit/stories/compile.js';
import type { SceneMeasurement } from '../lint/measure.js';
import { lintMeasurements } from '../lint/rules.js';
import { measureUiEpisode } from '../lint/render.js';
import { caseRequest, mzbCases, type MzbCase } from './mzb-cases.js';

/**
 * MZB matrix: run every layout × story × content size through the real browser
 * and report three things per case — does it compile, does it lint, and how
 * much of the body does the content actually fill.
 *
 * No model, no taste: the matrix only finds boundaries.
 */

const OUT = 'out/lab-mzb-matrix';
const BATCH = 6;
const DURATION_SEC = 3;

/** Frame bands from `buildFrame`: padding 32, gap 16, weights 3/10/3. */
const CANVAS_HEIGHT = 1920;
const CONTENT_HEIGHT = CANVAS_HEIGHT - 32 * 2 - 16 * 2;
const BODY_TOP = 32 + (CONTENT_HEIGHT * 3) / 16 + 16;
const BODY_HEIGHT = (CONTENT_HEIGHT * 10) / 16;

interface CaseResult {
  readonly case: MzbCase;
  readonly status: 'rendered' | 'refused' | 'failed';
  readonly layout: string;
  readonly units: readonly string[];
  readonly coverage: number;
  readonly widthSpan: number;
  readonly overTop: number;
  readonly overBottom: number;
  readonly issues: readonly { rule: string; message: string; element: string }[];
  readonly reason: string | undefined;
}

function sceneFor(item: MzbCase, built: BuiltFrame): UiEpisode['scenes'][number] {
  return {
    id: item.id,
    device: 'tree' as const,
    anchor: built.placement.anchor,
    scale: built.placement.width,
    zoom: built.placement.zoom ?? 1,
    align: built.placement.align,
    durationSec: DURATION_SEC,
    revealSec: 0.4,
    narration: built.key,
    themeId: 'studio-dark',
    tree: built.tree,
  };
}

function geometry(measurement: SceneMeasurement): {
  coverage: number;
  widthSpan: number;
  overTop: number;
  overBottom: number;
} {
  const band = measurement.boxes.find(
    (box) => box.name === 'tree-band' && box.band === 'body',
  );
  const top = band?.rect.y ?? BODY_TOP;
  const height = band?.rect.height ?? BODY_HEIGHT;
  const body = measurement.boxes.filter(
    (box) =>
      box.name === 'tree-text' &&
      (band === undefined
        ? box.rect.y + box.rect.height > BODY_TOP && box.rect.y < BODY_TOP + BODY_HEIGHT
        : box.band === 'body'),
  );

  if (body.length === 0) return { coverage: 0, widthSpan: 0, overTop: 0, overBottom: 0 };

  const contentTop = Math.min(...body.map((box) => box.rect.y));
  const contentBottom = Math.max(...body.map((box) => box.rect.y + box.rect.height));
  const left = Math.min(...body.map((box) => box.rect.x));
  const right = Math.max(...body.map((box) => box.rect.x + box.rect.width));

  return {
    coverage: Math.max(0, (contentBottom - contentTop) / height),
    widthSpan: Math.max(0, (right - left) / 1080),
    overTop: Math.max(0, top - contentTop),
    overBottom: Math.max(0, contentBottom - (top + height)),
  };
}

function percent(value: number): string {
  return `${String(Math.round(value * 100))}%`;
}

function markdown(results: readonly CaseResult[]): string {
  const overflows = results.filter(
    (item) => item.status === 'rendered' && (item.overTop > 4 || item.overBottom > 4),
  );
  const lines = [
    '# MZB matrix',
    '',
    `Cases: ${String(results.length)}, rendered: ${String(results.filter((item) => item.status === 'rendered').length)}, ` +
      `refused: ${String(results.filter((item) => item.status === 'refused').length)}, ` +
      `content outside body: ${String(overflows.length)}.`,
    '',
    '`body` = how far the content goes above/below the body band (px). `lint` = errors only.',
    '',
    '| case | layout | unit | coverage | width | body | lint |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  ];

  for (const result of results) {
    if (result.status === 'refused') {
      lines.push(`| ${result.case.id} | — | — | — | — | — | refused: ${result.reason ?? ''} |`);
      continue;
    }

    const lint =
      result.issues.length === 0
        ? 'ok'
        : result.issues.map((issue) => `${issue.rule}: ${issue.message}`).join('; ');
    const over =
      result.overTop <= 24 && result.overBottom <= 24
        ? 'ok'
        : `↑${String(Math.round(result.overTop))} ↓${String(Math.round(result.overBottom))}`;

    lines.push(
      `| ${result.case.id} | ${result.layout} | ${result.units.join('/')} | ${percent(result.coverage)} | ${percent(result.widthSpan)} | ${over} | ${lint} |`,
    );
  }

  return `${lines.join('\n')}\n`;
}

async function main(): Promise<void> {
  await mkdir(OUT, { recursive: true });

  const prepared = mzbCases().map((item) => ({
    item,
    request: caseRequest(item),
  }));

  const results: CaseResult[] = [];
  const renderable: Array<{ item: MzbCase; built: BuiltFrame }> = [];

  for (const { item, request } of prepared) {
    const plan = planFrame(request);

    if (plan.request === null || plan.issues.length > 0) {
      results.push({
        case: item,
        status: 'refused',
        layout: '—',
        units: [],
        coverage: 0,
        widthSpan: 0,
        overTop: 0,
        overBottom: 0,
        issues: [],
        reason: plan.issues.join('; '),
      });
      continue;
    }

    renderable.push({ item, built: compileFrame(request) });
  }

  const batches: Array<typeof renderable> = [];
  for (let index = 0; index < renderable.length; index += BATCH) {
    batches.push(renderable.slice(index, index + BATCH));
  }

  for (const [index, batch] of batches.entries()) {
    const episode: UiEpisode = {
      schemaVersion: 1,
      themeId: 'studio-dark',
      captions: false,
      speech: [],
      scenes: batch.map(({ item, built }) => sceneFor(item, built)),
    };

    const measured = await measureUiEpisode({
      episode,
      policy: 'settled',
      outDir: `${OUT}/batch-${String(index + 1)}`,
    });

    const violations = lintMeasurements(measured.measurements);
    const byScene = new Map(measured.measurements.map((item) => [item.sceneId, item]));

    for (const { item, built } of batch) {
      const measurement = byScene.get(item.id);
      const own = violations.filter((violation) => violation.sceneId === item.id);
      const metrics =
        measurement === undefined
          ? { coverage: 0, widthSpan: 0, overTop: 0, overBottom: 0 }
          : geometry(measurement);

      results.push({
        case: item,
        status: measurement === undefined ? 'failed' : 'rendered',
        layout:
          built.layout.kind === 'rows'
            ? `rows${String(built.layout.count)}`
            : built.layout.kind,
        units: built.forms.map((form) => form.unitScale),
        coverage: metrics.coverage,
        widthSpan: metrics.widthSpan,
        overTop: metrics.overTop,
        overBottom: metrics.overBottom,
        issues: own
          .filter((violation) => violation.severity === 'error')
          .map((violation) => ({
            rule: violation.rule,
            message: violation.message,
            element: violation.element,
          })),
        reason: measurement === undefined ? measured.errors.join('; ') : undefined,
      });
    }

    if (measured.errors.length > 0) {
      console.log(`batch ${String(index + 1)}: ${measured.errors.join('; ')}`);
    }
  }

  const order = new Map(mzbCases().map((item, index) => [item.id, index]));
  results.sort((left, right) => (order.get(left.case.id) ?? 0) - (order.get(right.case.id) ?? 0));

  await writeFile(
    `${OUT}/report.json`,
    `${JSON.stringify({ cases: results }, null, 2)}\n`,
    'utf8',
  );
  await writeFile(`${OUT}/report.md`, markdown(results), 'utf8');

  const withErrors = results.filter((result) => result.issues.length > 0);
  const overflows = results.filter(
    (result) => result.status === 'rendered' && (result.overTop > 24 || result.overBottom > 24),
  );
  console.log(
    `matrix: ${String(results.length)} cases, ${String(withErrors.length)} with lint errors, ` +
      `${String(results.filter((result) => result.status === 'refused').length)} refused`,
  );
  console.log(`body overflow: ${overflows.map((result) => result.case.id).join(', ')}`);
  for (const result of withErrors) {
    console.log(
      `  ${result.case.id} (${result.layout}, ${result.units.join('/')}): ${result.issues
        .map((issue) => `${issue.rule}: ${issue.message}`)
        .join('; ')}`,
    );
  }
  console.log(`report: ${OUT}/report.md`);
}

void main();

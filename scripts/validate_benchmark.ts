/**
 * Second independent measurement, P3 (ARCHITECTURE.md §6, prereg/08_second_measurement.md).
 *
 *   npx tsx scripts/validate_benchmark.ts --id=<id> [--sep-days=A:B,…] [--t-range=<min>:<max>]
 *                                         [--W=<w> --w-source="…"] [--out <path>] [--dry]
 *
 * W: from data/monitors/OULU_*.csv over the window (summary.wSource = 'monitor'); --W only with a
 * --w-source text, recorded as wSource = 'manual', wManual = true and flagged in the verdict.
 * SEP days: from the record's `sepDays`; --sep-days only when the record has none (flagged).
 * Either deviation from prereg/08 gives no official П3 verdict (npm run hypotheses) unless an
 * addendum prereg/08_second_measurement.addendum-<k>.md was committed before the results.
 * manifest.inputs records everything computeP3 needs to re-run this evaluation and compare.
 *
 * Without data/benchmarks/<id>.ts: prints «нет данных: … не найден», exit 0.
 * With it: schema check (exit 1 on errors), model under the prereg/08 rules, ratios. The result is
 * written to evidence/daryn/08_second_measurement/results.json (or --out) only when the comparison
 * is complete and every record is 'checked-by-author'; for a draft no ratio is printed (use
 * scripts/benchmark_preflight.ts); --dry never writes. The summary (p3Summary)
 * has quick = false and every key the П3 verdict (src/validation/hypotheses.ts) checks; a run on a
 * tree with uncommitted changes is written but flagged, and is not accepted as the official П3.
 * Unknown flags, stray arguments, `--dry=<not true/false>`: exit 2.
 */
import { relative } from 'node:path';
import { finishRun, preregCommitOf, REPO_ROOT, startRun, writeEvidence } from '../src/validation/experimentLog.js';
import { benchmarkPath, evaluateBenchmark, loadBenchmark, P3_D_RATIO_RANGE, p3AddendumRules, p3Summary, validateBenchmarkRecord, type EvaluateOptions } from '../src/validation/benchmarks/index.js';
import type { DayRange } from '../src/validation/monitorW.js';
import { flagBool, flagString, parseFlagsOrExit } from '../src/validation/cliArgs.js';

const ANALYSIS_ID = '08_second_measurement';

const USAGE = 'npx tsx scripts/validate_benchmark.ts --id=<id> [--sep-days=A:B,…] [--t-range=<min>:<max>] [--W=<w> --w-source="…"] [--out <путь>] [--dry]';
const FLAGS = parseFlagsOrExit(
  process.argv.slice(2),
  { id: 'string', 'sep-days': 'string', 't-range': 'string', W: 'string', 'w-source': 'string', out: 'string', dry: 'boolean' },
  USAGE,
);
const argValue = (name: string): string | undefined => flagString(FLAGS, name.replace(/^--/, ''));
const ru = (x: number, d: number): string => x.toFixed(d).replace('.', ',');
function fail(msg: string): never {
  console.error(`Ошибка: ${msg}`);
  process.exit(1);
}

const id = argValue('--id');
if (!id) fail('нужен --id=<id> (файл data/benchmarks/<id>.ts)');
let path: string;
try {
  path = benchmarkPath(id);
} catch (e) {
  fail((e as Error).message);
}
const rel = relative(REPO_ROOT, path).split('\\').join('/');

if (id === 'TEMPLATE') {
  console.log('TEMPLATE — шаблон, а не измерение: создайте data/benchmarks/<id>.ts по инструкции в data/benchmarks/TEMPLATE.ts');
  process.exit(0);
}
const data = await loadBenchmark(id);
if (data === null) {
  console.log(`нет данных: ${rel} не найден`);
  process.exit(0);
}

const schema = validateBenchmarkRecord(data);
if (schema.length) {
  console.log(`${rel}: запись не прошла проверку схемы:`);
  for (const e of schema) console.log(`  - ${e}`);
  process.exit(1);
}

const opts: EvaluateOptions = {};
const sep = argValue('--sep-days');
if (sep) {
  const recs = Array.isArray(data) ? data : [data];
  if (recs.some((r) => r.sepDays && r.sepDays.length)) fail('дни SEP уже заданы в записи (sepDays) — флаг --sep-days не допускается');
  opts.sepDays = sep.split(',').map((r): DayRange => {
    const [a, b] = r.split(':');
    if (!a || !/^\d{4}-\d{2}-\d{2}$/.test(a) || (b !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(b))) fail(`--sep-days: «${r}» не в формате ГГГГ-ММ-ДД[:ГГГГ-ММ-ДД]`);
    return [a, b ?? a];
  });
}
const tr = argValue('--t-range');
if (tr) {
  const [a, b] = tr.split(':').map(Number);
  if (!(Number.isFinite(a) && Number.isFinite(b) && a! >= 0 && b! >= a!)) fail('--t-range=<min>:<max> в г/см²');
  opts.tRange = [a!, b!];
}
const wArg = argValue('--W');
if (wArg !== undefined) {
  const wSrc = argValue('--w-source');
  if (!wSrc || !wSrc.trim()) fail('--W задаёт W вручную: нужен --w-source="откуда W" (prereg/08 требует W по записи монитора за окно)');
  opts.W = Number(wArg);
  opts.wSource = wSrc;
}

opts.rules = p3AddendumRules();
const ev = evaluateBenchmark(data, opts);
const records = Array.isArray(data) ? data : [data];
console.log(`Измерение ${ev.benchmarkId}: ${records[0]!.mission}, ${records[0]!.detector}, ${records[0]!.period.startUtc} … ${records[0]!.period.endUtc}`);
console.log(`  статус записи: ${ev.checkedByAuthor ? 'checked-by-author' : 'draft (не сверено автором)'}`);
if (opts.rules.size) console.log(`  правила из аддендума: ${[...opts.rules].join(', ')}`);
if (!ev.checkedByAuthor) {
  // Blindness: a second look at the PDF must not depend on whether the ratio looks good.
  console.log('Черновик, не вердикт: отношения к модели не показываются, пока запись не сверена с PDF (status: "checked-by-author").');
  console.log(`Проверить запись без отношений: npm run validate:preflight -- --id=${id}`);
  process.exit(0);
}
if (ev.W !== undefined) console.log(`  W = ${ru(ev.W, 2)} (${ev.wManual ? 'ВРУЧНУЮ: ' : 'по монитору: '}${ev.wSource})`);
if (ev.t_gcm2 !== undefined) console.log(`  защита: ${ru(ev.t_gcm2, 2)} г/см² Al`);
if (ev.model) console.log(`  модель («первичные»): D = ${ru(ev.model.D, 3)} мГр/сут, H = ${ru(ev.model.H, 3)} мЗв/сут, ⟨Q⟩ = ${ru(ev.model.Q, 3)}`);
const m = ev.measured;
console.log(`  измерено: D = ${m.D !== undefined ? ru(m.D, 3) : '—'}, H = ${m.H !== undefined ? ru(m.H, 3) : '—'}, ⟨Q⟩ = ${m.Q !== undefined ? ru(m.Q, 3) + (m.qFromHOverD ? ' (как H/D)' : '') : '—'}`);
if (ev.ratios.D !== undefined) console.log(`  D_модель/D_изм = ${ru(ev.ratios.D, 3)} (прогноз [${ru(P3_D_RATIO_RANGE[0], 2)}; ${ru(P3_D_RATIO_RANGE[1], 2)}])`);
if (ev.ratios.Q !== undefined) console.log(`  ⟨Q⟩_модель/⟨Q⟩_изм = ${ru(ev.ratios.Q, 3)} (прогноз > 1)`);
for (const s of ev.sensitivity ?? []) {
  console.log(`  чувствительность, t = ${ru(s.t_gcm2, 1)}: D отн. ${s.ratioD !== undefined ? ru(s.ratioD, 3) : '—'}, ⟨Q⟩ отн. ${s.ratioQ !== undefined ? ru(s.ratioQ, 3) : '—'}`);
}
for (const r of ev.reasons) console.log(`  · ${r}`);
console.log(`Вердикт П3: ${ev.verdictText}`);

if (ev.status !== 'ok') process.exit(0);
if (flagBool(FLAGS, 'dry')) {
  console.log('--dry: результат не записан.');
  process.exit(0);
}
// summary.quick = false and the keys computeP3 (src/validation/hypotheses.ts) checks and recomputes
const summary = p3Summary(ev);

// inputs: everything computeP3 needs to re-run evaluateBenchmark (records, W if by hand, SEP days, grid)
const run = startRun(ANALYSIS_ID, { benchmark: rel, records, ...opts, rules: [...opts.rules], perDecade: opts.perDecade ?? 100, wSource: ev.wSource ?? null }, { command: `npx tsx scripts/validate_benchmark.ts ${process.argv.slice(2).join(' ')}`.trim() });
const tables = ev.sensitivity ? { sensitivity: ev.sensitivity.map((s) => ({ ...s })) } : undefined;
const result = finishRun(run, { id: ANALYSIS_ID, preregCommit: preregCommitOf(ANALYSIS_ID), summary, ...(tables ? { tables } : {}) });
if (result.manifest.dirty) {
  console.log('ВНИМАНИЕ: прогон на рабочем дереве с незакоммиченными изменениями (manifest.dirty = true) — как официальный результат П3 он не будет принят (npm run prereg:check, npm run hypotheses).');
}
const outArg = argValue('--out');
const written = writeEvidence(result, REPO_ROOT, outArg);
console.log(`Записано: ${relative(REPO_ROOT, written)} (журнал: ${relative(REPO_ROOT, run.dir)})`);

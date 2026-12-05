/**
 * 07_perf_bench — calculation speed (prereg/07_perf_bench.md).
 *
 *   npx tsx scripts/perf_bench.ts [--out <dir>] [--quick]
 *   --out takes a directory (a path ending in .json is rejected). Default: evidence/daryn/<id>/ for a full run, runs/<UTC>_<id>_quick/ with --quick.
 *
 * Single thread, 2 warm-up runs then 20 timed repeats (performance.now()) of:
 *   point  computeShieldedDose('aluminum', 16, 47.4953), default perDecade 100;
 *   curve  what the site worker computes per slider position in primaries mode: 5 materials ×
 *          t = 0, 1, …, 40 g/cm² at perDecade 50 (CURVE_PERDECADE of src/ui/dose.worker.ts);
 *   mc     one evaluatePhysics + ONE applyFlux (correlated flux scenario) for one input sample
 *          (seed 20261212).
 * The 1-minute load average is recorded at start and end; a warning is printed if it exceeds 0.5
 * at start (the protocol asks for an otherwise idle machine).
 * Run it on an otherwise idle machine. --quick: 5 repeats, smoke test only. Writes
 * <dir>/results.json and <dir>/RESULTS.md (default dir evidence/daryn/07_perf_bench/).
 * The code is not optimised for the benchmark; no grid parameter is changed.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus, loadavg, totalmem } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { startRun, finishRun, writeEvidence, preregCommitOf, REPO_ROOT } from '../src/validation/experimentLog.js';
import { computeShieldedDose } from '../src/dose/shieldedDose.js';
import { drawSamples, evaluatePhysics, applyFlux, quantile } from '../src/validation/monteCarlo.js';
import { buildRadMcConfig } from '../src/validation/mcDeficit.js';
import { W_CRUISE_2012 } from '../data/gcr/matthia2013.js';

const ID = '07_perf_bench';
const MC_SEED = 20261212;
const WARMUP = 2;
// the site worker's curve configuration (src/ui/dose.worker.ts: MATERIAL_KEYS, T_MAX, T_STEP, CURVE_PERDECADE)
const CURVE_MATERIALS = ['aluminum', 'polyethylene', 'water', 'hydrogen', 'methane'] as const;
const CURVE_T_MAX = 40;
const CURVE_T_STEP = 1;
const CURVE_PERDECADE = 50;

function parseArgs(argv: string[]): { outDir: string; quick: boolean; flags: Record<string, string> } {
  const flags: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    if (eq > 0) flags[a.slice(2, eq)] = a.slice(eq + 1);
    else if (argv[i + 1] !== undefined && !argv[i + 1]!.startsWith('--')) flags[a.slice(2)] = argv[++i]!;
    else flags[a.slice(2)] = 'true';
  }
  const quick = flags.quick === 'true';
  // --out takes a directory: results.json and RESULTS.md are written into it
  if (flags.out !== undefined && (flags.out === 'true' || /\.json$/i.test(flags.out))) {
    console.error(`--out ожидает папку, а не файл: «${flags.out}». Пример: --out /tmp/out/${ID}`);
    process.exit(1);
  }
  // a quick (non-official) run never lands in evidence/daryn/ by default
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const outDir = flags.out
    ? resolve(flags.out)
    : quick
      ? join(REPO_ROOT, 'runs', `${stamp}_${ID}_quick`)
      : join(REPO_ROOT, 'evidence', 'daryn', ID);
  return { outDir, quick, flags };
}
const ru = (x: number, d: number): string => x.toFixed(d).replace('.', ',').replace(/^-/, '−');

const { outDir, quick } = parseArgs(process.argv.slice(2));
const REPEATS = quick ? 5 : 20;
const cpuList = cpus();
const machine = {
  cpu: cpuList[0]?.model.trim() ?? 'unknown',
  cores: cpuList.length,
  memGiB: Math.round((totalmem() / 2 ** 30) * 10) / 10,
};
const preregCommit = preregCommitOf(ID);
const LOAD_WARN = 0.5;
const loadavg1Start = loadavg()[0]!;
if (loadavg1Start > LOAD_WARN)
  console.warn(`WARNING: 1-minute load average ${loadavg1Start.toFixed(2)} > ${LOAD_WARN} at start — the machine is not idle; timings may be inflated (prereg/07 asks for no other load).`);
const run = startRun(ID, { repeats: REPEATS, warmup: WARMUP, quick, machine, cpuModel: machine.cpu, cores: machine.cores, loadavg1Start, mcFluxScenario: 'correlated', W: W_CRUISE_2012, curve: { materials: CURVE_MATERIALS, tMax: CURVE_T_MAX, tStep: CURVE_T_STEP, perDecade: CURVE_PERDECADE }, mcSeed: MC_SEED }, { seed: MC_SEED });

let sink = 0; // keeps results alive so nothing is optimised away
const point = () => {
  sink += computeShieldedDose('aluminum', 16, W_CRUISE_2012).doseEquivalent_mSv_day;
};
const curve = () => {
  for (const m of CURVE_MATERIALS)
    for (let t = 0; t <= CURVE_T_MAX + 1e-9; t += CURVE_T_STEP) sink += computeShieldedDose(m, t, W_CRUISE_2012, CURVE_PERDECADE).doseEquivalent_mSv_day;
};
const { physics, flux } = drawSamples(buildRadMcConfig(MC_SEED, 1));
const mcSample = () => {
  const r = evaluatePhysics(physics[0]!);
  sink += applyFlux(r, flux[0]!.correlated).H; // one applyFlux per sample (prereg/07), correlated scenario
};

function bench(fn: () => void): { times: number[]; median: number; iqr: number; min: number; max: number } {
  for (let i = 0; i < WARMUP; i++) fn();
  const times: number[] = [];
  for (let i = 0; i < REPEATS; i++) {
    const t0 = performance.now();
    fn();
    times.push(performance.now() - t0);
  }
  const s = [...times].sort((a, b) => a - b);
  return { times, median: quantile(s, 0.5), iqr: quantile(s, 0.75) - quantile(s, 0.25), min: s[0]!, max: s[s.length - 1]! };
}
const res = { point: bench(point), curve: bench(curve), mcSample: bench(mcSample) };
if (!Number.isFinite(sink)) throw new Error('non-finite benchmark result');
const curveUnder1s = res.curve.median < 1000;

const loadavg1End = loadavg()[0]!;
run.manifest.inputs.loadavg1End = loadavg1End;
const summary: Record<string, number | string | boolean> = {
  point_median_ms: res.point.median,
  point_iqr_ms: res.point.iqr,
  curve_median_ms: res.curve.median,
  curve_iqr_ms: res.curve.iqr,
  mcSample_median_ms: res.mcSample.median,
  mcSample_iqr_ms: res.mcSample.iqr,
  point_min_ms: res.point.min,
  curve_min_ms: res.curve.min,
  curve_max_ms: res.curve.max,
  mcSample_min_ms: res.mcSample.min,
  repeats: REPEATS,
  warmup: WARMUP,
  cpu: machine.cpu,
  cores: machine.cores,
  memGiB: machine.memGiB,
  loadavg1Start,
  loadavg1End,
  idleAtStart: loadavg1Start <= LOAD_WARN,
  mcFluxScenario: 'correlated',
  curveEngineCalls: CURVE_MATERIALS.length * (CURVE_T_MAX / CURVE_T_STEP + 1),
  curveUnder1s,
  quick,
};
const rows: Array<Record<string, number | string>> = [];
for (const [op, r] of Object.entries(res)) r.times.forEach((ms, i) => rows.push({ operation: op, repeat: i + 1, ms }));
const result = finishRun(run, { id: ID, preregCommit, summary, tables: { timings: rows } });
mkdirSync(outDir, { recursive: true });
const jsonPath = writeEvidence(result, REPO_ROOT, join(outDir, 'results.json'));

const md: string[] = [];
md.push('# 07 · Скорость расчёта — результаты', '');
if (quick) md.push(`> **Быстрый прогон (\`--quick\`, ${REPEATS} повторов): дымовой тест, НЕ официальный результат. Вердикт по нему не выносится.**`, '');
md.push(`Сгенерировано \`scripts/perf_bench.ts${quick ? ' --quick' : ''}\`. Пререгистрация: [\`prereg/07_perf_bench.md\`](../../../prereg/07_perf_bench.md), коммит \`${preregCommit}\`.`);
md.push(`Код: коммит \`${result.manifest.gitSha}\`${result.manifest.dirty ? ' (рабочее дерево с незакоммиченными изменениями)' : ''}; ${result.manifest.startedUtc}.`, '');
md.push('## Машина', '');
md.push(`Node ${result.manifest.node}; ОС ${result.manifest.os}; CPU ${machine.cpu}, ядер ${machine.cores}; память ${ru(machine.memGiB, 1)} ГиБ. Один поток; ${WARMUP} прогона прогрева перед каждой серией, ${REPEATS} повторов, \`performance.now()\`. ` +
  `Средняя загрузка за 1 мин (loadavg): ${ru(loadavg1Start, 2)} в начале, ${ru(loadavg1End, 2)} в конце.`, '');
if (loadavg1Start > LOAD_WARN) md.push(`> **Внимание:** в начале замера загрузка ${ru(loadavg1Start, 2)} > ${ru(LOAD_WARN, 1)} — машина не простаивала, времена могут быть завышены.`, '');
md.push('## Время, мс', '');
md.push('| операция | что считается | медиана | IQR | мин | макс |');
md.push('|---|---|---|---|---|---|');
md.push(`| точка | \`computeShieldedDose('aluminum', 16, 47,4953)\`, perDecade 100 | ${ru(res.point.median, 2)} | ${ru(res.point.iqr, 2)} | ${ru(res.point.min, 2)} | ${ru(res.point.max, 2)} |`);
md.push(`| кривая | 5 материалов × t = 0…40 г/см² (${summary.curveEngineCalls} вызовов), perDecade 50 — одно положение ползунков | ${ru(res.curve.median, 1)} | ${ru(res.curve.iqr, 1)} | ${ru(res.curve.min, 1)} | ${ru(res.curve.max, 1)} |`);
md.push(`| выборка МК | один \`evaluatePhysics\` + один \`applyFlux\` (сценарий «поток коррелирован»), seed ${MC_SEED} | ${ru(res.mcSample.median, 2)} | ${ru(res.mcSample.iqr, 2)} | ${ru(res.mcSample.min, 2)} | ${ru(res.mcSample.max, 2)} |`, '');
md.push('## Прогноз и вердикт', '');
md.push('Прогноз (пререг): медиана времени кривой < 1 с. Опровергается, если медиана ≥ 1 с на машине, где делается замер.', '');
if (quick) md.push(`Быстрый прогон: медиана кривой ${ru(res.curve.median, 0)} мс; **вердикт не выносится**.`);
else
  md.push(curveUnder1s
    ? `**Прогноз подтверждён:** медиана времени кривой — ${ru(res.curve.median, 0)} мс (${ru(res.curve.median / 1000, 2)} с) < 1 с на обычном процессоре, в одном потоке; суперкомпьютер не нужен.`
    : `**Прогноз опровергнут:** медиана времени кривой — ${ru(res.curve.median, 0)} мс ≥ 1 с на этой машине.`);
md.push('', 'Все отдельные замеры — в [`results.json`](results.json) (таблица `timings`).', '');
writeFileSync(join(outDir, 'RESULTS.md'), md.join('\n'));

console.log(`${machine.cpu} × ${machine.cores}; repeats ${REPEATS}`);
for (const [op, r] of Object.entries(res)) console.log(`${op.padEnd(9)} median ${r.median.toFixed(2)} ms  IQR ${r.iqr.toFixed(2)} ms`);
console.log(`curve < 1 s: ${quick ? '(quick, no verdict) ' : ''}${curveUnder1s}`);
console.log(`written: ${relative(process.cwd(), jsonPath) || jsonPath}, RESULTS.md`);

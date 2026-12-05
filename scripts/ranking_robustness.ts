/**
 * 02_ranking_robustness — P1: robustness of the shield ranking (prereg/02_ranking_robustness.md).
 *
 *   npx tsx scripts/ranking_robustness.ts [--out <dir>] [--quick]
 *   --out takes a directory (a path ending in .json is rejected). Default: evidence/daryn/<id>/ for a full run, runs/<UTC>_<id>_quick/ with --quick.
 *
 * Official run: N = 1000, seed 20261205 (≈ 50 000 engine calls, ≈ 12 min). --quick: N = 50,
 * smoke test only, no verdict. Writes <dir>/results.json and <dir>/RESULTS.md (default dir
 * evidence/daryn/02_ranking_robustness/). Changes no number.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { startRun, finishRun, writeEvidence, preregCommitOf, REPO_ROOT } from '../src/validation/experimentLog.js';
import {
  runRankingRobustness,
  p1HoldsFrom,
  minPreserved,
  RANKING_PREREG,
  RANK_PAIRS,
  STOP_SCENARIOS,
  FLUX_SCENARIOS,
  type RankingConfig,
  type StopScenario,
} from '../src/validation/rankingRobustness.js';
import { computeNistStoppingSummary } from '../src/validation/validationSummary.js';

const ID = '02_ranking_robustness';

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
const pct = (x: number, d = 1): string => ru(100 * x, d);

const { outDir, quick } = parseArgs(process.argv.slice(2));
const cfg: RankingConfig = quick ? { ...RANKING_PREREG, n: 50 } : { ...RANKING_PREREG };
const preregCommit = preregCommitOf(ID);
const sigmaS = Math.hypot(0.04, computeNistStoppingSummary().maxSolidPct / 100);
const run = startRun(ID, { ...cfg, perDecade: cfg.perDecade ?? 100, quick, sigmaStopping: sigmaS, W: [0, 130], mode: 'primaries' }, { seed: cfg.seed });

const t0 = Date.now();
let lastLog = 0;
const r = runRankingRobustness(cfg, (done, total) => {
  if (Date.now() - lastLog > 30000 || done === total) {
    lastLog = Date.now();
    console.log(`  ${done}/${total} samples, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
});
const seconds = (Date.now() - t0) / 1000;

const minInd = minPreserved(r, 'independent');
const minCom = minPreserved(r, 'common');
const p1Holds = p1HoldsFrom(r, 0.95);
const worstPair = (stop: StopScenario, t: number, flux: string) => {
  const flips = r.pairFlips[stop][flux as 'correlated'][String(t)]!;
  return RANK_PAIRS.reduce((best, p) => (flips[p]! > flips[best]! ? p : best), RANK_PAIRS[0]!);
};

const summary: Record<string, number | string | boolean> = {
  n: r.n,
  seed: r.seed,
  quick,
  verdictScenario: 'independent',
  minPreservedFraction_independent: minInd.value,
  minPreservedFraction_common: minCom.value,
  worstT_independent: minInd.t,
  worstPair_independent: worstPair('independent', minInd.t, minInd.flux),
  fluxScenarioMin_independent: minInd.flux,
  fluxScenarioMin_common: minCom.flux,
  worstT_common: minCom.t,
  worstPair_common: worstPair('common', minCom.t, minCom.flux),
  p1Holds,
  threshold: 0.95,
  seconds,
};
for (const s of STOP_SCENARIOS)
  for (const t of r.thicknesses) {
    summary[`preserved_${s}_t${t}`] = Math.min(...FLUX_SCENARIOS.map((f) => r.preserved[s][f][String(t)]!));
    for (const f of FLUX_SCENARIOS) summary[`preserved_${s}_${f}_t${t}`] = r.preserved[s][f][String(t)]!;
  }
const preservedRows: Array<Record<string, number | string>> = [];
const flipRows: Array<Record<string, number | string>> = [];
for (const s of STOP_SCENARIOS)
  for (const f of FLUX_SCENARIOS)
    for (const t of r.thicknesses) {
      preservedRows.push({ stopScenario: s, fluxScenario: f, t, preserved: r.preserved[s][f][String(t)]! });
      for (const p of RANK_PAIRS) flipRows.push({ stopScenario: s, fluxScenario: f, t, pair: p, flipped: r.pairFlips[s][f][String(t)]![p]! });
    }
const result = finishRun(run, { id: ID, preregCommit, summary, tables: { preserved: preservedRows, pairFlips: flipRows } });
mkdirSync(outDir, { recursive: true });
const jsonPath = writeEvidence(result, REPO_ROOT, join(outDir, 'results.json'));

const STOP_RU: Record<string, string> = { independent: 'независимый S защиты (вердикт)', common: 'общий S защиты (сравнение)' };
const FLUX_RU: Record<string, string> = { correlated: 'поток коррелирован', independent: 'поток независим' };
const PAIR_RU: Record<string, string> = {
  'hydrogen<methane': 'H₂ < CH₄',
  'methane<polyethylene': 'CH₄ < ПЭ',
  'polyethylene<water': 'ПЭ < вода',
  'water<aluminum': 'вода < Al',
};
const md: string[] = [];
md.push('# 02 · П1: устойчивость ранжирования материалов защиты — результаты', '');
if (quick) md.push('> **Быстрый прогон (`--quick`, N = 50): дымовой тест, НЕ официальный результат. Вердикт по нему не выносится.**', '');
md.push(`Сгенерировано \`scripts/ranking_robustness.ts${quick ? ' --quick' : ''}\`. Пререгистрация: [\`prereg/02_ranking_robustness.md\`](../../../prereg/02_ranking_robustness.md), коммит \`${preregCommit}\`.`);
md.push(`Код: коммит \`${result.manifest.gitSha}\`${result.manifest.dirty ? ' (рабочее дерево с незакоммиченными изменениями)' : ''}; Node ${result.manifest.node}; ${result.manifest.startedUtc}; время счёта ${ru(seconds, 0)} с.`, '');
md.push('## Что сделано', '');
md.push(`N = ${r.n} выборок (mulberry32, seed ${r.seed}), режим «первичные», perDecade 100; толщины t = ${r.thicknesses.join(', ')} г/см² — условие сравнения (общие случайные числа для всех t и материалов). ` +
  `Входы: поток по группам (два сценария), W равномерно на [0; 130], S ткани N(1; ${pct(sigmaS, 2)} %), S защиты N(1; ${pct(sigmaS, 2)} %) — свой множитель у каждого материала (независимый сценарий) или один на все (общий). ` +
  'Считается доля выборок, где H(H₂) < H(CH₄) < H(ПЭ) < H(вода) < H(Al) строго.', '');
md.push('## Доля выборок с сохранённым ранжированием, %', '');
md.push(`| сценарий S защиты | сценарий потока | ${r.thicknesses.map((t) => `t = ${t}`).join(' | ')} |`);
md.push(`|---|---|${r.thicknesses.map(() => '---').join('|')}|`);
for (const s of STOP_SCENARIOS)
  for (const f of FLUX_SCENARIOS)
    md.push(`| ${STOP_RU[s]} | ${FLUX_RU[f]} | ${r.thicknesses.map((t) => pct(r.preserved[s][f][String(t)]!)).join(' | ')} |`);
md.push('', '## Доля перестановок соседних пар, % (независимый S защиты)', '');
for (const f of FLUX_SCENARIOS) {
  md.push(`**${FLUX_RU[f]}**`, '');
  md.push(`| пара | ${r.thicknesses.map((t) => `t = ${t}`).join(' | ')} |`);
  md.push(`|---|${r.thicknesses.map(() => '---').join('|')}|`);
  for (const p of RANK_PAIRS) md.push(`| ${PAIR_RU[p]} | ${r.thicknesses.map((t) => pct(r.pairFlips.independent[f][String(t)]![p]!)).join(' | ')} |`);
  md.push('');
}
md.push('Перестановки пар при общем S защиты — в `results.json` (таблица `pairFlips`).', '');
md.push('## Прогноз и вердикт', '');
md.push('Прогноз П1 (пререг): в сценарии вердикта (независимый S защиты) ранжирование сохраняется не менее чем в 95 % выборок при каждом t, в обоих сценариях потока. ' +
  'Опровергается, если при каком-либо t в каком-либо сценарии потока доля < 0,95.', '');
md.push(`Минимум по t и сценариям потока (независимый S защиты): **${pct(minInd.value)} %** при t = ${minInd.t} г/см² (${FLUX_RU[minInd.flux]}); чаще всего переставляется пара ${PAIR_RU[summary.worstPair_independent as string]}. ` +
  `Для сравнения, общий S защиты: минимум ${pct(minCom.value)} % (t = ${minCom.t}).`, '');
if (quick) md.push(`Быстрый прогон: формально минимум ${p1Holds ? '≥' : '<'} 0,95, но **вердикт не выносится** (N = 50).`);
else
  md.push(p1Holds
    ? '**Прогноз П1 подтверждён:** при каждом t и в обоих сценариях потока ранжирование сохраняется не менее чем в 95 % выборок.'
    : `**Прогноз П1 опровергнут:** при t = ${minInd.t} г/см² (${FLUX_RU[minInd.flux]}) ранжирование сохраняется лишь в ${pct(minInd.value)} % выборок (< 95 %). Результат записан как есть; прогноз и распределения не менялись.`);
md.push('', 'Числа — в [`results.json`](results.json).', '');
writeFileSync(join(outDir, 'RESULTS.md'), md.join('\n'));

for (const s of STOP_SCENARIOS)
  for (const f of FLUX_SCENARIOS)
    console.log(`${s.padEnd(11)} ${f.padEnd(11)} ${r.thicknesses.map((t) => `t${t}: ${(100 * r.preserved[s][f][String(t)]!).toFixed(1)}%`).join('  ')}`);
console.log(`min (independent S) ${(100 * minInd.value).toFixed(1)}% at t=${minInd.t} (${minInd.flux}); P1 ${quick ? '(quick, no verdict) ' : ''}${p1Holds ? 'holds' : 'FALSIFIED'}; ${seconds.toFixed(0)} s`);
console.log(`written: ${relative(process.cwd(), jsonPath) || jsonPath}, RESULTS.md`);

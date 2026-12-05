/**
 * 05_repeatability — repeatability report (prereg/05_repeatability.md).
 *
 *   npx tsx scripts/repeatability.ts [--out <dir>] [--quick]
 *   --out takes a directory (a path ending in .json is rejected). Default: evidence/daryn/<id>/ for a full run, runs/<UTC>_<id>_quick/ with --quick.
 *
 * (a) reproduce_paper1.ts vs the frozen JSON (compare_json.py, exact, every leaf);
 * (b) the uq_mc joint Monte-Carlo at seeds 20261128, 20261210, 20261211 (N = 4000, both flux
 *     scenarios), and seed 20261128 against evidence/uq_mc/results.json (exact);
 * (c) quantile convergence on prefixes N = 500, 1000, 2000, 4000 of the seed-20261128 run;
 * (d) grid convergence of H and D at the RAD point, perDecade 50…800 vs 1600.
 * Official run ≈ 3–4 min. --quick: N = 400 per seed, prefixes 100/200/400, no exact uq_mc check
 * (it needs N = 4000) — smoke test only, no verdict. Writes <dir>/results.json and
 * <dir>/RESULTS.md (default dir evidence/daryn/05_repeatability/). Changes no number.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { startRun, finishRun, writeEvidence, preregCommitOf, REPO_ROOT } from '../src/validation/experimentLog.js';
import { runMonteCarlo, summarize, type Summary } from '../src/validation/monteCarlo.js';
import { buildRadMcConfig } from '../src/validation/mcDeficit.js';
import { computeShieldedDose } from '../src/dose/shieldedDose.js';
import { W_CRUISE_2012 } from '../data/gcr/matthia2013.js';
import { RAD_CRUISE } from '../data/rad/zeitlin2013.js';

const ID = '05_repeatability';
const SEEDS = [20261128, 20261210, 20261211] as const;
const SCENARIOS = ['correlated', 'independent'] as const;
type Scen = (typeof SCENARIOS)[number];
/** flux scenario of the unprefixed per-seed keys; the spread keys take the worse of the two */
const MAIN_SCENARIO: Scen = 'correlated';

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
const yesNo = (b: boolean) => (b ? 'да' : 'нет');

const { outDir, quick } = parseArgs(process.argv.slice(2));
const N = quick ? 400 : 4000;
const PREFIXES = quick ? [100, 200, 400] : [500, 1000, 2000, 4000];
const GRID = [50, 100, 200, 400, 800];
const GRID_REF = 1600;
const preregCommit = preregCommitOf(ID);
const run = startRun(ID, { seeds: SEEDS, N, prefixes: PREFIXES, grid: GRID, gridRef: GRID_REF, quick, mcConfig: buildRadMcConfig(SEEDS[0], N) }, { seed: SEEDS[0] });
const t0 = Date.now();

// ---- (a) reproduce the paper and compare every leaf ----
const tmp = mkdtempSync(join(tmpdir(), 'dosefield-repro-'));
const reproPath = join(tmp, 'paper1_results.json');
execFileSync(process.execPath, [...process.execArgv, join(REPO_ROOT, 'scripts', 'reproduce_paper1.ts'), reproPath], { cwd: REPO_ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
let cmpOut = '';
try {
  cmpOut = execFileSync('python3', [join(REPO_ROOT, 'evidence', 'audit_2026-11', 'compare_json.py'), reproPath, join(REPO_ROOT, 'evidence', 'paper1_results_0130722.json')], { cwd: REPO_ROOT, encoding: 'utf8' });
} catch (e) {
  cmpOut = String((e as { stdout?: string }).stdout ?? '');
}
rmSync(tmp, { recursive: true, force: true });
const leafM = /leaf fields: (\d+) differences: (\d+)/.exec(cmpOut);
const npdM = /non-provenance differences: (\d+)/.exec(cmpOut);
if (!leafM || !npdM) throw new Error(`could not parse compare_json.py output:\n${cmpOut}`);
const a = { leaves: Number(leafM[1]), diffs: Number(leafM[2]), nonProvenance: Number(npdM[1]) };
const aHolds = a.nonProvenance === 0;
console.log(`(a) reproduce_paper1: ${a.leaves} leaves, ${a.diffs} differences, ${a.nonProvenance} outside provenance`);

// ---- (b) three seeds ----
const runs = SEEDS.map((seed) => ({ seed, out: runMonteCarlo(buildRadMcConfig(seed, N)) }));
const sumH: Record<number, Record<Scen, Summary>> = {};
for (const r of runs) sumH[r.seed] = { correlated: summarize(r.out.correlated.H), independent: summarize(r.out.independent.H) };
console.log(`(b) ${SEEDS.length} seeds × N ${N} done (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
const spread = (s: Scen) => {
  const med = SEEDS.map((sd) => sumH[sd]![s].median);
  const hw = SEEDS.map((sd) => sumH[sd]![s].relHalfWidth68);
  const mean = med.reduce((x, y) => x + y, 0) / med.length;
  return { medianRelSpreadPct: ((Math.max(...med) - Math.min(...med)) / mean) * 100, halfWidthSpreadPP: (Math.max(...hw) - Math.min(...hw)) * 100 };
};
const spr = { correlated: spread('correlated'), independent: spread('independent') };
const worst = (f: (s: Scen) => number) => SCENARIOS.map(f).reduce((x, y) => (Math.abs(y) > Math.abs(x) ? y : x));
const medianH_relSpreadPct = worst((s) => spr[s].medianRelSpreadPct);
const halfWidth_spreadPP = worst((s) => spr[s].halfWidthSpreadPP);

// exact repeat of evidence/uq_mc/results.json (only meaningful at the same N = 4000)
const uq = JSON.parse(readFileSync(join(REPO_ROOT, 'evidence', 'uq_mc', 'results.json'), 'utf8')) as {
  config: { seed: number; n: number };
  scenarios: Record<Scen, { H: Summary }>;
};
const EXACT_KEYS = ['median', 'p2_5', 'p16', 'p84', 'p97_5'] as const;
const uqChecked = !quick && uq.config.n === N && uq.config.seed === SEEDS[0];
const exact: Record<Scen, boolean> = { correlated: false, independent: false };
const exactAll: Record<Scen, boolean> = { correlated: false, independent: false };
if (uqChecked)
  for (const s of SCENARIOS) {
    exact[s] = EXACT_KEYS.every((k) => sumH[SEEDS[0]]![s][k] === uq.scenarios[s].H[k]);
    exactAll[s] = (Object.keys(uq.scenarios[s].H) as (keyof Summary)[]).every((k) => sumH[SEEDS[0]]![s][k] === uq.scenarios[s].H[k]);
  }
const uqExact = uqChecked && exact.correlated && exact.independent;
const bHolds = Math.abs(medianH_relSpreadPct) < 1 && Math.abs(halfWidth_spreadPP) < 1 && uqExact;

// ---- (c) prefixes of the seed-20261128 run ----
const base = runs[0]!.out;
const prefixRows: Array<Record<string, number | string>> = [];
const prefixQ: Record<Scen, Record<number, Summary>> = { correlated: {}, independent: {} };
for (const s of SCENARIOS)
  for (const n of PREFIXES) {
    const q = summarize(base[s].H.slice(0, n));
    prefixQ[s][n] = q;
    prefixRows.push({ fluxScenario: s, N: n, median: q.median, p16: q.p16, p84: q.p84 });
  }
const nLast = PREFIXES[PREFIXES.length - 1]!;
const nPrev = PREFIXES[PREFIXES.length - 2]!;
const relCh = (s: Scen, k: 'p16' | 'p84' | 'median') => (prefixQ[s][nLast]![k] / prefixQ[s][nPrev]![k] - 1) * 100;
const p16Change = worst((s) => relCh(s, 'p16'));
const p84Change = worst((s) => relCh(s, 'p84'));
const cHolds = Math.abs(p16Change) < 1 && Math.abs(p84Change) < 1;

// ---- (d) grid ----
const W = W_CRUISE_2012;
const T = RAD_CRUISE.shielding_gcm2;
const ref = computeShieldedDose('aluminum', T, W, GRID_REF);
const gridRows = GRID.map((pd) => {
  const r = computeShieldedDose('aluminum', T, W, pd);
  return { perDecade: pd, H: r.doseEquivalent_mSv_day, D: r.absorbedDose_mGy_day, dH_pct: (r.doseEquivalent_mSv_day / ref.doseEquivalent_mSv_day - 1) * 100, dD_pct: (r.absorbedDose_mGy_day / ref.absorbedDose_mGy_day - 1) * 100 };
});
const g100 = gridRows.find((g) => g.perDecade === 100)!;
const dHolds = Math.abs(g100.dH_pct) < 0.1;
const seconds = (Date.now() - t0) / 1000;
const allHold = aHolds && bHolds && cHolds && dHolds;

const summary: Record<string, number | string | boolean> = {
  quick,
  N,
  fluxScenario: MAIN_SCENARIO,
  reproduceLeaves: a.leaves,
  reproduceAllDiffs: a.diffs,
  reproduceNonProvenanceDiffs: a.nonProvenance,
  medianH_relSpreadPct,
  halfWidth_spreadPP,
  uqMcExactChecked: uqChecked,
  uqMcExactMatch: uqExact,
  uqMcExactMatchAllSummaryFields: uqChecked && exactAll.correlated && exactAll.independent,
  quantile_p16_relChangePct_2000to4000: p16Change,
  quantile_p84_relChangePct_2000to4000: p84Change,
  grid_H_pd100_vs_finest_pct: g100.dH_pct,
  grid_D_pd100_vs_finest_pct: g100.dD_pct,
  check_a_holds: aHolds,
  check_b_holds: bHolds,
  check_c_holds: cHolds,
  check_d_holds: dHolds,
  allChecksHold: allHold,
  seconds,
};
for (const sd of SEEDS) {
  summary[`medianH_seed_${sd}`] = sumH[sd]![MAIN_SCENARIO].median;
  summary[`halfWidth68H_seed_${sd}`] = sumH[sd]![MAIN_SCENARIO].relHalfWidth68;
  for (const s of SCENARIOS) {
    summary[`medianH_seed_${sd}_${s}`] = sumH[sd]![s].median;
    summary[`halfWidth68H_seed_${sd}_${s}`] = sumH[sd]![s].relHalfWidth68;
  }
}
for (const s of SCENARIOS) {
  summary[`medianH_relSpreadPct_${s}`] = spr[s].medianRelSpreadPct;
  summary[`halfWidth_spreadPP_${s}`] = spr[s].halfWidthSpreadPP;
  summary[`quantile_p16_relChangePct_2000to4000_${s}`] = relCh(s, 'p16');
  summary[`quantile_p84_relChangePct_2000to4000_${s}`] = relCh(s, 'p84');
  summary[`quantile_median_relChangePct_2000to4000_${s}`] = relCh(s, 'median');
  summary[`uqMcExactMatch_${s}`] = exact[s];
}
for (const g of gridRows) {
  summary[`grid_H_pd${g.perDecade}_vs_finest_pct`] = g.dH_pct;
  summary[`grid_D_pd${g.perDecade}_vs_finest_pct`] = g.dD_pct;
}
const seedRows: Array<Record<string, number | string>> = [];
for (const sd of SEEDS)
  for (const s of SCENARIOS) {
    const q = sumH[sd]![s];
    seedRows.push({ seed: sd, fluxScenario: s, median: q.median, p16: q.p16, p84: q.p84, p2_5: q.p2_5, p97_5: q.p97_5, relHalfWidth68: q.relHalfWidth68 });
  }
const result = finishRun(run, { id: ID, preregCommit, summary, tables: { seeds: seedRows, prefixes: prefixRows, grid: gridRows } });
mkdirSync(outDir, { recursive: true });
const jsonPath = writeEvidence(result, REPO_ROOT, join(outDir, 'results.json'));

const SC_RU: Record<Scen, string> = { correlated: 'поток коррелирован', independent: 'поток независим' };
const verdict = (b: boolean) => (quick ? 'вердикт не выносится (quick)' : b ? '**подтверждён**' : '**опровергнут**');
const md: string[] = [];
md.push('# 05 · Повторяемость результатов — результаты', '');
if (quick) md.push(`> **Быстрый прогон (\`--quick\`, N = ${N} на seed): дымовой тест, НЕ официальный результат. Вердикт по нему не выносится; точное сравнение с \`evidence/uq_mc/results.json\` не делается (нужно N = 4000).**`, '');
md.push(`Сгенерировано \`scripts/repeatability.ts${quick ? ' --quick' : ''}\`. Пререгистрация: [\`prereg/05_repeatability.md\`](../../../prereg/05_repeatability.md), коммит \`${preregCommit}\`.`);
md.push(`Код: коммит \`${result.manifest.gitSha}\`${result.manifest.dirty ? ' (рабочее дерево с незакоммиченными изменениями)' : ''}; Node ${result.manifest.node}; ${result.manifest.startedUtc}; время счёта ${ru(seconds, 0)} с.`, '');
md.push('## (а) Повтор расчёта статьи', '');
md.push(`\`scripts/reproduce_paper1.ts\` → \`evidence/audit_2026-11/compare_json.py\` против \`evidence/paper1_results_0130722.json\`: листьев ${a.leaves}, различий всего ${a.diffs}, вне \`provenance\` — **${a.nonProvenance}**.`, '');
md.push(`Прогноз: 0 различий вне provenance — ${verdict(aHolds)}.`, '');
md.push('## (б) Смена seed', '');
md.push(`Монте-Карло входов (\`evidence/uq_mc/ASSUMPTIONS.md\`, совместный прогон), N = ${N}, H мЗв/сут.`, '');
md.push('| seed | сценарий потока | медиана H | p16 | p84 | полуширина 68 %, % |');
md.push('|---|---|---|---|---|---|');
for (const sd of SEEDS) for (const s of SCENARIOS) {
  const q = sumH[sd]![s];
  md.push(`| ${sd} | ${SC_RU[s]} | ${ru(q.median, 4)} | ${ru(q.p16, 4)} | ${ru(q.p84, 4)} | ${ru(100 * q.relHalfWidth68, 2)} |`);
}
md.push('');
md.push(`Разброс медиан (max − min)/среднее: ${ru(spr.correlated.medianRelSpreadPct, 3)} % (коррелирован), ${ru(spr.independent.medianRelSpreadPct, 3)} % (независим); ` +
  `разброс полуширин: ${ru(spr.correlated.halfWidthSpreadPP, 3)} / ${ru(spr.independent.halfWidthSpreadPP, 3)} п.п.`, '');
md.push(uqChecked
  ? `Seed 20261128 против \`evidence/uq_mc/results.json\` (медиана, p2,5, p16, p84, p97,5 H, точное равенство): коррелирован — ${yesNo(exact.correlated)}, независим — ${yesNo(exact.independent)}; все поля сводки H (включая среднее и σ) — ${yesNo(exactAll.correlated && exactAll.independent)}.`
  : 'Точное сравнение с `evidence/uq_mc/results.json` не выполнялось (быстрый прогон).');
md.push('', `Прогноз: медианы различаются < 1 %, полуширины < 1 п.п., seed 20261128 повторяет uq_mc точно — ${verdict(bHolds)}.`, '');
md.push('## (в) Сходимость квантилей (префиксы прогона seed 20261128)', '');
md.push(`| сценарий потока | ${PREFIXES.map((n) => `N = ${n}: медиана / p16 / p84`).join(' | ')} |`);
md.push(`|---|${PREFIXES.map(() => '---').join('|')}|`);
for (const s of SCENARIOS) md.push(`| ${SC_RU[s]} | ${PREFIXES.map((n) => { const q = prefixQ[s][n]!; return `${ru(q.median, 4)} / ${ru(q.p16, 4)} / ${ru(q.p84, 4)}`; }).join(' | ')} |`);
md.push('');
md.push(`Изменение при переходе N = ${nPrev} → ${nLast}: p16 ${ru(relCh('correlated', 'p16'), 3)} / ${ru(relCh('independent', 'p16'), 3)} %, p84 ${ru(relCh('correlated', 'p84'), 3)} / ${ru(relCh('independent', 'p84'), 3)} % (коррелирован / независим).`, '');
md.push(`Прогноз: p16 и p84 меняются < 1 % — ${verdict(cHolds)}.`, '');
md.push('## (г) Сходимость сетки интегрирования', '');
md.push(`Точка RAD: алюминий, ${T} г/см², W = ${ru(W, 4)}, «первичные»; эталон perDecade = ${GRID_REF}: H = ${ru(ref.doseEquivalent_mSv_day, 6)} мЗв/сут, D = ${ru(ref.absorbedDose_mGy_day, 6)} мГр/сут.`, '');
md.push('| perDecade | H, мЗв/сут | ΔH, % | D, мГр/сут | ΔD, % |');
md.push('|---|---|---|---|---|');
for (const g of gridRows) md.push(`| ${g.perDecade} | ${ru(g.H, 6)} | ${ru(g.dH_pct, 5)} | ${ru(g.D, 6)} | ${ru(g.dD_pct, 5)} |`);
md.push('', `Прогноз: H при perDecade = 100 отличается от 1600 меньше чем на 0,1 % — ${verdict(dHolds)}.`, '');
md.push('## Итог', '');
md.push('| проверка | результат |', '|---|---|');
md.push(`| (а) повтор статьи | ${verdict(aHolds)} |`, `| (б) смена seed | ${verdict(bHolds)} |`, `| (в) сходимость квантилей | ${verdict(cHolds)} |`, `| (г) сходимость сетки | ${verdict(dHolds)} |`, '');
if (!quick) md.push(allHold ? '**Прогноз повторяемости подтверждён по всем четырём пунктам.**' : '**Прогноз повторяемости опровергнут:** не выполнен хотя бы один пункт (см. таблицу).');
md.push('', `Ключи \`medianH_seed_<seed>\`, \`halfWidth68H_seed_<seed>\` без суффикса — сценарий «${SC_RU[MAIN_SCENARIO]}»; ключи разброса и изменения квантилей без суффикса — худший из двух сценариев. Числа — в [\`results.json\`](results.json).`, '');
writeFileSync(join(outDir, 'RESULTS.md'), md.join('\n'));

console.log(`(b) median spread ${medianH_relSpreadPct.toFixed(3)}%  half-width spread ${halfWidth_spreadPP.toFixed(3)} pp  uq_mc exact ${uqChecked ? uqExact : 'not checked'}`);
console.log(`(c) p16 ${p16Change.toFixed(3)}%  p84 ${p84Change.toFixed(3)}%   (d) H pd100 vs 1600 ${g100.dH_pct.toFixed(5)}%`);
console.log(`a ${aHolds} b ${bHolds} c ${cHolds} d ${dHolds} → ${quick ? '(quick, no verdict)' : allHold ? 'all hold' : 'FALSIFIED (at least one)'}; ${seconds.toFixed(0)} s`);
console.log(`written: ${relative(process.cwd(), jsonPath) || jsonPath}, RESULTS.md`);

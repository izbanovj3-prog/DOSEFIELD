/**
 * 03_mc_deficit — P2: can input uncertainty or geometry give the measured absorbed dose?
 * (prereg/03_mc_deficit.md)
 *
 *   npx tsx scripts/mc_deficit.ts [--out <dir>] [--quick]
 *   --out takes a directory (a path ending in .json is rejected). Default: evidence/daryn/<id>/ for a full run, runs/<UTC>_<id>_quick/ with --quick.
 *
 * Official run: seed 20261206, N = 4000 (part A, ≈ 1 min) plus the 10-member shell family in both
 * modes (part B, ≈ 10 s). --quick: N = 200, smoke test only, no verdict. Writes <dir>/results.json
 * and <dir>/RESULTS.md (default dir evidence/daryn/03_mc_deficit/). Changes no number.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { startRun, finishRun, writeEvidence, preregCommitOf, REPO_ROOT } from '../src/validation/experimentLog.js';
import { runMcDeficit, buildRadMcConfig, p2HoldsFrom } from '../src/validation/mcDeficit.js';

const ID = '03_mc_deficit';
const SEED = 20261206;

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
const n = quick ? 200 : 4000;
const preregCommit = preregCommitOf(ID);
const cfg = buildRadMcConfig(SEED, n);
const run = startRun(ID, { mcConfig: cfg, quick, family: { f: [0.5, 0.6, 0.7, 0.8, 0.9], tL: [1, 5], modes: ['primaries', 'fragmentation'], rule: 'simpson' } }, { seed: SEED });
const t0 = Date.now();
const r = runMcDeficit({ seed: SEED, n, includeFamily: true });
const seconds = (Date.now() - t0) / 1000;
const fam = r.family!;
const p2Holds = p2HoldsFrom(r);
const mcMax = Math.max(r.maxD.correlated, r.maxD.independent);
const famMax = Math.max(fam.maxD_primaries, fam.maxD_fragmentation);

const summary: Record<string, number | string | boolean> = {
  n: r.n,
  seed: r.seed,
  quick,
  maxD_mc_correlated: r.maxD.correlated,
  maxD_mc_independent: r.maxD.independent,
  p95D_mc_correlated: r.p95D.correlated,
  p95D_mc_independent: r.p95D.independent,
  medianD_mc_correlated: r.medianD.correlated,
  medianD_mc_independent: r.medianD.independent,
  centralD: r.centralD,
  nAtOrAboveMeasured_mc: r.nAtOrAboveMeasured,
  nAtOrAboveMeasured_mc_correlated: r.nAtOrAboveMeasuredByScenario.correlated,
  nAtOrAboveMeasured_mc_independent: r.nAtOrAboveMeasuredByScenario.independent,
  maxD_family_primaries: fam.maxD_primaries,
  maxD_family_fragmentation: fam.maxD_fragmentation,
  nFamilyAtOrAboveMeasured: fam.nAtOrAboveMeasured,
  uniform16D_primaries: fam.uniform16D_primaries,
  familyW: fam.W,
  measuredD: r.measuredD,
  maxD_over_measured: Math.max(mcMax, famMax) / r.measuredD,
  p2Holds,
  seconds,
};
const result = finishRun(run, {
  id: ID,
  preregCommit,
  summary,
  tables: { family: fam.members.map((m) => ({ mode: m.mode, f: m.f, tL: m.tL, D: m.D })) },
});
mkdirSync(outDir, { recursive: true });
const jsonPath = writeEvidence(result, REPO_ROOT, join(outDir, 'results.json'));

const FLUX_RU = { correlated: 'поток коррелирован', independent: 'поток независим' } as const;
const md: string[] = [];
md.push('# 03 · П2: может ли неопределённость входов или геометрия дать измеренную поглощённую дозу — результаты', '');
if (quick) md.push('> **Быстрый прогон (`--quick`, N = 200): дымовой тест, НЕ официальный результат. Вердикт по нему не выносится.**', '');
md.push(`Сгенерировано \`scripts/mc_deficit.ts${quick ? ' --quick' : ''}\`. Пререгистрация: [\`prereg/03_mc_deficit.md\`](../../../prereg/03_mc_deficit.md), коммит \`${preregCommit}\`.`);
md.push(`Код: коммит \`${result.manifest.gitSha}\`${result.manifest.dirty ? ' (рабочее дерево с незакоммиченными изменениями)' : ''}; Node ${result.manifest.node}; ${result.manifest.startedUtc}; время счёта ${ru(seconds, 0)} с.`, '');
md.push('## Что сделано', '');
md.push(`**Часть А.** Монте-Карло входов с распределениями \`evidence/uq_mc/ASSUMPTIONS.md\` (поток по группам, S ткани и S защиты N(1; ${ru(100 * cfg.sigmaTissue, 2)} %), ` +
  `W равномерно на [${ru(cfg.W[0], 4)}; ${ru(cfg.W[1], 4)}], t треугольное (${cfg.t.join('; ')}) г/см²), режим «первичные», алюминий; seed ${r.seed}, N = ${r.n} в каждом из двух сценариев потока (\`runMonteCarlo\`).`, '');
md.push(`**Часть Б.** 10 членов семейства распределений толщин \`evidence/shell_distribution/ASSUMPTIONS.md\` (доля f ∈ {0,5…0,9} равномерно на [t_L; 10], t_L ∈ {1; 5}, остальное на [10; 100] г/см²), W = ${ru(fam.W, 4)}, оба режима, Симпсон.`, '');
md.push(`Центральное значение модели D = ${ru(r.centralD, 4)} мГр/сут; измерено MSL/RAD D = ${ru(r.measuredD, 3)} мГр/сут.`, '');
md.push('## Часть А — Монте-Карло входов, D мГр/сут', '');
md.push('| сценарий потока | медиана | 95-й перцентиль | максимум | максимум / 0,458 | выборок с D ≥ 0,458 |');
md.push('|---|---|---|---|---|---|');
for (const s of ['correlated', 'independent'] as const) {
  md.push(`| ${FLUX_RU[s]} | ${ru(r.medianD[s], 4)} | ${ru(r.p95D[s], 4)} | ${ru(r.maxD[s], 4)} | ${ru(r.maxD[s] / r.measuredD, 3)} | ${r.nAtOrAboveMeasuredByScenario[s]} |`);
}
md.push(`| оба (${2 * r.n} выборок) | | | ${ru(mcMax, 4)} | ${ru(mcMax / r.measuredD, 3)} | ${r.nAtOrAboveMeasured} |`, '');
md.push('## Часть Б — семейство распределений толщин, D мГр/сут', '');
md.push('| f | t_L, г/см² | первичные | фрагментация |');
md.push('|---|---|---|---|');
for (const m of fam.members.filter((x) => x.mode === 'primaries')) {
  const fr = fam.members.find((x) => x.mode === 'fragmentation' && x.f === m.f && x.tL === m.tL)!;
  md.push(`| ${ru(m.f, 1)} | ${m.tL} | ${ru(m.D, 4)} | ${ru(fr.D, 4)} |`);
}
md.push(`| **максимум** | | **${ru(fam.maxD_primaries, 4)}** | **${ru(fam.maxD_fragmentation, 4)}** |`, '');
md.push(`Однородная оболочка 16 г/см² (первичные, та же таблица): D = ${ru(fam.uniform16D_primaries, 4)} мГр/сут. Членов семейства с D ≥ 0,458: ${fam.nAtOrAboveMeasured} из 20.`, '');
md.push('## Прогноз и вердикт', '');
md.push('Прогноз П2 (пререг): max D по 2 × 4000 выборкам части А < 0,458 мГр/сут **и** max D по 20 расчётам части Б < 0,458 мГр/сут. Опровергается одной выборкой или одним членом семейства с D ≥ 0,458.', '');
md.push(`Наибольшее D в части А — ${ru(mcMax, 4)} мГр/сут (${ru((100 * mcMax) / r.measuredD, 1)} % измеренного), в части Б — ${ru(famMax, 4)} мГр/сут (${ru((100 * famMax) / r.measuredD, 1)} %).`, '');
if (quick) md.push(`Быстрый прогон: формально условие ${p2Holds ? 'выполнено' : 'не выполнено'}, но **вердикт не выносится** (N = 200).`);
else
  md.push(p2Holds
    ? '**Прогноз П2 подтверждён:** ни одна выборка входов и ни один член семейства толщин не дают D ≥ 0,458 мГр/сут. Разрыв по поглощённой дозе не объясняется неточностью входов или упрощённой геометрией.'
    : `**Прогноз П2 опровергнут:** ${r.nAtOrAboveMeasured} выборок части А и ${fam.nAtOrAboveMeasured} членов семейства дают D ≥ 0,458 мГр/сут. Результат записан как есть.`);
md.push('', 'Числа — в [`results.json`](results.json).', '');
writeFileSync(join(outDir, 'RESULTS.md'), md.join('\n'));

console.log(`central D ${r.centralD.toFixed(4)}; MC max D corr ${r.maxD.correlated.toFixed(4)} ind ${r.maxD.independent.toFixed(4)}; p95 corr ${r.p95D.correlated.toFixed(4)} ind ${r.p95D.independent.toFixed(4)}; n>=0.458: ${r.nAtOrAboveMeasured}`);
console.log(`family max D primaries ${fam.maxD_primaries.toFixed(4)} fragmentation ${fam.maxD_fragmentation.toFixed(4)}; uniform16 ${fam.uniform16D_primaries.toFixed(4)}; P2 ${quick ? '(quick, no verdict) ' : ''}${p2Holds ? 'holds' : 'FALSIFIED'}; ${seconds.toFixed(0)} s`);
console.log(`written: ${relative(process.cwd(), jsonPath) || jsonPath}, RESULTS.md`);

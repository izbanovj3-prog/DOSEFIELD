/**
 * 04_sobol — global sensitivity (Sobol indices) at the MSL/RAD point (prereg/04_sobol.md).
 *
 *   npx tsx scripts/sobol_rad.ts [--out <dir>] [--quick]
 *   --out takes a directory (a path ending in .json is rejected). Default: evidence/daryn/<id>/ for a full run, runs/<UTC>_<id>_quick/ with --quick.
 *
 * First the Ishigami gate (analytic indices within ±0.02); if it fails the main run is not done
 * and the script exits with code 1. Official run: N = 2048, seed 20261207, bootstrap 1000 × seed
 * 20261208 (6·N = 12 288 engine calls, ≈ 3–4 min). --quick: N = 256, smoke test only.
 * Writes <dir>/results.json and <dir>/RESULTS.md (default dir evidence/daryn/04_sobol/).
 * Changes no number.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { startRun, finishRun, writeEvidence, preregCommitOf, REPO_ROOT } from '../src/validation/experimentLog.js';
import {
  ishigamiGate,
  runSobolRad,
  ISHIGAMI_ANALYTIC,
  SOBOL_INPUTS,
  SOBOL_OUTPUTS,
  type FluxScenario,
  type SobolRadScenario,
} from '../src/validation/sobol.js';
import { buildRadMcConfig } from '../src/validation/mcDeficit.js';

const ID = '04_sobol';
const SEED = 20261207;
const BOOT_SEED = 20261208;
const N_BOOT = 1000;
const ISHIGAMI_N = 65536;
/** flux scenario of the unprefixed summary keys; both scenarios are also stored with a prefix */
const MAIN_SCENARIO: FluxScenario = 'correlated';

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
const N = quick ? 256 : 2048;
const preregCommit = preregCommitOf(ID);

// ---- method gate (prereg/04: "if it fails, the main run is not done") ----
const gate = ishigamiGate(ISHIGAMI_N, SEED, 0.02);
console.log(`Ishigami gate (N ${ISHIGAMI_N}, seed ${SEED}): S ${gate.S.map((x) => x.toFixed(4)).join(' ')}  ST ${gate.ST.map((x) => x.toFixed(4)).join(' ')}  max |err| ${gate.maxAbsErr.toFixed(4)} → ${gate.passed ? 'passed' : 'FAILED'}`);
if (!gate.passed) {
  console.error('Ishigami check failed: the main Sobol run is not done (prereg/04). Find the error first.');
  process.exit(1);
}

const cfg = buildRadMcConfig(SEED, N);
const run = startRun(
  ID,
  {
    N, seed: SEED, bootSeed: BOOT_SEED, nBoot: N_BOOT, quick, perDecade: 100,
    distributions: { sigmaTissue: cfg.sigmaTissue, sigmaShield: cfg.sigmaShield, W: cfg.W, t: cfg.t, fluxSigma: cfg.fluxSigma },
    estimators: 'S: Saltelli 2010; ST: Jansen 1999; V: variance of concatenated fA, fB; CI: row bootstrap, percentile',
    ishigami: { N: ISHIGAMI_N, seed: SEED, tol: 0.02 },
  },
  { seed: SEED },
);
const t0 = Date.now();
let lastLog = 0;
const r = runSobolRad({
  N, seed: SEED, bootSeed: BOOT_SEED, nBoot: N_BOOT,
  onProgress: (done, total) => {
    if (Date.now() - lastLog > 30000) {
      lastLog = Date.now();
      console.log(`  ${done}/${total} engine calls, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    }
  },
});
const seconds = (Date.now() - t0) / 1000;

const rankST = (sc: SobolRadScenario) =>
  SOBOL_INPUTS.map((name, i) => ({ name, st: sc.ST.H[i]! })).sort((a, b) => b.st - a.st);
const verdictParts = (sc: SobolRadScenario) => {
  const rank = rankST(sc);
  const fluxST = sc.ST.H[SOBOL_INPUTS.indexOf('flux')]!;
  return {
    top: rank[0]!.name,
    second: rank[1]!.name,
    topIsFlux: rank[0]!.name === 'flux',
    fluxSTabove07: fluxST > 0.7,
    secondIsTissue: rank[1]!.name === 'tissue',
    sumSwithin: Math.abs(sc.sumS.H - 1) <= 0.1,
    fluxST,
  };
};
const parts = { correlated: verdictParts(r.scenarios.correlated), independent: verdictParts(r.scenarios.independent) };
const notFalsified = parts.correlated.topIsFlux && parts.independent.topIsFlux;
const allParts = (['correlated', 'independent'] as const).every((s) => parts[s].topIsFlux && parts[s].fluxSTabove07 && parts[s].secondIsTissue && parts[s].sumSwithin);

const summary: Record<string, number | string | boolean> = {
  N, seed: SEED, bootSeed: BOOT_SEED, nBoot: N_BOOT, quick,
  fluxScenario: MAIN_SCENARIO,
  ishigamiCheckPassed: gate.passed,
  ishigami_N: ISHIGAMI_N,
  ishigami_maxAbsErr: gate.maxAbsErr,
  topInputH: parts[MAIN_SCENARIO].top,
  topInputH_correlated: parts.correlated.top,
  topInputH_independent: parts.independent.top,
  secondInputH_correlated: parts.correlated.second,
  secondInputH_independent: parts.independent.second,
  predictionNotFalsified: notFalsified,
  predictionAllPartsHold: allParts,
  engineCalls: r.engineCalls,
  seconds,
};
gate.S.forEach((v, i) => (summary[`ishigami_S${i + 1}`] = v));
gate.ST.forEach((v, i) => (summary[`ishigami_ST${i + 1}`] = v));
const put = (prefix: string, sc: SobolRadScenario) => {
  for (const out of SOBOL_OUTPUTS) {
    SOBOL_INPUTS.forEach((inp, i) => {
      summary[`${prefix}${out}_S_${inp}`] = sc.S[out][i]!;
      summary[`${prefix}${out}_S_${inp}_lo`] = sc.S_ci[out][i]![0];
      summary[`${prefix}${out}_S_${inp}_hi`] = sc.S_ci[out][i]![1];
      summary[`${prefix}${out}_ST_${inp}`] = sc.ST[out][i]!;
      summary[`${prefix}${out}_ST_${inp}_lo`] = sc.ST_ci[out][i]![0];
      summary[`${prefix}${out}_ST_${inp}_hi`] = sc.ST_ci[out][i]![1];
    });
    summary[`${prefix}${out}_sumS`] = sc.sumS[out];
    summary[`${prefix}${out}_mean`] = sc.mean[out];
    summary[`${prefix}${out}_variance`] = sc.variance[out];
  }
};
put('', r.scenarios[MAIN_SCENARIO]);
put('correlated_', r.scenarios.correlated);
put('independent_', r.scenarios.independent);

const rows: Array<Record<string, number | string>> = [];
for (const scen of ['correlated', 'independent'] as const)
  for (const out of SOBOL_OUTPUTS)
    SOBOL_INPUTS.forEach((inp, i) => {
      const sc = r.scenarios[scen];
      rows.push({ fluxScenario: scen, output: out, input: inp, S: sc.S[out][i]!, S_lo: sc.S_ci[out][i]![0], S_hi: sc.S_ci[out][i]![1], ST: sc.ST[out][i]!, ST_lo: sc.ST_ci[out][i]![0], ST_hi: sc.ST_ci[out][i]![1] });
    });
const result = finishRun(run, {
  id: ID,
  preregCommit,
  summary,
  tables: {
    indices: rows,
    ishigami: [0, 1, 2].map((i) => ({ input: `x${i + 1}`, S: gate.S[i]!, S_analytic: ISHIGAMI_ANALYTIC.S[i]!, ST: gate.ST[i]!, ST_analytic: ISHIGAMI_ANALYTIC.ST[i]! })),
  },
});
mkdirSync(outDir, { recursive: true });
const jsonPath = writeEvidence(result, REPO_ROOT, join(outDir, 'results.json'));

const IN_RU: Record<string, string> = { flux: 'поток ГКЛ', tissue: 'S ткани', shield: 'S защиты', W: 'W', t: 't' };
const OUT_RU: Record<string, string> = { H: 'H (эквивалентная доза)', D: 'D (поглощённая доза)', Q: '⟨Q⟩' };
const SC_RU: Record<string, string> = { correlated: 'поток коррелирован', independent: 'поток независим' };
const ci = (x: [number, number]) => `[${ru(x[0], 3)}; ${ru(x[1], 3)}]`;
const md: string[] = [];
md.push('# 04 · Индексы Соболя в точке MSL/RAD — результаты', '');
if (quick) md.push(`> **Быстрый прогон (\`--quick\`, N = ${N}): дымовой тест, НЕ официальный результат.**`, '');
md.push(`Сгенерировано \`scripts/sobol_rad.ts${quick ? ' --quick' : ''}\`. Пререгистрация: [\`prereg/04_sobol.md\`](../../../prereg/04_sobol.md), коммит \`${preregCommit}\`.`);
md.push(`Код: коммит \`${result.manifest.gitSha}\`${result.manifest.dirty ? ' (рабочее дерево с незакоммиченными изменениями)' : ''}; Node ${result.manifest.node}; ${result.manifest.startedUtc}; время счёта ${ru(seconds, 0)} с.`, '');
md.push('## Что сделано', '');
md.push(`Схема Сальтелли на единичном гиперкубе: матрицы A и B по N = ${N} строк (mulberry32, seed ${SEED}), матрицы AB_i для пяти групп входов — поток, S ткани, S защиты, W, t. ` +
  'Переход к распределениям `evidence/uq_mc/ASSUMPTIONS.md` — через обратные функции распределения (нормаль, затем обрезка в 0; треугольное; W — линейно). ' +
  'Поток в коррелированном сценарии — одна нормаль, в независимом — девять нормалей групп, считаются одной группой. Физические столбцы общие для обоих сценариев, поток применяется точно через вклады ионов. ' +
  `Оценки: S_i — Saltelli (2010), S_Ti — Jansen (1999), V — дисперсия объединённых f_A и f_B; 95 % ДИ — бутстреп по строкам, ${N_BOOT} повторов, seed ${BOOT_SEED}. Вызовов движка: ${r.engineCalls}.`, '');
md.push('## Проверка метода: функция Ishigami', '');
md.push(`N = ${ISHIGAMI_N}, seed ${SEED}. Наибольшее отклонение от аналитических значений — ${ru(gate.maxAbsErr, 4)} (допуск 0,02): **${gate.passed ? 'проверка пройдена' : 'проверка не пройдена'}**.`, '');
md.push('| вход | S | S аналит. | S_T | S_T аналит. |');
md.push('|---|---|---|---|---|');
for (let i = 0; i < 3; i++) md.push(`| x${i + 1} | ${ru(gate.S[i]!, 4)} | ${ru(ISHIGAMI_ANALYTIC.S[i]!, 4)} | ${ru(gate.ST[i]!, 4)} | ${ru(ISHIGAMI_ANALYTIC.ST[i]!, 4)} |`);
md.push('');
for (const scen of ['correlated', 'independent'] as const) {
  const sc = r.scenarios[scen];
  md.push(`## Индексы, ${SC_RU[scen]}`, '');
  for (const out of SOBOL_OUTPUTS) {
    md.push(`**${OUT_RU[out]}** — ΣS_i = ${ru(sc.sumS[out], 3)}`, '');
    md.push('| вход | S_i | 95 % ДИ | S_Ti | 95 % ДИ |');
    md.push('|---|---|---|---|---|');
    SOBOL_INPUTS.forEach((inp, i) => md.push(`| ${IN_RU[inp]} | ${ru(sc.S[out][i]!, 3)} | ${ci(sc.S_ci[out][i]!)} | ${ru(sc.ST[out][i]!, 3)} | ${ci(sc.ST_ci[out][i]!)} |`));
    md.push('');
  }
}
md.push('## Прогноз и вердикт', '');
md.push('Прогноз (пререг): для H в обоих сценариях потока главный вход — поток (его S_T наибольший и > 0,7); второй по S_T — S ткани; ΣS_i для H в пределах 1,0 ± 0,1. ' +
  'Опровергается, если для H главным по S_T окажется не поток хотя бы в одном сценарии. Для D и ⟨Q⟩ прогноза нет (разведка).', '');
md.push('| сценарий | главный вход по S_T | S_T потока | > 0,7 | второй вход | ΣS_i (H) | в 1,0 ± 0,1 |');
md.push('|---|---|---|---|---|---|---|');
for (const scen of ['correlated', 'independent'] as const) {
  const p = parts[scen];
  md.push(`| ${SC_RU[scen]} | ${IN_RU[p.top]} | ${ru(p.fluxST, 3)} | ${p.fluxSTabove07 ? 'да' : 'нет'} | ${IN_RU[p.second]} | ${ru(r.scenarios[scen].sumS.H, 3)} | ${p.sumSwithin ? 'да' : 'нет'} |`);
}
md.push('');
const failedParts: string[] = [];
for (const scen of ['correlated', 'independent'] as const) {
  const p = parts[scen];
  if (!p.fluxSTabove07) failedParts.push(`S_T потока ≤ 0,7 (${SC_RU[scen]})`);
  if (!p.secondIsTissue) failedParts.push(`второй вход — ${IN_RU[p.second]}, а не S ткани (${SC_RU[scen]})`);
  if (!p.sumSwithin) {
    const iF = SOBOL_INPUTS.indexOf('flux');
    failedParts.push(`ΣS_i для H = ${ru(r.scenarios[scen].sumS.H, 3)} вне 1,0 ± 0,1 (${SC_RU[scen]}; 95 % ДИ S_i потока ${ci(r.scenarios[scen].S_ci.H[iF]!)} — оценка первого порядка по Saltelli 2010 при этом N неточна)`);
  }
}
const sub = allParts
  ? 'все части прогноза выполнены'
  : `критерий опровержения не сработал, но часть прогноза не выполнена: ${failedParts.join('; ')}`;
if (quick) md.push(`Быстрый прогон: главный вход для H — ${IN_RU[parts.correlated.top]} / ${IN_RU[parts.independent.top]}; **вердикт не выносится** (N = ${N}).`);
else
  md.push(notFalsified
    ? `**Прогноз подтверждён:** для H в обоих сценариях потока главный вход по S_T — поток ГКЛ; ${sub}.`
    : `**Прогноз опровергнут:** для H главным по S_T оказался не поток (коррелированный сценарий — ${IN_RU[parts.correlated.top]}, независимый — ${IN_RU[parts.independent.top]}).`);
md.push('', `Ключи \`summary\` без префикса относятся к сценарию «${SC_RU[MAIN_SCENARIO]}» (\`fluxScenario\`); оба сценария — с префиксами \`correlated_\` и \`independent_\`. Числа — в [\`results.json\`](results.json).`, '');
writeFileSync(join(outDir, 'RESULTS.md'), md.join('\n'));

for (const scen of ['correlated', 'independent'] as const) {
  const sc = r.scenarios[scen];
  console.log(`${scen}: H  S ${sc.S.H.map((x) => x.toFixed(3)).join(' ')} | ST ${sc.ST.H.map((x) => x.toFixed(3)).join(' ')} | sumS ${sc.sumS.H.toFixed(3)} (order ${SOBOL_INPUTS.join(',')})`);
  console.log(`${scen}: D  S ${sc.S.D.map((x) => x.toFixed(3)).join(' ')} | ST ${sc.ST.D.map((x) => x.toFixed(3)).join(' ')}`);
  console.log(`${scen}: Q  S ${sc.S.Q.map((x) => x.toFixed(3)).join(' ')} | ST ${sc.ST.Q.map((x) => x.toFixed(3)).join(' ')}`);
}
console.log(`prediction (top input for H is flux in both scenarios): ${quick ? '(quick, no verdict) ' : ''}${notFalsified ? 'CONFIRMED' : 'FALSIFIED'}; all parts ${allParts}; ${seconds.toFixed(0)} s`);
console.log(`written: ${relative(process.cwd(), jsonPath) || jsonPath}, RESULTS.md`);

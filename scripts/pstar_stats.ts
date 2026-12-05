/**
 * 01_pstar_stats — statistics of the deviation from NIST PSTAR (prereg/01_pstar_stats.md).
 *
 *   npx tsx scripts/pstar_stats.ts [--out <dir>]
 *   --out takes a directory (a path ending in .json is rejected). Default: evidence/daryn/<id>/ for a full run, runs/<UTC>_<id>_quick/ with --quick.
 *
 * Writes <dir>/results.json (AnalysisResult) and <dir>/RESULTS.md (Russian); default dir
 * evidence/daryn/01_pstar_stats/. Deterministic, about a second. Changes no number.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { startRun, finishRun, writeEvidence, preregCommitOf, REPO_ROOT } from '../src/validation/experimentLog.js';
import { computePstarStats } from '../src/validation/pstarStats.js';

const ID = '01_pstar_stats';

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

const { outDir } = parseArgs(process.argv.slice(2));
const preregCommit = preregCommitOf(ID);
const run = startRun(ID, { materials: 'PSTAR_DATASETS (5 shield materials)', lowRangeMeV: [1, 10], highRangeMeV: [10, 1000], regression: 'dev_pct = a + b ln(E/1 MeV)' });
const st = computePstarStats();
if (!st.control.matches) throw new Error(`control failed: analysis sees ${st.maxAbsPct_ge10} / ${st.maxAbsPct_all}, computeNistStoppingSummary ${st.control.maxSolidPct} / ${st.control.maxAllPct}`);

const summary: Record<string, number | string | boolean> = {
  maxAbsPct_ge10: st.maxAbsPct_ge10,
  maxAbsPct_all: st.maxAbsPct_all,
  maxEnergyMeV_ge10: st.maxEnergyMeV_ge10,
  maxMaterial_ge10: st.maxMaterial_ge10,
  maxEnergyMeV_all: st.maxEnergyMeV_all,
  maxMaterial_all: st.maxMaterial_all,
  slopeNegativeAll: st.slopeNegativeAll,
  controlMatches: st.control.matches,
  tCritical_0975_df8: st.tCritical,
};
for (const m of st.materials) {
  const k = m.material;
  Object.assign(summary, {
    [`${k}_slope`]: m.regression.slope,
    [`${k}_slopeSE`]: m.regression.slopeSE,
    [`${k}_slopeLo`]: m.regression.slopeCI95[0],
    [`${k}_slopeHi`]: m.regression.slopeCI95[1],
    [`${k}_intercept`]: m.regression.intercept,
    [`${k}_r2`]: m.regression.r2,
    [`${k}_slopeNegative`]: m.slopeNegative,
  });
  for (const r of ['lo', 'hi'] as const) {
    Object.assign(summary, {
      [`${k}_bias_${r}`]: m[r].bias,
      [`${k}_mae_${r}`]: m[r].mae,
      [`${k}_rmse_${r}`]: m[r].rmse,
      [`${k}_maxAbs_${r}`]: m[r].maxAbs,
      [`${k}_maxAbsEnergyMeV_${r}`]: m[r].maxAbsEnergyMeV,
    });
  }
}
const tables = {
  points: st.points.map((p) => ({ material: p.material, E_MeV: p.E_MeV, S_model: p.S_model, S_pstar: p.S_pstar, dev_pct: p.dev_pct })),
  materials: st.materials.map((m) => ({
    material: m.material,
    bias_lo: m.lo.bias, mae_lo: m.lo.mae, rmse_lo: m.lo.rmse, maxAbs_lo: m.lo.maxAbs, maxAbsE_lo: m.lo.maxAbsEnergyMeV,
    bias_hi: m.hi.bias, mae_hi: m.hi.mae, rmse_hi: m.hi.rmse, maxAbs_hi: m.hi.maxAbs, maxAbsE_hi: m.hi.maxAbsEnergyMeV,
    slope: m.regression.slope, slopeSE: m.regression.slopeSE, slopeLo: m.regression.slopeCI95[0], slopeHi: m.regression.slopeCI95[1],
    intercept: m.regression.intercept, r2: m.regression.r2,
  })),
};
const result = finishRun(run, { id: ID, preregCommit, summary, tables });
mkdirSync(outDir, { recursive: true });
const jsonPath = writeEvidence(result, REPO_ROOT, join(outDir, 'results.json'));

const NAME_RU: Record<string, string> = { aluminum: 'алюминий', water: 'вода', polyethylene: 'полиэтилен', hydrogen: 'водород (H₂)', methane: 'метан (CH₄)' };
const md: string[] = [];
md.push('# 01 · Статистика отклонений тормозной способности от NIST PSTAR — результаты', '');
md.push(`Сгенерировано \`scripts/pstar_stats.ts\`. Пререгистрация: [\`prereg/01_pstar_stats.md\`](../../../prereg/01_pstar_stats.md), коммит \`${preregCommit}\`.`);
md.push(`Код: коммит \`${result.manifest.gitSha}\`${result.manifest.dirty ? ' (рабочее дерево с незакоммиченными изменениями)' : ''}; Node ${result.manifest.node}; ${result.manifest.startedUtc}.`, '');
md.push('## Что сделано', '');
md.push('Для пяти материалов защиты (по 10 энергий PSTAR, 1–1000 МэВ) вычислено отклонение со знаком δ = (S_модель − S_PSTAR)/S_PSTAR × 100 %. ' +
  'По диапазонам «низкий» (1 ≤ E < 10 МэВ, 3 точки) и «высокий» (10 ≤ E ≤ 1000 МэВ, 7 точек) — bias, MAE, RMSE; по всем 10 точкам — регрессия δ = a + b·ln(E/1 МэВ), ' +
  `95 % ДИ наклона по Стьюденту с 8 степенями свободы (t = ${ru(st.tCritical, 3)}).`, '');
md.push('## Контроль', '');
md.push(`max |δ| при E ≥ 10 МэВ = ${ru(st.maxAbsPct_ge10, 3)} % (${NAME_RU[st.maxMaterial_ge10]}, ${st.maxEnergyMeV_ge10} МэВ); при всех E = ${ru(st.maxAbsPct_all, 3)} % ` +
  `(${NAME_RU[st.maxMaterial_all]}, ${st.maxEnergyMeV_all} МэВ). Совпадает с \`computeNistStoppingSummary()\` и с 1,554 / 4,026 % с точностью 0,001: **${st.control.matches ? 'да' : 'нет'}**.`, '');
md.push('## Отклонения по диапазонам, %', '');
md.push('| материал | bias 1–10 | MAE 1–10 | RMSE 1–10 | bias 10–1000 | MAE 10–1000 | RMSE 10–1000 | max \\|δ\\| 10–1000 (E, МэВ) |');
md.push('|---|---|---|---|---|---|---|---|');
for (const m of st.materials)
  md.push(`| ${NAME_RU[m.material]} | ${ru(m.lo.bias, 3)} | ${ru(m.lo.mae, 3)} | ${ru(m.lo.rmse, 3)} | ${ru(m.hi.bias, 3)} | ${ru(m.hi.mae, 3)} | ${ru(m.hi.rmse, 3)} | ${ru(m.hi.maxAbs, 3)} (${m.hi.maxAbsEnergyMeV}) |`);
md.push('', '## Зависимость от энергии: δ = a + b·ln(E / 1 МэВ)', '');
md.push('| материал | b, %/ln-ед. | SE(b) | 95 % ДИ b | R² | b < 0 и верхняя граница ДИ < 0 |');
md.push('|---|---|---|---|---|---|');
for (const m of st.materials)
  md.push(`| ${NAME_RU[m.material]} | ${ru(m.regression.slope, 4)} | ${ru(m.regression.slopeSE, 4)} | [${ru(m.regression.slopeCI95[0], 4)}; ${ru(m.regression.slopeCI95[1], 4)}] | ${ru(m.regression.r2, 3)} | ${m.slopeNegative ? 'да' : 'нет'} |`);
md.push('', '## Прогноз и вердикт', '');
md.push('Прогноз (пререг): у каждого из пяти материалов наклон b < 0, и верхняя граница его 95 % ДИ < 0. Опровергается, если хотя бы у одного материала b ≥ 0 или ДИ содержит 0.', '');
md.push(st.slopeNegativeAll
  ? '**Прогноз подтверждён:** у всех пяти материалов наклон отрицателен, и 95 % ДИ целиком ниже нуля — отклонение от PSTAR убывает с ростом энергии, как ожидается от опущенных поправок на оболочки, Баркаса и Блоха.'
  : `**Прогноз опровергнут:** условие не выполнено у материалов: ${st.materials.filter((m) => !m.slopeNegative).map((m) => NAME_RU[m.material]).join(', ')}.`);
md.push('', `Числа — в [\`results.json\`](results.json) (\`summary\`, таблицы \`points\` и \`materials\`).`, '');
writeFileSync(join(outDir, 'RESULTS.md'), md.join('\n'));

console.log(`max |dev| >=10 MeV ${st.maxAbsPct_ge10.toFixed(4)}%  all ${st.maxAbsPct_all.toFixed(4)}%  control ${st.control.matches}`);
for (const m of st.materials) console.log(`${m.material.padEnd(13)} b ${m.regression.slope.toFixed(4)} CI [${m.regression.slopeCI95.map((x) => x.toFixed(4)).join(', ')}] R2 ${m.regression.r2.toFixed(3)}`);
console.log(`prediction (all slopes < 0 with CI < 0): ${st.slopeNegativeAll ? 'CONFIRMED' : 'FALSIFIED'}`);
console.log(`written: ${relative(process.cwd(), jsonPath) || jsonPath}, RESULTS.md`);

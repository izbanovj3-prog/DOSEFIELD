/**
 * 06_deficit_budget — absorbed-dose deficit waterfall (prereg/06_deficit_budget.md).
 *
 *   npx tsx scripts/deficit_budget.ts [--out <dir>] [--mc <03 results.json>]
 *   --out takes a directory (a path ending in .json is rejected). Default: evidence/daryn/<id>/.
 *
 * Reads the already computed numbers AS COMMITTED IN HEAD (`git show HEAD:<path>`, not the working
 * tree) — evidence/paper1_results_0130722.json (model D, measured D, Köhler et al. 2015 neutrons) and
 * evidence/daryn/03_mc_deficit/results.json (p95 D, family max D, uniform 16 g/cm² D) — and
 * recomputes none of them. A quick 03 result, or one without uniform16D_primaries, is refused
 * (exit 1). `--mc <path>` replaces the committed 03 result for scratch/testing only: the output is
 * then marked not official (summary.mcSource = 'flag', official = false). Writes <dir>/results.json and <dir>/RESULTS.md (default dir
 * evidence/daryn/06_deficit_budget/). Instant. Changes no number.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { startRun, finishRun, writeEvidence, preregCommitOf, validateAnalysisResult, REPO_ROOT, type AnalysisResult } from '../src/validation/experimentLog.js';
import { buildDeficitBudget, type DeficitBudgetInputs } from '../src/validation/deficitBudget.js';

const ID = '06_deficit_budget';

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
const sha256 = (buf: string) => createHash('sha256').update(buf).digest('hex');
const git = (args: string[]) => execFileSync('git', args, { cwd: REPO_ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
const fail = (msg: string): never => {
  console.error(msg);
  process.exit(1);
};

const MC_REPO_PATH = 'evidence/daryn/03_mc_deficit/results.json';
const PAPER_REPO_PATH = 'evidence/paper1_results_0130722.json';
const { outDir, flags } = parseArgs(process.argv.slice(2));

/** A file as committed in HEAD (not the working tree), with the commit that last changed it. */
function readCommitted(path: string): { text: string; source: string; commit: string } {
  let text = '';
  try {
    text = git(['show', `HEAD:${path}`]);
  } catch {
    fail(`нет закоммиченного файла ${path} в HEAD: сначала закоммитьте официальный результат (или передайте --mc <путь> для неофициального прогона)`);
  }
  const commit = git(['log', '-1', '--format=%H', 'HEAD', '--', path]).trim();
  return { text, source: `HEAD:${path}`, commit };
}

// official input: the COMMITTED 03 result; --mc <path> only for scratch/testing (not official)
const mcSource: 'committed' | 'flag' = flags.mc ? 'flag' : 'committed';
const official = mcSource === 'committed';
const mcFile = flags.mc
  ? (() => {
      const p = resolve(flags.mc!);
      let text = '';
      try {
        text = readFileSync(p, 'utf8');
      } catch {
        fail(`не удалось прочитать --mc ${p}`);
      }
      return { text, source: p, commit: 'working-file' };
    })()
  : readCommitted(MC_REPO_PATH);
const paperFile = readCommitted(PAPER_REPO_PATH);

const mc = JSON.parse(mcFile.text) as AnalysisResult;
const mcErrors = validateAnalysisResult(mc);
if (mcErrors.length || mc.id !== '03_mc_deficit') fail(`${mcFile.source} — не результат 03_mc_deficit: ${mcErrors.join('; ') || `id = ${mc.id}`}`);
if (mc.summary.quick === true) fail(`${mcFile.source} — быстрый прогон анализа 03 (--quick): водопад строится только по полному прогону.`);
if (typeof mc.summary.uniform16D_primaries !== 'number') fail(`${mcFile.source}: в summary нет uniform16D_primaries (D однородной оболочки 16 г/см²) — водопад не строится.`);
const paper = JSON.parse(paperFile.text) as {
  rad: { model: { D: number } };
  radMeasured: { doseRate_mGy_day: number; doseRate_sigma: number };
  summary: { neutron_Kohler2015: { measured_uGy: number; extrapolated_uGy: number } };
};
const num = (k: string): number => {
  const v = mc.summary[k];
  if (typeof v !== 'number') return fail(`${mcFile.source}: в summary нет числа ${k}`);
  return v;
};

const inputs: DeficitBudgetInputs = {
  modelD: paper.rad.model.D,
  neutronMeasured: paper.summary.neutron_Kohler2015.measured_uGy / 1000,
  neutronExtrapolated: paper.summary.neutron_Kohler2015.extrapolated_uGy / 1000,
  p95D_correlated: num('p95D_mc_correlated'),
  p95D_independent: num('p95D_mc_independent'),
  familyMaxD_primaries: num('maxD_family_primaries'),
  uniform16D: num('uniform16D_primaries'),
  measuredD: paper.radMeasured.doseRate_mGy_day,
  measuredSigmaD: paper.radMeasured.doseRate_sigma,
};
// consistency of the two sources (the same engine call; must agree exactly)
const centralAgrees = num('centralD') === inputs.modelD && inputs.uniform16D === inputs.modelD && num('measuredD') === inputs.measuredD;

const preregCommit = preregCommitOf(ID);
const run = startRun(ID, {
  inputs,
  mcSource,
  official,
  sources: {
    [paperFile.source]: { sha256: sha256(paperFile.text), commit: paperFile.commit },
    [mcFile.source]: { sha256: sha256(mcFile.text), commit: mcFile.commit },
  },
  mcResult: { gitSha: mc.manifest.gitSha, dirty: mc.manifest.dirty, seed: mc.manifest.seed ?? null, n: mc.summary.n },
});
const b = buildDeficitBudget(inputs);

const summary: Record<string, number | string | boolean> = {
  model: b.model,
  neutronMeasured: b.neutronMeasured,
  neutronExtrapolated: b.neutronExtrapolated,
  mcP95Increment: b.mcP95Increment,
  mcP95Scenario: b.mcP95Scenario,
  geometryIncrement: b.geometryIncrement,
  explained: b.explained,
  residual: b.residual,
  measured: b.measured,
  measuredSigma: inputs.measuredSigmaD,
  deficit: b.deficit,
  residualShareOfDeficit: b.residualShareOfDeficit,
  explainedShareOfDeficit: b.explained / b.deficit,
  residualHolds: b.residualHolds,
  variantNeutronMeasured_residual: b.variantNeutronMeasured.residual,
  variantNeutronMeasured_residualShareOfDeficit: b.variantNeutronMeasured.residualShareOfDeficit,
  variantMeasuredMinus1Sigma_target: b.variantMeasuredMinus1Sigma.target,
  variantMeasuredMinus1Sigma_residual: b.variantMeasuredMinus1Sigma.residual,
  variantMeasuredMinus1Sigma_residualShareOfDeficit: b.variantMeasuredMinus1Sigma.residualShareOfDeficit,
  sourcesConsistent: centralAgrees,
  mcSource,
  official,
  mcInputQuick: false,
  mcInputN: typeof mc.summary.n === 'number' ? mc.summary.n : -1,
};
const result = finishRun(run, {
  id: ID,
  preregCommit,
  summary,
  tables: { waterfall: b.steps.map((s) => ({ step: s.key, value: s.value, cumulative: s.cumulative })) },
});
mkdirSync(outDir, { recursive: true });
const jsonPath = writeEvidence(result, REPO_ROOT, join(outDir, 'results.json'));

const STEP_RU: Record<string, string> = {
  model: '1. Модель (первичные, Al 16 г/см², W = 47,50)',
  neutrons: '2. + нейтроны (Köhler et al. 2015, экстраполяция 0,1–1000 МэВ)',
  inputs: `3. + неопределённость входов (p95 D анализа 03 − D модели, сценарий «${b.mcP95Scenario === 'correlated' ? 'поток коррелирован' : 'поток независим'}»)`,
  geometry: '4. + геометрия (max D семейства толщин, «первичные», − D оболочки 16 г/см²)',
  residual: '5. Остаток (метод исключения: вторичные заряженные частицы и фрагменты мишени, которые модель не переносит)',
};
const md: string[] = [];
md.push('# 06 · Водопад дефицита поглощённой дозы — результаты', '');
if (!official) md.push(`> **Не официально:** числа анализа 03 взяты из файла, переданного флагом \`--mc\` (${mcFile.source}), а не из закоммиченного \`${MC_REPO_PATH}\`. Вердикт по этому прогону не выносится.`, '');
md.push(`Сгенерировано \`scripts/deficit_budget.ts\`. Пререгистрация: [\`prereg/06_deficit_budget.md\`](../../../prereg/06_deficit_budget.md), коммит \`${preregCommit}\`.`);
md.push(`Код: коммит \`${result.manifest.gitSha}\`${result.manifest.dirty ? ' (рабочее дерево с незакоммиченными изменениями)' : ''}; Node ${result.manifest.node}; ${result.manifest.startedUtc}.`, '');
md.push(official ? '## Источники чисел (закоммиченные версии из HEAD; ничего не пересчитывается)' : '## Источники чисел (ничего не пересчитывается; 03 — из файла флага `--mc`)', '');
md.push(`- \`${paperFile.source}\` (коммит \`${paperFile.commit.slice(0, 7)}\`): D модели ${ru(inputs.modelD, 4)} мГр/сут; измерено ${ru(inputs.measuredD, 3)} ± ${ru(inputs.measuredSigmaD, 3)} мГр/сут; нейтроны ${ru(inputs.neutronMeasured, 4)} (измерено, 12–436 МэВ) и ${ru(inputs.neutronExtrapolated, 4)} мГр/сут (экстраполяция).`);
md.push(`- \`${mcFile.source}\`${official ? ` (коммит \`${mcFile.commit.slice(0, 7)}\`)` : ' (**не официально**, флаг `--mc`)'}; прогон на коде \`${mc.manifest.gitSha.slice(0, 7)}\`, N = ${String(mc.summary.n)}): p95 D ${ru(inputs.p95D_correlated, 4)} (поток коррелирован) / ${ru(inputs.p95D_independent, 4)} (независим); max D семейства («первичные») ${ru(inputs.familyMaxD_primaries, 4)}; D оболочки 16 г/см² ${ru(inputs.uniform16D, 4)}.`);
md.push(`- Центральное D в обоих файлах совпадает точно: ${centralAgrees ? 'да' : '**нет**'}.`, '');
md.push('## Водопад, мГр/сут', '');
md.push('| ступень | вклад | нарастающий итог |');
md.push('|---|---|---|');
for (const s of b.steps) md.push(`| ${STEP_RU[s.key]} | ${s.key === 'model' ? ru(s.value, 4) : (s.value >= 0 ? '+' : '') + ru(s.value, 4)} | ${ru(s.cumulative, 4)} |`);
md.push('');
md.push(`Дефицит (измерено − модель) = ${ru(b.deficit, 4)} мГр/сут. Ступени 2–4 вместе закрывают ${ru(b.explained, 4)} мГр/сут = ${ru((100 * b.explained) / b.deficit, 1)} % дефицита; ` +
  `остаток ${ru(b.residual, 4)} мГр/сут = **${ru(100 * b.residualShareOfDeficit, 1)} % дефицита**. Надбавки 3 и 4 сложены как независимые, хотя оба края одновременно недостижимы, — это сознательно завышает объяснённую часть.`, '');
md.push('## Варианты (без вердикта)', '');
md.push('| вариант | цель, мГр/сут | объяснено ступенями 2–4 | остаток | доля остатка в дефиците |');
md.push('|---|---|---|---|---|');
md.push(`| основной (нейтроны 0,006) | ${ru(b.measured, 3)} | ${ru(b.explained, 4)} | ${ru(b.residual, 4)} | ${ru(100 * b.residualShareOfDeficit, 1)} % |`);
md.push(`| нейтроны измеренные (0,0038) | ${ru(b.variantNeutronMeasured.target, 3)} | ${ru(b.variantNeutronMeasured.explained, 4)} | ${ru(b.variantNeutronMeasured.residual, 4)} | ${ru(100 * b.variantNeutronMeasured.residualShareOfDeficit, 1)} % |`);
md.push(`| измерение − 1σ | ${ru(b.variantMeasuredMinus1Sigma.target, 3)} | ${ru(b.variantMeasuredMinus1Sigma.explained, 4)} | ${ru(b.variantMeasuredMinus1Sigma.residual, 4)} | ${ru(100 * b.variantMeasuredMinus1Sigma.residualShareOfDeficit, 1)} % |`, '');
md.push('## Прогноз и вердикт', '');
md.push('Прогноз (пререг): остаток > 50 % дефицита (0,458 − D модели). Опровергается, если ступени 2–4 вместе закрывают ≥ 50 % дефицита.', '');
if (!official) md.push(`Входы анализа 03 не из закоммиченного файла: формально остаток ${ru(100 * b.residualShareOfDeficit, 1)} % дефицита, **вердикт не выносится**.`);
else
  md.push(b.residualHolds
    ? `**Прогноз подтверждён:** даже при щедрых верхних оценках нейтроны, неопределённость входов и геометрия закрывают лишь ${ru((100 * b.explained) / b.deficit, 1)} % дефицита; остаток ${ru(100 * b.residualShareOfDeficit, 1)} % по методу исключения приписывается непереносимым вторичным заряженным частицам и фрагментам мишени.`
    : `**Прогноз опровергнут:** ступени 2–4 закрывают ${ru((100 * b.explained) / b.deficit, 1)} % дефицита (≥ 50 %). Результат записан как есть.`);
md.push('', 'Ни одна ступень не становится поправкой к модели: водопад — бюджет, а не расчёт вторичных частиц. Числа — в [`results.json`](results.json).', '');
writeFileSync(join(outDir, 'RESULTS.md'), md.join('\n'));

for (const s of b.steps) console.log(`${s.key.padEnd(9)} ${s.value.toFixed(4)}  cum ${s.cumulative.toFixed(4)}`);
console.log(`deficit ${b.deficit.toFixed(4)}; explained ${b.explained.toFixed(4)}; residual share ${(100 * b.residualShareOfDeficit).toFixed(1)}% → ${official ? '' : '(--mc input, not official) '}${b.residualHolds ? 'prediction holds' : 'FALSIFIED'}; sources consistent ${centralAgrees}`);
console.log(`written: ${relative(process.cwd(), jsonPath) || jsonPath}, RESULTS.md`);

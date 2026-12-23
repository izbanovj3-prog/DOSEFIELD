/**
 * Hypotheses H0 and P1–P3 and their verdicts (ARCHITECTURE.md §4).
 *
 * Official verdicts are read from COMMITTED result files (the HEAD version). Every verdict read from
 * a file is gated: it is 'no-data' (with the reason) unless
 *   - `checkPreregistrations` passes for its pre-registration (and prereg/ holds no stray files),
 *   - the file passes `validateAnalysisResult`, is not a quick run and was made with exactly the
 *     pre-registered N, seed, thicknesses / scenario / threshold (P1) or N, seed, family (P2),
 *   - for P1–P3 alike: the file names the commit that created its pre-registration, comes from a
 *     clean tree (manifest.dirty = false), lists its data hashes (schema) and has summary.quick = false;
 *   - P3: the D-ratio bounds, if stored, are the pre-registered [0.50; 0.70], and wSource is given;
 *   - the stored boolean (p1Holds / p2Holds / p3Holds, and qChecked for P3) equals the one
 *     recomputed here from the stored numbers ('inconsistent' otherwise).
 *   P1 ← evidence/daryn/02_ranking_robustness/results.json
 *   P2 ← evidence/daryn/03_mc_deficit/results.json
 *   P3 ← evidence/daryn/08_second_measurement/results.json
 *   H0 ← evidence/paper1_results_0130722.json (frozen headline numbers; post-hoc, not a prediction)
 * The gate lives inside each compute(), so calling a Hypothesis directly cannot bypass it.
 * A missing file gives 'no-data'. `quick` recomputes P1 and P2 at small N without writing anything
 * (a CI smoke test, never a verdict). `source: 'worktree'` reads uncommitted files instead of HEAD
 * (a draft view; the CLI never writes it). Texts shown to people are in Russian.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RAD_CRUISE } from '../../data/rad/zeitlin2013.js';
import { preregCommitOf, ru, validateAnalysisResult } from './experimentLog.js';
import { checkPreregistrations } from './preregistration.js';
import { minPreserved, p1HoldsFrom, RANKING_PREREG, runRankingRobustness } from './rankingRobustness.js';
import { p2HoldsFrom, runMcDeficit } from './mcDeficit.js';
import { evaluateBenchmark, P3_D_RATIO_RANGE, p3AddendumRules, p3Summary, type Benchmark, type EvaluateOptions } from './benchmarks/index.js';
import type { DayRange } from './monitorW.js';

export type Verdict = 'confirmed' | 'falsified' | 'no-data';
export interface HypothesisOutcome {
  verdict: Verdict;
  value: string;
  details: Record<string, number | string | boolean>;
}
export interface HypothesisContext {
  repoRoot: string;
  quick: boolean;
  /** where official result files are read from; default 'head' (committed versions) */
  source?: 'head' | 'worktree';
}
export interface Hypothesis {
  id: 'H0' | 'P1' | 'P2' | 'P3';
  statement: string;
  prediction: string;
  falsifiedIf: string;
  posthoc: boolean;
  preregFile: string | null;
  compute(ctx: HypothesisContext): HypothesisOutcome;
}

export const VERDICT_RU: Record<Verdict, string> = {
  confirmed: 'подтверждена',
  falsified: 'опровергнута',
  'no-data': 'нет данных',
};

/** Seeds and quick sizes (quick = smoke test only; the official N and seeds are in the preregs). */
export const QUICK_RANKING_N = 50;
export const QUICK_MC_N = 200;
export const MC_DEFICIT_SEED = 20261206; // prereg/03_mc_deficit.md
export const MEASURED_D_MGY_DAY = RAD_CRUISE.doseRate_mGy_day; // 0.458, prereg/03
export const P1_THRESHOLD = 0.95; // prereg/02

/** Values fixed by the pre-registrations; an official result must have been made with exactly these. */
export const PREREG_02 = { n: 1000, seed: 20261205, thicknesses: [5, 10, 20, 30, 40], verdictScenario: 'independent', threshold: 0.95 } as const;
export const PREREG_03 = { n: 4000, seed: 20261206, measuredD: 0.458 } as const;
/** prereg/08: D_model / D_meas ∈ [0.50; 0.70] (the same constant evaluateBenchmark uses). */
export const PREREG_08 = { dRatio: P3_D_RATIO_RANGE } as const;
const FLUX = ['correlated', 'independent'] as const;

const PAPER1_FROZEN = 'evidence/paper1_results_0130722.json';
const RESULTS = {
  P1: 'evidence/daryn/02_ranking_robustness/results.json',
  P2: 'evidence/daryn/03_mc_deficit/results.json',
  P3: 'evidence/daryn/08_second_measurement/results.json',
} as const;

/** Decimal comma for Russian prose (shared with the analysis CLIs). */
export { ru };

type Json = Record<string, unknown>;
type Loaded = { ok: true; json: Json } | { ok: false; reason: string };

/** Read a repo file as JSON from HEAD (default) or the working tree. */
function loadJson(ctx: HypothesisContext, relPath: string): Loaded {
  const abs = join(ctx.repoRoot, relPath);
  if ((ctx.source ?? 'head') === 'worktree') {
    if (!existsSync(abs)) return { ok: false, reason: `нет файла ${relPath}` };
    try {
      return { ok: true, json: JSON.parse(readFileSync(abs, 'utf8')) as Json };
    } catch {
      return { ok: false, reason: `${relPath} — не JSON` };
    }
  }
  let text: string;
  try {
    text = execFileSync('git', ['show', `HEAD:${relPath}`], { cwd: ctx.repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 });
  } catch {
    return { ok: false, reason: existsSync(abs) ? `${relPath} есть, но не закоммичен` : `нет файла ${relPath}` };
  }
  try {
    return { ok: true, json: JSON.parse(text) as Json };
  } catch {
    return { ok: false, reason: `${relPath} — не JSON` };
  }
}

const noData = (reason: string): HypothesisOutcome => ({ verdict: 'no-data', value: reason, details: {} });

function pickFlat(s: Record<string, unknown>, keys: string[]): Record<string, number | string | boolean> {
  const out: Record<string, number | string | boolean> = {};
  for (const k of keys) {
    const v = s[k];
    if ((typeof v === 'number' && Number.isFinite(v)) || typeof v === 'string' || typeof v === 'boolean') out[k] = v;
  }
  return out;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/**
 * The pre-registration check for this analysis id: a 'no-data' reason if it fails, else the commit
 * that created the pre-registration.
 */
function preregGate(ctx: HypothesisContext, id: string): { reason: string } | { preregCommit: string } {
  const r = checkPreregistrations(ctx.repoRoot);
  if (r.problems.length) return { reason: `проверка пререгов не пройдена: ${r.problems[0]}` };
  if (r.strayFiles.length) return { reason: `проверка пререгов не пройдена: посторонние файлы в prereg/ (${r.strayFiles.join(', ')})` };
  const item = r.items.find((i) => i.id === id);
  if (!item) return { reason: `проверка пререгов: нет пункта ${id}` };
  if (!item.ok) return { reason: `проверка пререга ${id} не пройдена: ${item.problems[0] ?? ''}` };
  const badAdd = r.addenda.find((a) => a.baseId === id && !a.ok);
  if (badAdd) return { reason: `проверка аддендума ${badAdd.id} не пройдена: ${badAdd.problems[0] ?? ''}` };
  if (!item.preregCommit) return { reason: `проверка пререгов: не найден коммит пререга ${id}` };
  return { preregCommit: item.preregCommit };
}

/**
 * Shared checks of an official result file (P1, P2, P3); returns the summary or a 'no-data' reason:
 * the pre-registration check passes; the file exists (in HEAD, or in the working tree for a draft),
 * passes the AnalysisResult schema (data hashes listed, …), has the right id, names the commit that
 * created its pre-registration, comes from a clean tree (manifest.dirty = false) and is not a
 * quick run (summary.quick must be exactly false). For a committed file `checkPreregistrations`
 * checks the preregCommit and the clean tree too; repeating them here also covers the draft view.
 */
function officialSummary(ctx: HypothesisContext, rel: string, id: string): { s: Record<string, unknown>; json: Json } | { reason: string } {
  const gate = preregGate(ctx, id);
  if ('reason' in gate) return gate;
  const l = loadJson(ctx, rel);
  if (!l.ok) return { reason: l.reason };
  const errs = validateAnalysisResult(l.json);
  if (errs.length) return { reason: `${rel} не проходит схему результата: ${errs[0]}` };
  if (l.json.id !== id) return { reason: `${rel}: id = «${String(l.json.id)}», ожидался «${id}»` };
  if (l.json.preregCommit !== gate.preregCommit) {
    return { reason: `${rel}: preregCommit ${String(l.json.preregCommit).slice(0, 7)} не равен коммиту, создавшему пререг (${gate.preregCommit.slice(0, 7)})` };
  }
  const manifest = l.json.manifest as Json;
  if (manifest.dirty !== false) return { reason: `${rel} — прогон на рабочем дереве с незакоммиченными изменениями (manifest.dirty ≠ false)` };
  const s = l.json.summary as Record<string, unknown>;
  const inputs = (manifest.inputs ?? {}) as Json;
  if (s.quick !== false || inputs.quick === true) return { reason: `${rel} — не официальный прогон (quick или без summary.quick = false)` };
  return { s, json: l.json };
}

const sameList = (a: unknown, b: readonly number[]): boolean => Array.isArray(a) && a.length === b.length && a.every((v, i) => v === b[i]);

/** Russian names of the shield materials (JSON keys and summary values stay English). */
export const MATERIAL_RU: Record<string, string> = {
  hydrogen: 'водород',
  methane: 'метан',
  polyethylene: 'полиэтилен',
  water: 'вода',
  aluminum: 'алюминий',
};
/** 'polyethylene<water' → 'полиэтилен < вода'; an unknown name is kept as is. */
export function pairRu(pair: string): string {
  return pair.split('<').map((m) => MATERIAL_RU[m.trim()] ?? m.trim()).join(' < ');
}

// ---------------------------------------------------------------------------------------------
// P1 — ranking robustness

function computeP1(ctx: HypothesisContext): HypothesisOutcome {
  if (ctx.quick) {
    const cfg = { ...RANKING_PREREG, n: QUICK_RANKING_N };
    const r = runRankingRobustness(cfg);
    const holds = p1HoldsFrom(r, P1_THRESHOLD);
    const ind = minPreserved(r, 'independent');
    const com = minPreserved(r, 'common');
    const details: Record<string, number | string | boolean> = {
      quick: true, n: cfg.n, seed: cfg.seed, p1Holds: holds,
      minPreservedFraction_independent: ind.value, worstT_independent: ind.t, worstFlux_independent: ind.flux,
      minPreservedFraction_common: com.value,
    };
    const value = `quick N = ${cfg.n}: мин. доля ${ru(ind.value, 3)} (независимый S защиты, t = ${ind.t} г/см², поток ` +
      `${ind.flux === 'correlated' ? 'коррелированный' : 'независимый'}); общий S защиты: ${ru(com.value, 3)}`;
    return { verdict: holds ? 'confirmed' : 'falsified', value, details };
  }
  const o = officialSummary(ctx, RESULTS.P1, '02_ranking_robustness');
  if ('reason' in o) return noData(o.reason);
  const { s, json } = o;
  const manifest = json.manifest as Json;
  const inputs = (manifest.inputs ?? {}) as Json;
  const P = PREREG_02;
  const off: string[] = [];
  if (s.n !== P.n) off.push(`N = ${String(s.n)} (пререг ${P.n})`);
  if (s.seed !== P.seed || manifest.seed !== P.seed) off.push(`seed = ${String(s.seed)}/${String(manifest.seed)} (пререг ${P.seed})`);
  if (!sameList(inputs.thicknesses, P.thicknesses)) off.push(`толщины ${JSON.stringify(inputs.thicknesses)} (пререг ${JSON.stringify(P.thicknesses)})`);
  if (s.verdictScenario !== P.verdictScenario) off.push(`сценарий вердикта «${String(s.verdictScenario)}» (пререг «${P.verdictScenario}»)`);
  if (s.threshold !== P.threshold) off.push(`порог ${String(s.threshold)} (пререг ${P.threshold})`);
  if (off.length) return noData(`${RESULTS.P1} сделан не по пререгу: ${off.join('; ')}`);
  if (typeof s.p1Holds !== 'boolean') return noData(`в ${RESULTS.P1} нет summary.p1Holds`);

  // Recompute the verdict from the stored fractions: independent shield-S scenario, every t, both flux scenarios.
  let min = Infinity;
  let worst = '';
  for (const t of P.thicknesses) {
    for (const f of FLUX) {
      const k = `preserved_independent_${f}_t${t}`;
      const v = num(s[k]);
      if (v === null || v < 0 || v > 1) return noData(`${RESULTS.P1}: нет или неверно summary.${k} — вердикт не пересчитать`);
      if (v < min) {
        min = v;
        worst = `t = ${t} г/см², поток ${f === 'correlated' ? 'коррелированный' : 'независимый'}`;
      }
    }
  }
  const holds = min >= P.threshold;
  const mi = num(s.minPreservedFraction_independent);
  if (holds !== s.p1Holds || (mi !== null && Math.abs(mi - min) > 1e-12)) {
    return noData(`inconsistent: в ${RESULTS.P1} p1Holds = ${String(s.p1Holds)}, minPreservedFraction_independent = ${String(mi)}, а по сохранённым долям мин. = ${min} → p1Holds = ${holds}`);
  }
  const details = pickFlat(s, ['n', 'seed', 'verdictScenario', 'threshold', 'p1Holds', 'minPreservedFraction_independent', 'minPreservedFraction_common', 'worstT_independent', 'worstPair_independent']);
  details.recomputedMin_independent = min;
  const mc = num(s.minPreservedFraction_common);
  const value = `мин. доля сохранённого ранжирования ${ru(min, 3)} (независимый S защиты, ${worst}` +
    (typeof s.worstPair_independent === 'string' ? `, пара ${pairRu(s.worstPair_independent)}` : '') + `) при пороге ${ru(P.threshold, 2)}` +
    (mc !== null ? `; общий S защиты: ${ru(mc, 3)}` : '');
  return { verdict: holds ? 'confirmed' : 'falsified', value, details };
}

// ---------------------------------------------------------------------------------------------
// P2 — measured absorbed dose unreachable

function computeP2(ctx: HypothesisContext): HypothesisOutcome {
  if (ctx.quick) {
    const r = runMcDeficit({ seed: MC_DEFICIT_SEED, n: QUICK_MC_N, includeFamily: true });
    const measured = r.measuredD;
    const maxMc = Math.max(r.maxD.correlated, r.maxD.independent);
    const fam = r.family;
    const maxFam = fam ? Math.max(fam.maxD_primaries, fam.maxD_fragmentation) : null;
    const holds = p2HoldsFrom(r);
    const details: Record<string, number | string | boolean> = {
      quick: true, n: QUICK_MC_N, seed: MC_DEFICIT_SEED, measuredD: measured,
      maxD_mc_correlated: r.maxD.correlated, maxD_mc_independent: r.maxD.independent, p2Holds: holds,
    };
    if (fam) Object.assign(details, { maxD_family_primaries: fam.maxD_primaries, maxD_family_fragmentation: fam.maxD_fragmentation });
    const value = `quick N = ${QUICK_MC_N}: max D (МК) ${ru(maxMc, 3)}` + (maxFam !== null ? `, max D (семейство) ${ru(maxFam, 3)}` : '') + ` против ${ru(measured, 3)} мГр/сут`;
    return { verdict: holds ? 'confirmed' : 'falsified', value, details };
  }
  const o = officialSummary(ctx, RESULTS.P2, '03_mc_deficit');
  if ('reason' in o) return noData(o.reason);
  const { s, json } = o;
  const manifest = json.manifest as Json;
  const mcConfig = (((manifest.inputs ?? {}) as Json).mcConfig ?? {}) as Json;
  const P = PREREG_03;
  const off: string[] = [];
  if (s.n !== P.n || (mcConfig.n !== undefined && mcConfig.n !== P.n)) off.push(`N = ${String(s.n)} на сценарий потока (пререг ${P.n})`);
  if (s.seed !== P.seed || manifest.seed !== P.seed) off.push(`seed = ${String(s.seed)}/${String(manifest.seed)} (пререг ${P.seed})`);
  if (s.measuredD !== P.measuredD) off.push(`measuredD = ${String(s.measuredD)} (пререг ${P.measuredD})`);
  const keys = ['maxD_mc_correlated', 'maxD_mc_independent', 'maxD_family_primaries', 'maxD_family_fragmentation'] as const;
  const vals = keys.map((k) => num(s[k]));
  if (vals[2] === null || vals[3] === null) off.push('нет части Б (семейство толщин, оба режима)');
  if (off.length) return noData(`${RESULTS.P2} сделан не по пререгу: ${off.join('; ')}`);
  if (vals.some((v) => v === null)) return noData(`${RESULTS.P2}: нет одного из ${keys.join(', ')} — вердикт не пересчитать`);
  if (typeof s.p2Holds !== 'boolean') return noData(`в ${RESULTS.P2} нет summary.p2Holds`);

  // Recompute: every maximum (MC both flux scenarios, family both modes) below the measured D.
  const [mcC, mcI, famP, famF] = vals as number[];
  const maxMc = Math.max(mcC!, mcI!);
  const maxFam = Math.max(famP!, famF!);
  const holds = maxMc < P.measuredD && maxFam < P.measuredD;
  const nMc = num(s.nAtOrAboveMeasured_mc);
  const nFam = num(s.nFamilyAtOrAboveMeasured);
  const countsAgree = (nMc === null || (nMc === 0) === (maxMc < P.measuredD)) && (nFam === null || (nFam === 0) === (maxFam < P.measuredD));
  if (holds !== s.p2Holds || !countsAgree) {
    return noData(`inconsistent: в ${RESULTS.P2} p2Holds = ${String(s.p2Holds)} (выборок ≥ измеренного: МК ${String(nMc)}, семейство ${String(nFam)}), а по сохранённым максимумам ${maxMc} / ${maxFam} против ${P.measuredD} → p2Holds = ${holds}`);
  }
  const details = pickFlat(s, ['n', 'seed', 'measuredD', 'p2Holds', 'maxD_mc_correlated', 'maxD_mc_independent', 'maxD_family_primaries', 'maxD_family_fragmentation', 'nAtOrAboveMeasured_mc', 'nFamilyAtOrAboveMeasured']);
  const value = `max D (МК входов) ${ru(maxMc, 3)}, max D (семейство толщин) ${ru(maxFam, 3)} против ${ru(P.measuredD, 3)} мГр/сут`;
  return { verdict: holds ? 'confirmed' : 'falsified', value, details };
}

// ---------------------------------------------------------------------------------------------
// P3 — second independent measurement (summary keys written by scripts/validate_benchmark.ts)

function computeP3(ctx: HypothesisContext): HypothesisOutcome {
  // Same official-run gate as P1/P2 (prereg check, schema with data hashes, id, preregCommit, clean tree, not quick).
  const o = officialSummary(ctx, RESULTS.P3, '08_second_measurement');
  if ('reason' in o) return noData(o.reason.startsWith('нет файла') ? `второго измерения пока нет (${o.reason})` : o.reason);
  const { s } = o;
  const P = PREREG_08;
  const off: string[] = [];
  if (s.dRatioLo !== undefined && s.dRatioLo !== P.dRatio[0]) off.push(`нижняя граница отношения D ${String(s.dRatioLo)} (пререг ${P.dRatio[0]})`);
  if (s.dRatioHi !== undefined && s.dRatioHi !== P.dRatio[1]) off.push(`верхняя граница отношения D ${String(s.dRatioHi)} (пререг ${P.dRatio[1]})`);
  if (s.wSource !== 'monitor' && s.wSource !== 'manual') off.push("нет summary.wSource ('monitor' | 'manual')");
  if (off.length) return noData(`${RESULTS.P3} сделан не по пререгу: ${off.join('; ')}`);
  if (typeof s.p3Holds !== 'boolean') return noData(`в ${RESULTS.P3} нет summary.p3Holds`);
  if (typeof s.qChecked !== 'boolean') return noData(`в ${RESULTS.P3} нет summary.qChecked`);
  const rD = num(s.ratioD);
  if (s.dChecked === false) return p3ByQOnly(ctx, o.json, s);
  if (rD === null || !(rD > 0)) return noData(`${RESULTS.P3}: нет или неверно summary.ratioD — вердикт не пересчитать`);
  for (const k of ['ratioQ', 'ratioH'] as const) {
    if (s[k] !== undefined && !((num(s[k]) ?? 0) > 0)) return noData(`${RESULTS.P3}: неверно summary.${k} — вердикт не пересчитать`);
  }

  // Recompute per prereg/08: D ratio in [0.50; 0.70] and ⟨Q⟩ ratio > 1; if the source gives no ⟨Q⟩
  // but gives H, ⟨Q⟩_meas = H/D, so the ⟨Q⟩ ratio is ratioH / ratioD; with neither only D is checked.
  const storedQ = num(s.ratioQ);
  const rH = num(s.ratioH);
  const qFromHD = storedQ === null && rH !== null;
  const rQ = storedQ ?? (rH !== null ? rH / rD : null);
  const dIn = rD >= P.dRatio[0] && rD <= P.dRatio[1];
  const holds = dIn && (rQ === null || rQ > 1);
  // The stored ratios must agree with the stored model and measured values they come from.
  const ratioOff: string[] = [];
  const agree = (ratio: number | null, model: unknown, measured: unknown, name: string): void => {
    const m = num(model);
    const x = num(measured);
    if (ratio === null || m === null || x === null || !(x > 0)) return;
    if (Math.abs(m / x - ratio) > 1e-12 * Math.abs(ratio)) ratioOff.push(`${name} = ${ratio}, а ${m} / ${x} = ${m / x}`);
  };
  agree(rD, s.modelD, s.measuredD, 'ratioD');
  agree(storedQ, s.modelQ, s.measuredQ, 'ratioQ');
  if (holds !== s.p3Holds || s.qChecked !== (rQ !== null) || ratioOff.length) {
    return noData(`inconsistent: в ${RESULTS.P3} p3Holds = ${String(s.p3Holds)}, qChecked = ${String(s.qChecked)}` +
      (ratioOff.length ? `, ${ratioOff.join('; ')}` : '') +
      `, а по сохранённым отношениям D ${rD}, ⟨Q⟩ ${rQ === null ? 'нет' : rQ} → p3Holds = ${holds}, qChecked = ${rQ !== null}`);
  }

  // prereg/08: W comes from the Oulu record over the measurement window and the SEP days are those the
  // source names. A W given by hand (e.g. a non-Oulu monitor calibrated on Oulu) or SEP days given by
  // a flag deviate from that rule: they give a verdict only under an addendum to prereg/08 committed
  // before the results (checkPreregistrations: ok and not post hoc).
  const deviations: string[] = [];
  if (s.wSource === 'manual' || s.wManual === true) deviations.push('W задан вручную, а не по записи монитора Оулу за окно');
  if (s.sepDaysSource === 'cli') deviations.push('дни SEP заданы флагом, а не в записи измерения');
  if (deviations.length && !addendumAllows(ctx, '08_second_measurement')) {
    return noData(`${RESULTS.P3}: ${deviations.join('; ')} — по prereg/08 так можно только с аддендумом ` +
      'prereg/08_second_measurement.addendum-<k>.md, закоммиченным до результатов');
  }

  // The stored numbers are recomputed from the inputs of the run (manifest.inputs: the measurement
  // records, W if given by hand, SEP days, energy grid) and must equal what evaluateBenchmark gives now.
  const re = recomputeP3(ctx, o.json);
  if ('reason' in re) return noData(re.reason);
  const details = pickFlat(s, ['benchmarkId', 'W', 't_gcm2', 'ratioD', 'ratioQ', 'ratioH', 'qChecked', 'p3Holds', 'wSource', 'wManual', 'sepDaysSource']);
  if (qFromHD && rQ !== null) details.recomputedRatioQ_fromHOverD = rQ;
  const parts: string[] = [`D_модель/D_изм = ${ru(rD, 2)}`];
  if (rQ !== null) parts.push(`⟨Q⟩_модель/⟨Q⟩_изм = ${ru(rQ, 2)}${qFromHD ? ' (⟨Q⟩_изм как H/D)' : ''}`);
  else parts.push('⟨Q⟩ источником не дан — проверена только часть про D');
  if (s.wManual === true || s.wSource === 'manual') parts.push('W задан вручную, не по записи монитора');
  if (s.sepDaysSource === 'cli') parts.push('дни SEP заданы флагом, а не в записи измерения');
  return { verdict: holds ? 'confirmed' : 'falsified', value: parts.join('; '), details };
}

/**
 * A result without a D ratio: only the rule q-only-refutes, switched on by an addendum committed
 * before the results, can produce it, and only as a refutation (⟨Q⟩ ratio ≤ 1).
 */
function p3ByQOnly(ctx: HypothesisContext, json: Json, s: Record<string, unknown>): HypothesisOutcome {
  const rQ = num(s.ratioQ);
  if (!p3AddendumRules(ctx.repoRoot).has('q-only-refutes')) return noData(`${RESULTS.P3}: нет отношения D, а правило q-only-refutes не включено аддендумом к prereg/08 до результатов`);
  if (s.ratioD !== undefined || rQ === null || !(rQ > 0 && rQ <= 1) || s.p3Holds !== false || s.qChecked !== true) return noData(`inconsistent: ${RESULTS.P3}: dChecked = false, но это не опровержение по ⟨Q⟩`);
  if (s.wSource !== 'monitor' || s.sepDaysSource === 'cli') return noData(`${RESULTS.P3}: вердикт только по ⟨Q⟩ возможен лишь при W по записи монитора и днях SEP из источника`);
  const re = recomputeP3(ctx, json);
  if ('reason' in re) return noData(re.reason);
  return {
    verdict: 'falsified',
    value: `⟨Q⟩_модель/⟨Q⟩_изм = ${ru(rQ, 2)} ≤ 1; D не проверялась (правило q-only-refutes из аддендума)`,
    details: pickFlat(s, ['benchmarkId', 'W', 't_gcm2', 'ratioQ', 'dChecked', 'qChecked', 'p3Holds', 'wSource', 'wManual', 'sepDaysSource']),
  };
}

/** An addendum to `baseId` exists, passes the check and was committed before the results. */
function addendumAllows(ctx: HypothesisContext, baseId: string): boolean {
  return checkPreregistrations(ctx.repoRoot).addenda.some((a) => a.baseId === baseId && a.ok && !a.posthoc);
}

/** summary keys of an 08 result that may be absent (only when the source gives no ⟨Q⟩ / H) */
const P3_OPTIONAL_KEYS = ['measuredQ', 'ratioQ', 'ratioH'] as const;

/**
 * Re-run evaluateBenchmark on the run's recorded inputs and compare with the stored summary: numbers
 * to 1e-9 (relative), everything else exactly; a key present on one side only is a mismatch.
 */
function recomputeP3(ctx: HypothesisContext, json: Json): { ok: true } | { reason: string } {
  const inputs = ((json.manifest as Json | undefined)?.inputs ?? {}) as Json;
  const records = inputs.records;
  if (!Array.isArray(records) || records.length === 0) {
    return { reason: `${RESULTS.P3}: в manifest.inputs нет записей измерения (records) — результат не пересчитать` };
  }
  const opts: EvaluateOptions = { repoRoot: ctx.repoRoot, perDecade: typeof inputs.perDecade === 'number' ? inputs.perDecade : 100 };
  try {
    opts.rules = p3AddendumRules(ctx.repoRoot);
  } catch (e) {
    return { reason: (e as Error).message };
  }
  if (inputs.W !== undefined && inputs.W !== null) {
    opts.W = Number(inputs.W);
    opts.wSource = typeof inputs.wSource === 'string' ? inputs.wSource : '';
  }
  if (Array.isArray(inputs.sepDays)) opts.sepDays = inputs.sepDays as DayRange[];
  let fresh: Record<string, unknown>;
  try {
    const ev = evaluateBenchmark(records as Benchmark[], opts);
    if (ev.status !== 'ok') return { reason: `inconsistent: ${RESULTS.P3} не пересчитывается по manifest.inputs: ${ev.reasons[0] ?? ev.verdictText}` };
    if (!ev.checkedByAuthor) return { reason: `${RESULTS.P3}: записи измерения в manifest.inputs не сверены автором (status ≠ checked-by-author)` };
    fresh = p3Summary(ev);
  } catch (e) {
    return { reason: `inconsistent: ${RESULTS.P3} не пересчитывается по manifest.inputs: ${(e as Error).message}` };
  }
  const stored = json.summary as Record<string, unknown>;
  const off: string[] = [];
  for (const k of new Set([...Object.keys(fresh), ...P3_OPTIONAL_KEYS])) {
    const a = stored[k];
    const b = fresh[k];
    const same = typeof a === 'number' && typeof b === 'number'
      ? Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b))
      : a === b;
    if (!same) off.push(`${k}: записано ${String(a)}, пересчёт ${String(b)}`);
  }
  if (off.length) return { reason: `inconsistent: ${RESULTS.P3} не совпадает с пересчётом по manifest.inputs (${off.slice(0, 3).join('; ')}${off.length > 3 ? '; …' : ''})` };
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------
// H0 — the post-hoc pattern of the published comparison

function computeH0(ctx: HypothesisContext): HypothesisOutcome {
  const l = loadJson(ctx, PAPER1_FROZEN);
  if (!l.ok) return noData(l.reason);
  const h = ((l.json.summary as Json | undefined)?.headline ?? null) as Json | null;
  const rD = num(h?.ratioD);
  const rH = num(h?.ratioH);
  const rQ = num(h?.ratioQ);
  if (rD === null || rH === null || rQ === null) return noData(`в ${PAPER1_FROZEN} нет summary.headline.{ratioD, ratioH, ratioQ}`);
  const holds = rD < rH && rH < 1 && 1 < rQ;
  return {
    verdict: holds ? 'confirmed' : 'falsified',
    value: `${ru(rD, 2)} < ${ru(rH, 2)} < 1 < ${ru(rQ, 2)}`,
    details: { ratioD: rD, ratioH: rH, ratioQ: rQ },
  };
}

// ---------------------------------------------------------------------------------------------

export const HYPOTHESES: Hypothesis[] = [
  {
    id: 'H0',
    statement: 'D/D_изм < H/H_изм < 1 < ⟨Q⟩/⟨Q⟩_изм',
    prediction: 'Апостериорная, не прогноз: закономерность замечена в уже опубликованном сравнении с MSL/RAD (W = 47,50, Al 16 г/см², режим «первичные»).',
    falsifiedIf: 'Нарушено хотя бы одно из неравенств в замороженных результатах evidence/paper1_results_0130722.json.',
    posthoc: true,
    preregFile: null,
    compute: computeH0,
  },
  {
    id: 'P1',
    statement: 'При равной поверхностной плотности защиты эквивалентная доза ранжируется H₂ < CH₄ < полиэтилен < вода < Al, и это ранжирование сохраняется при неточности входов модели в пределах их опубликованной неопределённости.',
    prediction: 'В сценарии вердикта (независимая погрешность S защиты по материалам) ранжирование сохраняется не менее чем в 95 % выборок при каждом t ∈ {5, 10, 20, 30, 40} г/см², в обоих сценариях потока.',
    falsifiedIf: 'При каком-либо t в каком-либо сценарии потока доля выборок с сохранённым ранжированием < 0,95 (независимый S защиты).',
    posthoc: false,
    preregFile: 'prereg/02_ranking_robustness.md',
    compute: computeP1,
  },
  {
    id: 'P2',
    statement: 'Разрыв по поглощённой дозе (модель 0,264 против измеренных 0,458 мГр/сут) — недостающая физика (непереносимые вторичные частицы), а не неточность входов и не упрощённая геометрия.',
    prediction: 'max D по 2 × 4000 выборкам Монте-Карло входов < 0,458 мГр/сут и max D по 20 расчётам семейства распределений толщин < 0,458 мГр/сут.',
    falsifiedIf: 'Хотя бы одна выборка или один член семейства с D ≥ 0,458 мГр/сут.',
    posthoc: false,
    preregFile: 'prereg/03_mc_deficit.md',
    compute: computeP2,
  },
  {
    id: 'P3',
    statement: 'Структура расхождения с MSL/RAD (D занижена, ⟨Q⟩ завышена) — свойство модели, а не одного измерения: на другом измерении в межпланетном пространстве она повторится.',
    prediction: 'D_модель / D_изм ∈ [0,50; 0,70] и ⟨Q⟩_модель / ⟨Q⟩_изм > 1.',
    falsifiedIf: 'Отношение D вне [0,50; 0,70] или отношение ⟨Q⟩ ≤ 1.',
    posthoc: false,
    preregFile: 'prereg/08_second_measurement.md',
    compute: computeP3,
  },
];

export function evaluateAll(ctx: HypothesisContext): Array<Hypothesis & { outcome: HypothesisOutcome }> {
  return HYPOTHESES.map((h) => ({ ...h, outcome: h.compute(ctx) }));
}

/** Full hash of the commit that created the hypothesis' pre-registration (null for H0 / uncommitted). */
export function preregCommitFor(h: Hypothesis, repoRoot: string): string | null {
  if (!h.preregFile) return null;
  const id = h.preregFile.replace(/^prereg\//, '').replace(/\.md$/, '');
  try {
    return preregCommitOf(id, repoRoot);
  } catch {
    return null;
  }
}

/**
 * Why writing `next` over the existing evidence/daryn/hypotheses.json (`existingText`, null if there
 * is none) would destroy an official verdict: every hypothesis that is 'confirmed' or 'falsified'
 * there and would become 'no-data' (including 'inconsistent:') or disappear. [] = safe to write.
 * A file that cannot be read as a list of verdicts also blocks (nothing can be compared).
 * The CLI refuses to write while this is non-empty, unless --force.
 */
export function overwriteBlockers(existingText: string | null, next: ReadonlyArray<{ id: string; verdict: Verdict; value: string }>): string[] {
  if (existingText === null) return [];
  let old: unknown;
  try {
    old = JSON.parse(existingText);
  } catch {
    return ['существующий hypotheses.json не читается как JSON'];
  }
  if (!Array.isArray(old)) return ['существующий hypotheses.json — не список гипотез'];
  const label = (id: string): string => id.replace(/^P/, 'П');
  const out: string[] = [];
  for (const o of old as Array<Record<string, unknown>>) {
    if (typeof o !== 'object' || o === null) continue;
    const id = String(o.id);
    if (o.verdict !== 'confirmed' && o.verdict !== 'falsified') continue;
    const was = VERDICT_RU[o.verdict];
    const n = next.find((h) => h.id === id);
    if (!n) out.push(`${label(id)}: было «${was}», в новом расчёте гипотезы нет`);
    else if (n.verdict === 'no-data') out.push(`${label(id)}: было «${was}», стало «${VERDICT_RU['no-data']}» — ${n.value}`);
  }
  return out;
}

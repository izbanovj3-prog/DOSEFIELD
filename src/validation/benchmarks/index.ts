/**
 * Second independent measurement (P3) — loading, schema check and model comparison
 * (ARCHITECTURE.md §6, prereg/08_second_measurement.md).
 *
 * The measurement itself is data/benchmarks/<id>.ts, written by a person from the primary source
 * (data/benchmarks/TEMPLATE.ts explains how). This module never guesses an input: if the record
 * lacks what prereg/08 needs (an Oulu record covering the window for W, an Al-equivalent areal
 * density, a dose in water/tissue), the evaluation is 'no-data' with the reasons spelled out.
 *
 * Model rules fixed by prereg/08: primaries-only mode (`computeShieldedDose`), aluminium, W from
 * the Oulu record over the measurement window via `wFromOuluCountsPerMinute` with only the SEP days
 * the source names masked; prediction D_model/D_meas ∈ [0.50, 0.70] and ⟨Q⟩_model/⟨Q⟩_meas > 1.
 *
 * Two further rules exist but are OFF unless an addendum to prereg/08, committed before any result,
 * names them in a line «Правила кода: …» (p3AddendumRules). Whether to use them is the author's decision.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Benchmark } from '../../../data/benchmarks/TEMPLATE.js';
import { computeShieldedDose } from '../../dose/shieldedDose.js';
import { REPO_ROOT, type SummaryValue } from '../experimentLog.js';
import { checkPreregistrations } from '../preregistration.js';
import { coversWindow, MIN_WINDOW_COVERAGE, parseMonitorCsv, parseUtc, windowCoverage, wForWindow, type DayRange, type MonitorRecord } from '../monitorW.js';

export type { Benchmark };

export const P3_D_RATIO_RANGE: readonly [number, number] = [0.5, 0.7];
/** W range of the model and the site (W_SOLAR_MIN … W_SOLAR_MAX); outside it no comparison is made. */
export const W_RANGE: readonly [number, number] = [0, 130];

/**
 * Optional rules of the comparison (research/overnight/A3_LIULIN_MO_VALIDATION.md, open points 2 and 6):
 *  - q-only-refutes: no usable D and a ⟨Q⟩ ratio ≤ 1 → refuted (by ⟨Q⟩), instead of «нет данных»;
 *  - q-needs-icrp60: ⟨Q⟩ (or H/D) counts only if the record says that the source uses ICRP-60 Q(L).
 */
export const P3_RULES = ['q-only-refutes', 'q-needs-icrp60'] as const;
export type P3Rule = (typeof P3_RULES)[number];

/** Rules switched on by addenda to prereg/08 that pass the order check and precede the results. */
export function p3AddendumRules(repoRoot: string = REPO_ROOT): ReadonlySet<P3Rule> {
  const out = new Set<P3Rule>();
  for (const a of checkPreregistrations(repoRoot).addenda) {
    if (a.baseId !== '08_second_measurement' || !a.ok || a.posthoc) continue;
    const line = /^Правила кода:(.*)$/m.exec(readFileSync(join(repoRoot, 'prereg', `${a.id}.md`), 'utf8'))?.[1] ?? '';
    for (const name of line.match(/[a-z0-9]+(?:-[a-z0-9]+)+/g) ?? []) {
      if (!(P3_RULES as readonly string[]).includes(name)) throw new Error(`${a.id}: неизвестное правило «${name}» (есть: ${P3_RULES.join(', ')})`);
      out.add(name as P3Rule);
    }
  }
  return out;
}

const ID_RE = /^[\p{L}\p{N}][\p{L}\p{N}_-]*$/u;

/** Reject ids that could address anything outside data/benchmarks/. */
export function assertBenchmarkId(id: string): void {
  if (typeof id !== 'string' || id.length === 0 || id.length > 100 || !ID_RE.test(id)) {
    throw new RangeError(`недопустимый id измерения «${id}»: только буквы, цифры, «_» и «-», без путей`);
  }
}

export function benchmarkPath(id: string, repoRoot: string = REPO_ROOT): string {
  assertBenchmarkId(id);
  return join(repoRoot, 'data', 'benchmarks', `${id}.ts`);
}

/**
 * Load data/benchmarks/<id>.ts (its default export) or null if there is no such file.
 * Throws on ids with path characters. `TEMPLATE` is not a measurement and gives null.
 */
export async function loadBenchmark(id: string, repoRoot: string = REPO_ROOT): Promise<Benchmark | Benchmark[] | null> {
  const p = benchmarkPath(id, repoRoot);
  if (id === 'TEMPLATE' || !existsSync(p)) return null;
  const mod = (await import(pathToFileURL(p).href)) as { default?: unknown };
  if (mod.default === undefined) throw new Error(`data/benchmarks/${id}.ts не делает export default`);
  return mod.default as Benchmark | Benchmark[];
}

const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function validateOne(x: unknown, where: string): string[] {
  const e: string[] = [];
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return [`${where}: не объект`];
  const b = x as Record<string, unknown>;
  for (const k of ['id', 'mission', 'detector', 'units', 'medium'] as const) {
    if (k === 'units' ? typeof b[k] !== 'string' : !isStr(b[k])) e.push(`${where}.${k}: нужна строка`);
  }
  if (isStr(b.id) && !ID_RE.test(b.id)) e.push(`${where}.id: только буквы, цифры, «_» и «-»`);
  const per = b.period as Record<string, unknown> | undefined;
  if (typeof per !== 'object' || per === null) e.push(`${where}.period: нужен объект {startUtc, endUtc}`);
  else {
    const a = isStr(per.startUtc) ? parseUtc(per.startUtc) : Number.NaN;
    const z = isStr(per.endUtc) ? parseUtc(per.endUtc) : Number.NaN;
    if (!Number.isFinite(a)) e.push(`${where}.period.startUtc: нужна дата UTC (ISO-8601)`);
    if (!Number.isFinite(z)) e.push(`${where}.period.endUtc: нужна дата UTC (ISO-8601)`);
    if (Number.isFinite(a) && Number.isFinite(z) && !(a < z)) e.push(`${where}.period: начало должно быть раньше конца`);
  }
  if (!['D', 'H', 'Q'].includes(b.quantity as string)) e.push(`${where}.quantity: 'D' | 'H' | 'Q'`);
  if (!isNum(b.value) || !(b.value > 0)) e.push(`${where}.value: нужно конечное число > 0`);
  if (!isNum(b.sigma) || b.sigma < 0) e.push(`${where}.sigma: нужно конечное число ≥ 0`);
  const sh = b.shielding as Record<string, unknown> | undefined;
  if (typeof sh !== 'object' || sh === null) e.push(`${where}.shielding: нужен объект`);
  else {
    if (!isStr(sh.description)) e.push(`${where}.shielding.description: нужна строка`);
    if (sh.arealDensity_gcm2 !== undefined && !(isNum(sh.arealDensity_gcm2) && sh.arealDensity_gcm2 >= 0)) e.push(`${where}.shielding.arealDensity_gcm2: число ≥ 0`);
    if (sh.material !== undefined && !isStr(sh.material)) e.push(`${where}.shielding.material: строка`);
  }
  const src = b.source as Record<string, unknown> | undefined;
  if (typeof src !== 'object' || src === null) e.push(`${where}.source: нужен объект`);
  else {
    for (const k of ['citation', 'doi', 'page', 'tableOrFigure'] as const) if (!isStr(src[k])) e.push(`${where}.source.${k}: нужна непустая строка`);
    if (src.extraction !== 'table' && src.extraction !== 'digitized') e.push(`${where}.source.extraction: 'table' | 'digitized'`);
    if (src.extraction === 'digitized' && !(isNum(src.digitizationUncertainty) && src.digitizationUncertainty > 0)) {
      e.push(`${where}.source.digitizationUncertainty: для оцифрованного значения нужна погрешность оцифровки > 0`);
    }
    if (src.extraction === 'table' && src.digitizationUncertainty !== undefined) e.push(`${where}.source.digitizationUncertainty: только для extraction 'digitized'`);
  }
  if (b.status !== 'draft' && b.status !== 'checked-by-author') e.push(`${where}.status: 'draft' | 'checked-by-author'`);
  if (b.qDefinition !== undefined && !isStr(b.qDefinition)) e.push(`${where}.qDefinition: непустая строка`);
  if (b.sepDays !== undefined) {
    if (!Array.isArray(b.sepDays)) e.push(`${where}.sepDays: массив дат «ГГГГ-ММ-ДД»`);
    else b.sepDays.forEach((d, i) => {
      if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d) || !Number.isFinite(parseUtc(d))) e.push(`${where}.sepDays[${i}]: «${String(d)}» — не дата «ГГГГ-ММ-ДД»`);
    });
  }
  return e;
}

/** Schema check of a benchmark record (one object or an array of one measurement). [] = valid. */
export function validateBenchmarkRecord(x: unknown): string[] {
  if (Array.isArray(x)) {
    if (x.length === 0) return ['пустой массив'];
    const e = x.flatMap((r, i) => validateOne(r, `[${i}]`));
    if (e.length) return e;
    const rs = x as Benchmark[];
    const key = (r: Benchmark): string => JSON.stringify([r.id, r.mission, r.detector, r.period.startUtc, r.period.endUtc, r.shielding.arealDensity_gcm2 ?? null, r.shielding.material ?? null, [...(r.sepDays ?? [])].sort()]);
    if (new Set(rs.map(key)).size !== 1) e.push('все записи массива должны относиться к одному измерению (id, миссия, детектор, окно, защита, дни SEP)');
    const q = rs.map((r) => r.quantity);
    if (new Set(q).size !== q.length) e.push('величина (quantity) повторяется в массиве');
    return e;
  }
  return validateOne(x, 'запись');
}

// ---------------------------------------------------------------------------------------------

export interface BenchmarkEvaluation {
  benchmarkId: string;
  status: 'ok' | 'no-data';
  /** why the evaluation (or a part of it) could not be made */
  reasons: string[];
  /** every record is 'checked-by-author' */
  checkedByAuthor: boolean;
  W?: number;
  /** human-readable provenance of W */
  wSource?: string;
  /** 'monitor' — from the Oulu record over the window (prereg/08); 'manual' — given by --W */
  wKind?: 'monitor' | 'manual';
  wManual: boolean;
  /** where the masked SEP days came from: the record (as the source names them), the CLI flag, or none */
  sepDaysSource: 'record' | 'cli' | 'none';
  /** verdict as shown to people; prefixed «черновик, не вердикт» for a record not checked by the author */
  verdictText: string;
  t_gcm2?: number;
  model?: { D: number; H: number; Q: number };
  measured: { D?: number; H?: number; Q?: number; qFromHOverD?: boolean };
  ratios: { D?: number; H?: number; Q?: number };
  qChecked: boolean;
  p3Holds?: boolean;
  verdict: 'confirmed' | 'falsified' | 'no-data';
  /** model ratios at the edges of a thickness range (sensitivity only) */
  sensitivity?: Array<{ t_gcm2: number; ratioD?: number; ratioQ?: number }>;
}

export interface EvaluateOptions {
  repoRoot?: string;
  /** W supplied by hand (e.g. from a calibrated non-Oulu monitor); requires `wSource`; flagged as manual */
  W?: number;
  wSource?: string;
  /** SEP days from the command line; refused when the record has its own `sepDays` */
  sepDays?: readonly DayRange[];
  /** thickness range for sensitivity [min, max], g/cm² Al */
  tRange?: readonly [number, number];
  /** energy grid of computeShieldedDose; default as in the RAD headline */
  perDecade?: number;
  /** rules switched on by a committed addendum (p3AddendumRules); none by default */
  rules?: ReadonlySet<P3Rule>;
}

// compared after removing whitespace
export const D_UNITS = /^(мгр\/сут|mgy\/d(ay)?|mgyd-1|mgyd⁻¹|mgy\/сут)$/i;
export const H_UNITS = /^(мзв\/сут|msv\/d(ay)?|msvd-1|msvd⁻¹|msv\/сут)$/i;
export const OK_MEDIUM = /^(water|tissue|вода|ткань)$/i;
export const AL = /^(al|aluminum|aluminium|алюминий)$/i;
/** «ICRP 60», «ICRP-60», «МКРЗ 60», «ICRP Publication 60» */
export const ICRP60 = /(icrp|мкрз)[^0-9]*60(?!\d)/i;

/** Find an Oulu record in data/monitors/ that spans the window with data on ≥ 90 % of its days. */
export function findOuluRecord(window: { startUtc: string; endUtc: string }, repoRoot: string = REPO_ROOT): { file: string; records: MonitorRecord[] } | null {
  const dir = join(repoRoot, 'data', 'monitors');
  let names: string[] = [];
  try {
    names = readdirSync(dir).filter((n) => /^OULU_.*\.csv$/i.test(n)).sort();
  } catch {
    return null;
  }
  for (const n of names) {
    const records = parseMonitorCsv(readFileSync(join(dir, n), 'utf8'));
    if (coversWindow(records, window) && windowCoverage(records, window).fraction >= MIN_WINDOW_COVERAGE) return { file: `data/monitors/${n}`, records };
  }
  return null;
}

/** Model vs. a second measurement under the prereg/08 rules. Never fills in a missing input. */
export function evaluateBenchmark(input: Benchmark | Benchmark[], opts: EvaluateOptions = {}): BenchmarkEvaluation {
  const records = Array.isArray(input) ? input : [input];
  const first = records[0];
  const out: BenchmarkEvaluation = {
    benchmarkId: first?.id ?? '?',
    status: 'no-data',
    reasons: [],
    checkedByAuthor: records.length > 0 && records.every((r) => r.status === 'checked-by-author'),
    measured: {},
    ratios: {},
    qChecked: false,
    verdict: 'no-data',
    wManual: false,
    sepDaysSource: 'none',
    verdictText: 'нет данных',
  };
  const schema = validateBenchmarkRecord(input);
  if (schema.length || !first) {
    out.reasons.push(...schema.map((s) => `схема: ${s}`));
    return finish(out);
  }

  // SEP days: only those the source names, written into the record; the CLI flag only if it has none.
  let sepDays: readonly DayRange[] = [];
  if (first.sepDays && first.sepDays.length) {
    if (opts.sepDays?.length) {
      out.reasons.push('дни SEP уже заданы в записи (sepDays) — флаг --sep-days не допускается');
      return finish(out);
    }
    sepDays = first.sepDays.map((d) => [d, d] as const);
    out.sepDaysSource = 'record';
  } else if (opts.sepDays?.length) {
    sepDays = opts.sepDays;
    out.sepDaysSource = 'cli';
    out.reasons.push('дни SEP заданы флагом --sep-days, а не в записи измерения');
  }

  // Shielding: Al-equivalent areal density, as the source gives it.
  const sh = first.shielding;
  if (sh.arealDensity_gcm2 === undefined) out.reasons.push('источник не дал толщину защиты (shielding.arealDensity_gcm2) — толщина не подбирается');
  else if (!sh.material) out.reasons.push('не указан материал защиты: нужен алюминиевый эквивалент (shielding.material = "aluminum")');
  else if (!AL.test(sh.material.trim())) out.reasons.push(`защита «${sh.material}» не в алюминиевом эквиваленте — пересчёт не делается (prereg/08)`);
  else out.t_gcm2 = sh.arealDensity_gcm2;

  // W from the monitor record over the measurement window.
  const [wLo, wHi] = W_RANGE;
  if (opts.W !== undefined) {
    if (!opts.wSource || !opts.wSource.trim()) out.reasons.push('W задан вручную без описания источника (wSource) — не используется');
    else if (!(Number.isFinite(opts.W) && opts.W >= wLo && opts.W <= wHi)) out.reasons.push(`W = ${opts.W} вне области модели ${wLo}…${wHi}`);
    else {
      out.W = opts.W;
      out.wSource = opts.wSource.trim();
      out.wKind = 'manual';
      out.wManual = true;
      out.reasons.push('W задан вручную, а не по записи монитора за окно (prereg/08)');
    }
  } else {
    const rec = findOuluRecord(first.period, opts.repoRoot ?? REPO_ROOT);
    if (!rec) out.reasons.push(`нет записи Оулу в data/monitors/, которая охватывает окно ${first.period.startUtc} … ${first.period.endUtc} и имеет данные не меньше чем за ${Math.round(100 * MIN_WINDOW_COVERAGE)} % его дней (см. data/monitors/README.md)`);
    else {
      const w = wForWindow(rec.records, first.period, sepDays);
      if (!w.n) out.reasons.push(`в ${rec.file} нет отсчётов в окне измерения`);
      else if (!(w.W >= wLo && w.W <= wHi)) out.reasons.push(`W = ${w.W.toFixed(2)} по ${rec.file} вне области модели ${wLo}…${wHi}`);
      else {
        out.W = w.W;
        out.wKind = 'monitor';
        out.wSource = `${rec.file}: ${w.n} отсчётов, ${w.days} дней, среднее ${w.mean.toFixed(2).replace('.', ',')} отсч./мин` + (sepDays.length ? `, исключено дней SEP: ${sepDays.length}` : '');
      }
    }
  }

  // Measured values in the media and units the prereg accepts.
  const byQ = new Map(records.map((r) => [r.quantity, r]));
  const d = byQ.get('D');
  const h = byQ.get('H');
  const q = byQ.get('Q');
  if (d) {
    if (!OK_MEDIUM.test(d.medium.trim())) out.reasons.push(`D дана в среде «${d.medium}», а пересчёта в воду/ткань в источнике нет — сравнение по D не делается`);
    else if (!D_UNITS.test(d.units.trim().replace(/\s+/g, ''))) out.reasons.push(`единицы D «${d.units}» не распознаны (нужно мГр/сут)`);
    else out.measured.D = d.value;
  } else out.reasons.push('в записи нет поглощённой дозы D');
  if (h) {
    if (!OK_MEDIUM.test(h.medium.trim())) out.reasons.push(`H дана в среде «${h.medium}» — не используется`);
    else if (!H_UNITS.test(h.units.trim().replace(/\s+/g, ''))) out.reasons.push(`единицы H «${h.units}» не распознаны (нужно мЗв/сут)`);
    else out.measured.H = h.value;
  }
  const qFrom = q ?? h;
  if (qFrom && opts.rules?.has('q-needs-icrp60') && !ICRP60.test(qFrom.qDefinition ?? '')) {
    out.reasons.push('источник не говорит, что ⟨Q⟩ посчитан по Q(L) из ICRP 60 (поле qDefinition) — по аддендуму ⟨Q⟩ не сравнивается');
  } else if (q) out.measured.Q = q.value;
  else if (out.measured.H !== undefined && out.measured.D !== undefined) {
    out.measured.Q = out.measured.H / out.measured.D;
    out.measured.qFromHOverD = true;
  }

  if (out.W === undefined || out.t_gcm2 === undefined) return finish(out);
  const perDecade = opts.perDecade ?? 100;
  const m = computeShieldedDose('aluminum', out.t_gcm2, out.W, perDecade);
  out.model = { D: m.absorbedDose_mGy_day, H: m.doseEquivalent_mSv_day, Q: m.meanQ };
  if (out.measured.D !== undefined) out.ratios.D = out.model.D / out.measured.D;
  if (out.measured.H !== undefined) out.ratios.H = out.model.H / out.measured.H;
  if (out.measured.Q !== undefined) out.ratios.Q = out.model.Q / out.measured.Q;

  if (opts.tRange) {
    out.sensitivity = opts.tRange.map((t) => {
      const s = computeShieldedDose('aluminum', t, out.W!, perDecade);
      return {
        t_gcm2: t,
        ...(out.measured.D !== undefined ? { ratioD: s.absorbedDose_mGy_day / out.measured.D } : {}),
        ...(out.measured.Q !== undefined ? { ratioQ: s.meanQ / out.measured.Q } : {}),
      };
    });
  }

  if (out.ratios.D === undefined) {
    // The D part is required for a verdict; a ⟨Q⟩ ratio that meets the refutation condition is not hidden.
    if (out.ratios.Q !== undefined && !(out.ratios.Q > 1)) {
      // a mistyped unit of D is an error of the record, not a missing D
      if (opts.rules?.has('q-only-refutes') && (!d || !OK_MEDIUM.test(d.medium.trim()))) {
        out.status = 'ok';
        out.qChecked = true;
        out.p3Holds = false;
        out.verdict = 'falsified';
        out.reasons.push('D не проверялась; вердикт — по условию опровержения для ⟨Q⟩ (правило q-only-refutes из аддендума)');
        return finish(out);
      }
      out.reasons.push(`часть про ⟨Q⟩ отдельно: отношение ${out.ratios.Q.toFixed(3).replace('.', ',')} ≤ 1 — в prereg/08 это условие опровержения; как считать вердикт без D, prereg/08 не говорит, решает автор аддендумом`);
    }
    return finish(out);
  }
  out.status = 'ok';
  const [lo, hi] = P3_D_RATIO_RANGE;
  const dIn = out.ratios.D >= lo && out.ratios.D <= hi;
  out.qChecked = out.ratios.Q !== undefined;
  if (!out.qChecked) out.reasons.push('⟨Q⟩ (или H) источником не дан — проверена только часть про D');
  out.p3Holds = dIn && (!out.qChecked || out.ratios.Q! > 1);
  out.verdict = out.p3Holds ? 'confirmed' : 'falsified';
  for (const n of sigmaNotes(out.ratios, d, q)) out.reasons.push(n);
  const flips = (out.sensitivity ?? []).filter((s) => (s.ratioD! >= lo && s.ratioD! <= hi && (s.ratioQ === undefined || s.ratioQ > 1)) !== out.p3Holds);
  if (flips.length) {
    out.reasons.push(`вердикт зависит от толщины: при t = ${flips.map((s) => String(s.t_gcm2).replace('.', ',')).join(' и ')} г/см² он был бы другим (по prereg/08 вердикт — по центральному значению)`);
  }
  return finish(out);
}

/**
 * Notes (never a change of the verdict): which pre-registered bound lies within 1σ of a ratio.
 * Only the measurement's own σ is used; the model's input uncertainty is not included.
 */
function sigmaNotes(ratios: { D?: number; Q?: number }, d?: Benchmark, q?: Benchmark): string[] {
  const note = (name: string, ratio: number | undefined, b: Benchmark | undefined, bounds: readonly number[]): string[] => {
    if (ratio === undefined || !b) return [];
    if (!(b.sigma > 0)) return [`погрешность ${name} не задана (sigma = 0): близость к границе прогноза не оценить`];
    const rel = b.sigma / b.value;
    const lo = ratio / (1 + rel);
    const hi = rel < 1 ? ratio / (1 - rel) : Number.POSITIVE_INFINITY;
    return bounds.filter((x) => x >= lo && x <= hi).map((x) => `на границе погрешности: граница прогноза ${String(x).replace('.', ',')} для ${name} лежит в пределах 1σ измерения (вердикт — по центральному значению)`);
  };
  return [...note('D', ratios.D, d, P3_D_RATIO_RANGE), ...note('⟨Q⟩', q ? ratios.Q : undefined, q, [1])];
}

/**
 * The results.json summary of a complete evaluation (status 'ok'), as scripts/validate_benchmark.ts
 * writes it to evidence/daryn/08_second_measurement/. `quick: false` marks it as a full run (the
 * comparison has no reduced mode); the П3 verdict (hypotheses.ts computeP3) recomputes p3Holds and
 * qChecked from ratioD / ratioQ (ratioH) and checks the ratios against modelD/measuredD, modelQ/measuredQ.
 */
export function p3Summary(ev: BenchmarkEvaluation): Record<string, SummaryValue> {
  if (ev.status !== 'ok' || ev.W === undefined || ev.t_gcm2 === undefined || !ev.model || ev.p3Holds === undefined || ev.wKind === undefined) {
    throw new Error(`p3Summary: оценка ${ev.benchmarkId} не завершена (status ${ev.status})`);
  }
  // Without a D ratio only the rule q-only-refutes gives a complete evaluation; it is marked dChecked = false.
  const dPart: Record<string, SummaryValue> = ev.measured.D !== undefined && ev.ratios.D !== undefined ? { measuredD: ev.measured.D, ratioD: ev.ratios.D } : { dChecked: false };
  const summary: Record<string, SummaryValue> = {
    benchmarkId: ev.benchmarkId,
    quick: false,
    W: ev.W,
    t_gcm2: ev.t_gcm2,
    modelD: ev.model.D,
    modelH: ev.model.H,
    modelQ: ev.model.Q,
    ...dPart,
    dRatioLo: P3_D_RATIO_RANGE[0],
    dRatioHi: P3_D_RATIO_RANGE[1],
    qChecked: ev.qChecked,
    p3Holds: ev.p3Holds,
    wSource: ev.wKind,
    wManual: ev.wManual,
    wSourceDetail: ev.wSource ?? '',
    sepDaysSource: ev.sepDaysSource,
  };
  if (ev.measured.Q !== undefined) summary.measuredQ = ev.measured.Q;
  if (ev.ratios.Q !== undefined) summary.ratioQ = ev.ratios.Q;
  if (ev.ratios.H !== undefined) summary.ratioH = ev.ratios.H;
  return summary;
}

const VERDICT_TEXT = { confirmed: 'подтверждена', falsified: 'опровергнута', 'no-data': 'нет данных' } as const;

/** Human verdict text: a draft record never yields a verdict, only a labelled preview. */
function finish(out: BenchmarkEvaluation): BenchmarkEvaluation {
  const base = VERDICT_TEXT[out.verdict];
  out.verdictText = out.checkedByAuthor || out.verdict === 'no-data' ? base : `черновик, не вердикт: ${base}`;
  if (out.verdict !== 'no-data' && out.wManual) out.verdictText += ' (W задан вручную)';
  if (out.verdict !== 'no-data' && out.sepDaysSource === 'cli') out.verdictText += ' (дни SEP заданы флагом)';
  return out;
}

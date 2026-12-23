/**
 * Verdict functions and their gates (Critic M1 / M7):
 *   - P1 and P2 read an official result file; the verdict is recomputed from the stored numbers and
 *     is 'no-data' unless the file is a non-quick run with exactly the pre-registered settings and its
 *     stored boolean agrees with its numbers. Exercised on a throw-away repo with committed
 *     pre-registrations and synthetic result files in the working tree (`source: 'worktree'`).
 *   - P3 through evaluateBenchmark on synthetic records (manual W, so no monitor file is needed). A
 *     manual W gives an official verdict only under an addendum to prereg/08 committed before the
 *     results, so the shared temp repo commits one; separate temp repos cover the cases without it
 *     and the monitor path (synthetic Oulu record). The stored summary must equal a re-run of
 *     evaluateBenchmark on manifest.inputs.
 *   - Direct unit tests of minPreserved / p1HoldsFrom / p2HoldsFrom / ishigamiGate.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from '../../src/validation/experimentLog.js';
import { HYPOTHESES, overwriteBlockers, pairRu, type HypothesisOutcome } from '../../src/validation/hypotheses.js';
import { minPreserved, p1HoldsFrom, type RankingResult } from '../../src/validation/rankingRobustness.js';
import { p2HoldsFrom, type McDeficitResult } from '../../src/validation/mcDeficit.js';
import { ishigamiGate } from '../../src/validation/sobol.js';
import { evaluateBenchmark, p3Summary, type Benchmark } from '../../src/validation/benchmarks/index.js';
import { computeShieldedDose } from '../../src/dose/shieldedDose.js';
import { cleanupTempDirs, TempRepo } from './tempRepo.js';

/** Addendum to prereg/08 allowing a manual W (committed before any 08 result in the temp repos). */
const ADDENDUM_08 = { 'prereg/08_second_measurement.addendum-1.md': '# 08, addendum 1\nW by a monitor calibrated on Oulu (test repository).\n' };

afterAll(cleanupTempDirs);

type Json = Record<string, any>;
const P1_FILE = 'evidence/daryn/02_ranking_robustness/results.json';
const P2_FILE = 'evidence/daryn/03_mc_deficit/results.json';
/** The committed official results serve as schema-valid templates for the synthetic cases. */
const base02 = (): Json => JSON.parse(readFileSync(join(REPO_ROOT, P1_FILE), 'utf8'));
const base03 = (): Json => JSON.parse(readFileSync(join(REPO_ROOT, P2_FILE), 'utf8'));

let repo: TempRepo;
/** the commit that created the three pre-registrations of the temp repo */
let preregCommit = '';
beforeAll(() => {
  repo = new TempRepo();
  preregCommit = repo.commit({ 'prereg/02_ranking_robustness.md': '# 02\n', 'prereg/03_mc_deficit.md': '# 03\n', 'prereg/08_second_measurement.md': '# 08\n' }, 'preregs');
  repo.commit(ADDENDUM_08, 'addendum 08');
});

const hyp = (id: 'P1' | 'P2' | 'P3') => HYPOTHESES.find((h) => h.id === id)!;
/**
 * Verdict of `id` with `result` as its (draft) result file. The result is pointed at the temp repo's
 * pre-registration commit (the gate checks it) unless `keepPreregCommit`.
 */
function verdictOf(id: 'P1' | 'P2' | 'P3', file: string, result: Json, keepPreregCommit = false): HypothesisOutcome {
  const r = keepPreregCommit ? result : { ...result, preregCommit };
  repo.write({ [file]: JSON.stringify(r, null, 1) });
  return hyp(id).compute({ repoRoot: repo.dir, quick: false, source: 'worktree' });
}

// ---------------------------------------------------------------------------------------------
// P1

const TS = [5, 10, 20, 30, 40];
/** A 02 result whose independent-scenario minimum is `min` (at t = 40, correlated flux); p1Holds consistent. */
function p1Result(min: number): Json {
  const r = base02();
  const s = r.summary;
  for (const t of TS) {
    for (const f of ['correlated', 'independent']) s[`preserved_independent_${f}_t${t}`] = 0.97;
    s[`preserved_independent_t${t}`] = 0.97;
  }
  s.preserved_independent_correlated_t40 = min;
  s.preserved_independent_t40 = min;
  s.minPreservedFraction_independent = min;
  s.worstT_independent = 40;
  s.p1Holds = min >= 0.95;
  return r;
}

describe('P1 verdict from a result file', () => {
  it('control: the template is the committed official 02 result (N 1000, seed 20261205, not quick)', () => {
    const s = base02().summary;
    expect([s.n, s.seed, s.quick, s.verdictScenario, s.threshold]).toEqual([1000, 20261205, false, 'independent', 0.95]);
  });

  it('minimum exactly 0.95 → confirmed', () => {
    expect(verdictOf('P1', P1_FILE, p1Result(0.95)).verdict).toBe('confirmed');
  });

  it('minimum 0.949 → falsified', () => {
    expect(verdictOf('P1', P1_FILE, p1Result(0.949)).verdict).toBe('falsified');
  });

  const noData: Array<[string, (r: Json) => void]> = [
    ['a quick run (summary.quick = true)', (r) => (r.summary.quick = true)],
    ['a quick run (manifest.inputs.quick = true)', (r) => (r.manifest.inputs.quick = true)],
    ['n ≠ 1000', (r) => (r.summary.n = 999)],
    ['seed ≠ 20261205', (r) => ((r.summary.seed = 1), (r.manifest.seed = 1))],
    ['manifest seed ≠ 20261205', (r) => (r.manifest.seed = 1)],
    ['thicknesses ≠ [5,10,20,30,40]', (r) => (r.manifest.inputs.thicknesses = [5, 10, 20, 30])],
    ["verdictScenario ≠ 'independent'", (r) => (r.summary.verdictScenario = 'common')],
    ['threshold ≠ 0.95', (r) => (r.summary.threshold = 0.9)],
    ['a missing preserved key', (r) => delete r.summary.preserved_independent_independent_t20],
    ['p1Holds missing', (r) => delete r.summary.p1Holds],
  ];
  for (const [name, mutate] of noData) {
    it(`${name} → no-data`, () => {
      const r = p1Result(0.97);
      mutate(r);
      const o = verdictOf('P1', P1_FILE, r);
      expect(o.verdict).toBe('no-data');
      expect(o.value.length).toBeGreaterThan(0);
    });
  }

  it('stored p1Holds disagreeing with the stored fractions → no-data, reason starts "inconsistent:"', () => {
    const r = p1Result(0.949);
    r.summary.p1Holds = true;
    const o = verdictOf('P1', P1_FILE, r);
    expect(o.verdict).toBe('no-data');
    expect(o.value.startsWith('inconsistent:')).toBe(true);
  });

  it('stored minPreservedFraction disagreeing with the fractions → inconsistent', () => {
    const r = p1Result(0.97);
    r.summary.minPreservedFraction_independent = 0.99;
    const o = verdictOf('P1', P1_FILE, r);
    expect(o.verdict).toBe('no-data');
    expect(o.value.startsWith('inconsistent:')).toBe(true);
  });

  it('preregCommit not the commit that created the pre-registration → no-data (also in the draft view)', () => {
    const o = verdictOf('P1', P1_FILE, p1Result(0.97), true); // keeps the real repository's preregCommit
    expect(o.verdict).toBe('no-data');
    expect(o.value).toContain('preregCommit');
  });

  it('a run on a dirty tree (manifest.dirty = true) → no-data (also in the draft view)', () => {
    const r = p1Result(0.97);
    r.manifest.dirty = true;
    const o = verdictOf('P1', P1_FILE, r);
    expect(o.verdict).toBe('no-data');
    expect(o.value).toContain('manifest.dirty');
  });

  it('the worst pair is named in Russian («пара полиэтилен < вода»); the details keep the English key value', () => {
    const r = p1Result(0.949);
    r.summary.worstPair_independent = 'polyethylene<water';
    const o = verdictOf('P1', P1_FILE, r);
    expect(o.verdict).toBe('falsified');
    expect(o.value).toContain('пара полиэтилен < вода');
    expect(o.value).not.toMatch(/polyethylene|water/);
    expect(o.details.worstPair_independent).toBe('polyethylene<water');
  });
});

describe('pairRu', () => {
  it('translates every material of the ranking and keeps unknown names', () => {
    expect(pairRu('hydrogen<methane')).toBe('водород < метан');
    expect(pairRu('methane<polyethylene')).toBe('метан < полиэтилен');
    expect(pairRu('polyethylene<water')).toBe('полиэтилен < вода');
    expect(pairRu('water<aluminum')).toBe('вода < алюминий');
    expect(pairRu('water<unobtainium')).toBe('вода < unobtainium');
  });
});

// ---------------------------------------------------------------------------------------------
// P2

/** A 03 result with the given maxima; counts and p2Holds consistent unless overridden. */
function p2Result(mc: number, fam: number): Json {
  const r = base03();
  const s = r.summary;
  s.maxD_mc_correlated = mc;
  s.maxD_mc_independent = Math.min(mc, 0.3);
  s.maxD_family_primaries = fam;
  s.maxD_family_fragmentation = Math.min(fam, 0.25);
  s.nAtOrAboveMeasured_mc = mc >= 0.458 ? 1 : 0;
  s.nFamilyAtOrAboveMeasured = fam >= 0.458 ? 1 : 0;
  s.p2Holds = mc < 0.458 && fam < 0.458;
  return r;
}

describe('P2 verdict from a result file', () => {
  it('control: the template is the committed official 03 result (N 4000, seed 20261206, not quick)', () => {
    const s = base03().summary;
    expect([s.n, s.seed, s.quick, s.measuredD]).toEqual([4000, 20261206, false, 0.458]);
  });

  it('max D 0.4579 (MC and family) → confirmed', () => {
    expect(verdictOf('P2', P2_FILE, p2Result(0.4579, 0.4579)).verdict).toBe('confirmed');
  });

  it('max D exactly 0.458 (MC) → falsified', () => {
    expect(verdictOf('P2', P2_FILE, p2Result(0.458, 0.3)).verdict).toBe('falsified');
  });

  it('max D exactly 0.458 (family) → falsified', () => {
    expect(verdictOf('P2', P2_FILE, p2Result(0.3, 0.458)).verdict).toBe('falsified');
  });

  it('a family key missing → no-data', () => {
    const r = p2Result(0.3, 0.3);
    delete r.summary.maxD_family_fragmentation;
    expect(verdictOf('P2', P2_FILE, r).verdict).toBe('no-data');
  });

  it('a quick 03 file → no-data', () => {
    const r = p2Result(0.3, 0.3);
    r.summary.quick = true;
    expect(verdictOf('P2', P2_FILE, r).verdict).toBe('no-data');
  });

  it('n ≠ 4000 → no-data', () => {
    const r = p2Result(0.3, 0.3);
    r.summary.n = 200;
    expect(verdictOf('P2', P2_FILE, r).verdict).toBe('no-data');
  });

  it('count of samples ≥ measured disagreeing with the maxima → no-data, "inconsistent:"', () => {
    const r = p2Result(0.4579, 0.3);
    r.summary.nAtOrAboveMeasured_mc = 1;
    const o = verdictOf('P2', P2_FILE, r);
    expect(o.verdict).toBe('no-data');
    expect(o.value.startsWith('inconsistent:')).toBe(true);
  });

  it('stored p2Holds disagreeing with the maxima → inconsistent', () => {
    const r = p2Result(0.458, 0.3);
    r.summary.p2Holds = true;
    const o = verdictOf('P2', P2_FILE, r);
    expect(o.verdict).toBe('no-data');
    expect(o.value.startsWith('inconsistent:')).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------
// P3

const W = 47.5;
const T = 16;
const PER_DECADE = 50;
const model = (() => {
  const m = computeShieldedDose('aluminum', T, W, PER_DECADE);
  return { D: m.absorbedDose_mGy_day, H: m.doseEquivalent_mSv_day, Q: m.meanQ };
})();

/** Neighbouring doubles of x (k ulps away). */
function ulpStep(x: number, k: number): number {
  const f = new Float64Array([x]);
  const i = new BigInt64Array(f.buffer);
  i[0] = i[0]! + BigInt(k);
  return f[0]!;
}
/** A measured value m with modelValue / m === ratio exactly (searched among the nearest doubles). */
function measuredFor(modelValue: number, ratio: number): number {
  const m0 = modelValue / ratio;
  for (let k = 0; k <= 8; k++) for (const s of [k, -k]) {
    const m = ulpStep(m0, s);
    if (modelValue / m === ratio) return m;
  }
  throw new Error(`no double gives the ratio ${ratio} exactly`);
}

function record(quantity: 'D' | 'H' | 'Q', value: number, extra: Partial<Benchmark> = {}): Benchmark {
  return {
    id: 'synthetic_p3',
    mission: 'Synthetic',
    detector: 'Synthetic detector',
    period: { startUtc: '2020-01-01T00:00:00Z', endUtc: '2020-02-01T00:00:00Z' },
    quantity,
    value,
    sigma: 0,
    units: quantity === 'D' ? 'мГр/сут' : quantity === 'H' ? 'мЗв/сут' : '',
    medium: 'water',
    shielding: { description: 'synthetic', arealDensity_gcm2: T, material: 'aluminum' },
    source: { citation: 'synthetic', doi: '10.0000/synthetic', page: '1', tableOrFigure: 'Table 1', extraction: 'table' },
    status: 'checked-by-author',
    ...extra,
  } as Benchmark;
}
/** D record at the given model/measured ratio, plus a Q record at qRatio (omitted if null). */
const measurement = (dRatio: number, qRatio: number | null, extra: Partial<Benchmark> = {}): Benchmark[] => [
  record('D', measuredFor(model.D, dRatio), extra),
  ...(qRatio === null ? [] : [record('Q', qRatio === 1 ? model.Q : measuredFor(model.Q, qRatio), extra)]),
];
const manual = { W, wSource: 'synthetic test value', perDecade: PER_DECADE };

describe('P3 via evaluateBenchmark', () => {
  for (const d of [0.5, 0.7]) {
    it(`D ratio exactly ${d} (inclusive) and ⟨Q⟩ ratio 1.2 → confirmed`, () => {
      const e = evaluateBenchmark(measurement(d, 1.2), manual);
      expect(e.ratios.D).toBe(d);
      expect(e.verdict).toBe('confirmed');
      expect(e.p3Holds).toBe(true);
      expect(e.qChecked).toBe(true);
    });
  }

  it('⟨Q⟩ ratio exactly 1 → falsified', () => {
    const e = evaluateBenchmark(measurement(0.6, 1), manual);
    expect(e.ratios.Q).toBe(1);
    expect(e.verdict).toBe('falsified');
  });

  for (const d of [0.49, 0.71]) {
    it(`D ratio ${d} → falsified`, () => {
      expect(evaluateBenchmark(measurement(d, 1.2), manual).verdict).toBe('falsified');
    });
  }

  it('⟨Q⟩ not given → only the D part is checked, and this is stated', () => {
    const e = evaluateBenchmark(measurement(0.6, null), manual);
    expect(e.verdict).toBe('confirmed');
    expect(e.qChecked).toBe(false);
    expect(e.reasons.some((r) => r.includes('проверена только часть про D'))).toBe(true);
  });

  it('manual W without wSource → no-data', () => {
    const e = evaluateBenchmark(measurement(0.6, 1.2), { W, perDecade: PER_DECADE });
    expect(e.verdict).toBe('no-data');
    expect(e.W).toBeUndefined();
  });

  it('manual W with wSource → verdictText says «W задан вручную»', () => {
    const e = evaluateBenchmark(measurement(0.6, 1.2), manual);
    expect(e.wManual).toBe(true);
    expect(e.wKind).toBe('manual');
    expect(e.verdictText).toContain('W задан вручную');
  });

  it('SEP days in the record and on the command line → no-data', () => {
    const e = evaluateBenchmark(measurement(0.6, 1.2, { sepDays: ['2020-01-10'] } as Partial<Benchmark>), { ...manual, sepDays: [['2020-01-11', '2020-01-11']] });
    expect(e.verdict).toBe('no-data');
  });

  it('a draft record → verdictText starts «черновик, не вердикт»', () => {
    const e = evaluateBenchmark(measurement(0.6, 1.2, { status: 'draft' }), manual);
    expect(e.checkedByAuthor).toBe(false);
    expect(e.verdictText.startsWith('черновик, не вердикт')).toBe(true);
  });

  it('no usable D but a ⟨Q⟩ ratio ≤ 1 → still no-data, and the refuting ⟨Q⟩ part is stated', () => {
    const recs = (q: number): Benchmark[] => measurement(0.6, q).map((r) => (r.quantity === 'D' ? { ...r, medium: 'silicon' } : r));
    const bad = evaluateBenchmark(recs(0.98), manual);
    expect(bad.verdict).toBe('no-data');
    expect(bad.reasons.some((r) => r.includes('условие опровержения'))).toBe(true);
    const good = evaluateBenchmark(recs(1.2), manual);
    expect(good.verdict).toBe('no-data');
    expect(good.reasons.some((r) => r.includes('условие опровержения'))).toBe(false);
  });

  it('a thickness range whose edge flips the verdict is stated; the verdict stays at the central value', () => {
    const flip = evaluateBenchmark(measurement(0.51, 1.2), { ...manual, tRange: [T, 60] });
    expect(flip.sensitivity![1]!.ratioD!).toBeLessThan(0.5);
    expect(flip.verdict).toBe('confirmed');
    expect(flip.reasons.some((r) => r.includes('вердикт зависит от толщины') && r.includes('60'))).toBe(true);
    const same = evaluateBenchmark(measurement(0.6, 1.2), { ...manual, tRange: [T - 1, T + 1] });
    expect(same.reasons.some((r) => r.includes('вердикт зависит от толщины'))).toBe(false);
  });

  for (const w of [150, -1]) {
    it(`W = ${w} outside 0…130 → no-data`, () => {
      const e = evaluateBenchmark(measurement(0.6, 1.2), { ...manual, W: w });
      expect(e.verdict).toBe('no-data');
      expect(e.reasons.some((r) => r.includes('вне области модели'))).toBe(true);
    });
  }
});

const P3_FILE = 'evidence/daryn/08_second_measurement/results.json';
/**
 * An 08 result file as scripts/validate_benchmark.ts writes it: a schema-valid manifest (taken from
 * the 02 template: clean tree, data hashes) and the summary p3Summary() builds from evaluateBenchmark.
 */
function p3Result(dRatio: number, qRatio: number | null, records: Benchmark[] = measurement(dRatio, qRatio), opts: Json = manual): Json {
  const r = base02();
  const ev = evaluateBenchmark(records, opts);
  delete r.tables;
  delete r.manifest.seed;
  // as scripts/validate_benchmark.ts records them: what computeP3 needs to re-run evaluateBenchmark
  r.manifest.inputs = JSON.parse(JSON.stringify({ benchmark: 'data/benchmarks/synthetic_p3.ts', records, ...opts, wSource: ev.wSource ?? null }));
  r.manifest.command = 'npx tsx scripts/validate_benchmark.ts --id=synthetic_p3';
  return { ...r, id: '08_second_measurement', summary: p3Summary(ev) };
}
/** The critic's case: a quick file with D ratio 0.95, ⟨Q⟩ ratio 0.8, p3Holds true, no data hashes. */
function criticP3(): Json {
  const r = p3Result(0.6, 1.2);
  r.summary.quick = true;
  r.summary.ratioD = 0.95;
  r.summary.ratioQ = 0.8;
  r.summary.p3Holds = true;
  r.manifest.dataSha256 = {};
  return r;
}

describe('P3 verdict from a result file (same gate as P1/P2, verdict recomputed from the ratios)', () => {
  it('p3Summary of a complete evaluation has quick = false and the pre-registered D-ratio bounds', () => {
    const s = p3Result(0.6, 1.2).summary;
    expect(s.quick).toBe(false);
    expect([s.dRatioLo, s.dRatioHi]).toEqual([0.5, 0.7]);
    expect(() => p3Summary(evaluateBenchmark(measurement(0.6, 1.2), { perDecade: PER_DECADE, W: 500, wSource: 'x' }))).toThrow();
  });

  for (const [d, q, verdict] of [
    [0.6, 1.2, 'confirmed'],
    [0.5, 1.2, 'confirmed'],
    [0.7, 1.2, 'confirmed'],
    [0.6, null, 'confirmed'],
    [0.49, 1.2, 'falsified'],
    [0.71, 1.2, 'falsified'],
    [0.6, 1, 'falsified'],
  ] as const) {
    it(`a file written from evaluateBenchmark (D ratio ${d}, ⟨Q⟩ ratio ${q ?? '—'}) → ${verdict}, as evaluateBenchmark says`, () => {
      const ev = evaluateBenchmark(measurement(d, q), manual);
      const o = verdictOf('P3', P3_FILE, p3Result(d, q));
      expect(o.verdict).toBe(verdict);
      expect(o.verdict).toBe(ev.verdict);
      if (q === null) expect(o.value).toContain('проверена только часть про D');
    });
  }

  it("the critic's quick file (ratioD 0.95, ratioQ 0.8, p3Holds true, empty dataSha256) → no-data, not confirmed", () => {
    const o = verdictOf('P3', P3_FILE, criticP3());
    expect(o.verdict).toBe('no-data');
  });

  const noData: Array<[string, (r: Json) => void, string]> = [
    ['summary.quick = true', (r) => (r.summary.quick = true), 'не официальный прогон'],
    ['summary.quick missing', (r) => delete r.summary.quick, 'не официальный прогон'],
    ['manifest.inputs.quick = true', (r) => (r.manifest.inputs.quick = true), 'не официальный прогон'],
    ['empty manifest.dataSha256', (r) => (r.manifest.dataSha256 = {}), 'схему результата'],
    ['manifest.dirty = true', (r) => (r.manifest.dirty = true), 'manifest.dirty'],
    ['a wrong id', (r) => (r.id = '08_other'), 'ожидался'],
    ['dRatioLo ≠ 0.5', (r) => (r.summary.dRatioLo = 0.4), 'не по пререгу'],
    ['dRatioHi ≠ 0.7', (r) => (r.summary.dRatioHi = 0.8), 'не по пререгу'],
    ['wSource missing', (r) => delete r.summary.wSource, 'wSource'],
    ['p3Holds missing', (r) => delete r.summary.p3Holds, 'p3Holds'],
    ['qChecked missing', (r) => delete r.summary.qChecked, 'qChecked'],
    ['ratioD missing', (r) => delete r.summary.ratioD, 'ratioD'],
    ['ratioQ not a positive number', (r) => (r.summary.ratioQ = -1), 'ratioQ'],
  ];
  for (const [name, mutate, reason] of noData) {
    it(`${name} → no-data («${reason}»)`, () => {
      const r = p3Result(0.6, 1.2);
      mutate(r);
      const o = verdictOf('P3', P3_FILE, r);
      expect(o.verdict).toBe('no-data');
      expect(o.value).toContain(reason);
    });
  }

  it('a wrong preregCommit → no-data', () => {
    const r = p3Result(0.6, 1.2);
    r.preregCommit = 'a'.repeat(40);
    const o = verdictOf('P3', P3_FILE, r, true);
    expect(o.verdict).toBe('no-data');
    expect(o.value).toContain('preregCommit');
  });

  const inconsistent: Array<[string, (r: Json) => void]> = [
    ['p3Holds true with D ratio 0.95', (r) => ((r.summary.ratioD = 0.95), (r.summary.modelD = 0.95 * r.summary.measuredD))],
    ['p3Holds true with ⟨Q⟩ ratio 0.8', (r) => ((r.summary.ratioQ = 0.8), (r.summary.modelQ = 0.8 * r.summary.measuredQ))],
    ['p3Holds flipped to false', (r) => (r.summary.p3Holds = false)],
    ['qChecked false while a ⟨Q⟩ ratio is stored', (r) => (r.summary.qChecked = false)],
    ['ratioD not modelD / measuredD', (r) => (r.summary.ratioD = r.summary.ratioD * 1.01)],
    ['ratioQ not modelQ / measuredQ', (r) => (r.summary.ratioQ = r.summary.ratioQ * 1.01)],
  ];
  for (const [name, mutate] of inconsistent) {
    it(`${name} → no-data, reason starts "inconsistent:"`, () => {
      const r = p3Result(0.6, 1.2);
      mutate(r);
      const o = verdictOf('P3', P3_FILE, r);
      expect(o.verdict).toBe('no-data');
      expect(o.value.startsWith('inconsistent:')).toBe(true);
    });
  }

  it('qChecked true without any ⟨Q⟩ or H ratio → inconsistent', () => {
    const r = p3Result(0.6, null);
    r.summary.qChecked = true;
    const o = verdictOf('P3', P3_FILE, r);
    expect(o.verdict).toBe('no-data');
    expect(o.value.startsWith('inconsistent:')).toBe(true);
  });

  it('H given instead of ⟨Q⟩ → ⟨Q⟩_meas = H/D: the ⟨Q⟩ ratio decides (prereg/08), as evaluateBenchmark computes it', () => {
    // H ratio h with D ratio 0.6 → ⟨Q⟩ ratio = h / 0.6
    const withH = (h: number): Benchmark[] => [record('D', measuredFor(model.D, 0.6)), record('H', measuredFor(model.H, h))];
    const ok = verdictOf('P3', P3_FILE, p3Result(0.6, null, withH(0.72))); // ⟨Q⟩ ratio 1.2
    expect(ok.verdict).toBe('confirmed');
    expect(ok.details.ratioQ).toBeCloseTo(1.2, 12);
    expect(verdictOf('P3', P3_FILE, p3Result(0.6, null, withH(0.54))).verdict).toBe('falsified'); // ⟨Q⟩ ratio 0.9
    // a hand-made file with ratioH but no ratioQ (the writer never produces it) does not match the re-run
    const r = p3Result(0.6, null);
    r.summary.ratioH = 0.72;
    r.summary.qChecked = true;
    const bad = verdictOf('P3', P3_FILE, r);
    expect(bad.verdict).toBe('no-data');
    expect(bad.value.startsWith('inconsistent:')).toBe(true);
  });

  // Critic round 3, M2: the stored numbers are re-derived from manifest.inputs, not only re-thresholded.
  it('measuredD edited (ratios, modelD and p3Holds made consistent with it; records unchanged) → inconsistent', () => {
    const r = p3Result(0.4, 1.2); // honest: D ratio 0.4 → falsified
    expect(verdictOf('P3', P3_FILE, r).verdict).toBe('falsified');
    r.summary.measuredD = r.summary.modelD / 0.6;
    r.summary.ratioD = r.summary.modelD / r.summary.measuredD;
    r.summary.p3Holds = true;
    const o = verdictOf('P3', P3_FILE, r);
    expect(o.verdict).toBe('no-data');
    expect(o.value.startsWith('inconsistent:')).toBe(true);
    expect(o.value).toContain('measuredD');
  });

  for (const k of ['modelD', 'measuredD', 'modelQ', 'measuredQ'] as const) {
    it(`summary.${k} missing → inconsistent (the ratio check can no longer be skipped)`, () => {
      const r = p3Result(0.6, 1.2);
      delete r.summary[k];
      const o = verdictOf('P3', P3_FILE, r);
      expect(o.verdict).toBe('no-data');
      expect(o.value).toContain(k);
    });
  }

  it('no measurement records in manifest.inputs → no-data (nothing to re-run)', () => {
    const r = p3Result(0.6, 1.2);
    delete r.manifest.inputs.records;
    const o = verdictOf('P3', P3_FILE, r);
    expect(o.verdict).toBe('no-data');
    expect(o.value).toContain('records');
  });

  it('draft records in manifest.inputs → no-data', () => {
    const r = p3Result(0.6, 1.2);
    for (const rec of r.manifest.inputs.records) rec.status = 'draft';
    const o = verdictOf('P3', P3_FILE, r);
    expect(o.verdict).toBe('no-data');
    expect(o.value).toContain('не сверены автором');
  });

  it('a different energy grid in the inputs than the one the summary was computed with → inconsistent', () => {
    const r = p3Result(0.6, 1.2);
    r.manifest.inputs.perDecade = 100;
    const o = verdictOf('P3', P3_FILE, r);
    expect(o.verdict).toBe('no-data');
    expect(o.value.startsWith('inconsistent:')).toBe(true);
  });
});

describe('P3 from a COMMITTED quick file (official source: HEAD)', () => {
  it('the critic\'s file committed after the prereg → no-data, never confirmed', () => {
    const r2 = new TempRepo();
    const pc = r2.commit({ 'prereg/08_second_measurement.md': '# 08\n' }, 'prereg');
    r2.commit(ADDENDUM_08, 'addendum 08 (manual W allowed), before any result');
    const code = r2.commit({ 'src/a.ts': 'export {};\n' }, 'code');
    const bad = { ...criticP3(), preregCommit: pc, manifest: { ...criticP3().manifest, gitSha: code } };
    r2.commit({ [P3_FILE]: JSON.stringify(bad, null, 1) + '\n' }, 'results');
    expect(hyp('P3').compute({ repoRoot: r2.dir, quick: false }).verdict).toBe('no-data');
    // the same file with a schema-valid manifest, still quick → no-data
    const quickOnly: Json = { ...p3Result(0.6, 1.2), preregCommit: pc };
    quickOnly.manifest = { ...quickOnly.manifest, gitSha: code };
    quickOnly.summary = { ...quickOnly.summary, quick: true };
    r2.commit({ [P3_FILE]: JSON.stringify(quickOnly, null, 1) + '\n' }, 'results 2');
    const o = hyp('P3').compute({ repoRoot: r2.dir, quick: false });
    expect(o.verdict).toBe('no-data');
    expect(o.value).toContain('не официальный прогон');
    // and the full run → confirmed
    const full: Json = { ...p3Result(0.6, 1.2), preregCommit: pc };
    full.manifest = { ...full.manifest, gitSha: code };
    r2.commit({ [P3_FILE]: JSON.stringify(full, null, 1) + '\n' }, 'results 3');
    expect(hyp('P3').compute({ repoRoot: r2.dir, quick: false }).verdict).toBe('confirmed');
  });
});

// ---------------------------------------------------------------------------------------------
// Critic round 3, M1: prereg/08 takes W from the Oulu record and SEP days from the source

describe('P3: manual W or SEP days by flag need an addendum committed before the results', () => {
  /** a temp repo with prereg/08 (and the addendum if `addendum` = 'before'), one committed 08 result */
  function repoWith(addendum: 'none' | 'before' | 'after', result: (pc: string) => Json): TempRepo {
    const r = new TempRepo();
    const pc = r.commit({ 'prereg/08_second_measurement.md': '# 08\n' }, 'prereg');
    if (addendum === 'before') r.commit(ADDENDUM_08, 'addendum');
    const code = r.commit({ 'src/a.ts': 'export {};\n' }, 'code');
    const j = result(pc);
    j.manifest = { ...j.manifest, gitSha: code };
    r.commit({ [P3_FILE]: JSON.stringify(j, null, 1) + '\n' }, 'results');
    if (addendum === 'after') r.commit(ADDENDUM_08, 'addendum after the results');
    return r;
  }
  const manualResult = (pc: string): Json => ({ ...p3Result(0.6, 1.2), preregCommit: pc });

  it('manual W, no addendum → no-data naming the addendum (was: a full verdict with a note)', () => {
    const o = hyp('P3').compute({ repoRoot: repoWith('none', manualResult).dir, quick: false });
    expect(o.verdict).toBe('no-data');
    expect(o.value).toContain('W задан вручную');
    expect(o.value).toContain('аддендум');
  });

  it('manual W, addendum committed after the results (post hoc) → no-data', () => {
    const o = hyp('P3').compute({ repoRoot: repoWith('after', manualResult).dir, quick: false });
    expect(o.verdict).toBe('no-data');
    expect(o.value).toContain('аддендум');
  });

  it('manual W, addendum committed before the results → verdict (and the note stays)', () => {
    const o = hyp('P3').compute({ repoRoot: repoWith('before', manualResult).dir, quick: false });
    expect(o.verdict).toBe('confirmed');
    expect(o.value).toContain('W задан вручную');
  });

  it('SEP days given by the flag, no addendum → no-data', () => {
    const sepResult = (pc: string): Json => ({ ...p3Result(0.6, 1.2, measurement(0.6, 1.2), { ...manual, sepDays: [['2020-01-10', '2020-01-10']] }), preregCommit: pc });
    const o = hyp('P3').compute({ repoRoot: repoWith('none', sepResult).dir, quick: false });
    expect(o.verdict).toBe('no-data');
    expect(o.value).toContain('дни SEP заданы флагом');
  });

  it('W from a (synthetic) Oulu record over the window, no addendum → verdict as evaluateBenchmark gives it', () => {
    // hourly constant count rate over the measurement window of the synthetic records
    const rows = ['Timestamp,CorrectedCountRate[cts/min]'];
    for (let t = Date.parse('2020-01-01T00:00:00Z'); t < Date.parse('2020-02-01T00:00:00Z'); t += 3600_000) {
      rows.push(`${new Date(t).toISOString().slice(0, 19).replace('T', ' ')},6500`);
    }
    const r = new TempRepo();
    const pc = r.commit({ 'prereg/08_second_measurement.md': '# 08\n' }, 'prereg');
    const code = r.commit({ 'data/monitors/OULU_2020-01-01_2020-02-01.csv': rows.join('\n') + '\n' }, 'monitor record');
    const noW = { perDecade: PER_DECADE, repoRoot: r.dir };
    // the model at the monitor's W, then a D record at ratio 0.6 to it
    const probe = evaluateBenchmark([record('D', 1)], noW);
    expect(probe.wKind).toBe('monitor');
    const recs = [record('D', measuredFor(probe.model!.D, 0.6)), record('Q', measuredFor(probe.model!.Q, 1.2))];
    const ev = evaluateBenchmark(recs, noW);
    const j: Json = { ...p3Result(0.6, 1.2, recs, noW), preregCommit: pc };
    delete j.manifest.inputs.repoRoot; // the CLI never records the repository path
    j.manifest = { ...j.manifest, gitSha: code };
    expect(j.summary.wSource).toBe('monitor');
    r.commit({ [P3_FILE]: JSON.stringify(j, null, 1) + '\n' }, 'results');
    const o = hyp('P3').compute({ repoRoot: r.dir, quick: false });
    expect(o.verdict).toBe('confirmed');
    expect(o.verdict).toBe(ev.verdict);
    expect(o.value).not.toContain('вручную');
  });
});

// ---------------------------------------------------------------------------------------------
// overwriteBlockers (scripts/hypotheses.ts refuses to replace official verdicts by «нет данных»)

describe('overwriteBlockers', () => {
  const row = (id: string, verdict: 'confirmed' | 'falsified' | 'no-data', value = 'x') => ({ id, verdict, value });
  const old = JSON.stringify([row('H0', 'confirmed'), row('P1', 'falsified'), row('P2', 'confirmed'), row('P3', 'no-data')]);

  it('no existing file, or nothing official lost → []', () => {
    expect(overwriteBlockers(null, [row('P1', 'no-data')])).toEqual([]);
    expect(overwriteBlockers(old, [row('H0', 'confirmed'), row('P1', 'falsified'), row('P2', 'confirmed'), row('P3', 'no-data')])).toEqual([]);
    // a verdict may change between confirmed and falsified, and no-data may become a verdict
    expect(overwriteBlockers(old, [row('H0', 'falsified'), row('P1', 'confirmed'), row('P2', 'confirmed'), row('P3', 'confirmed')])).toEqual([]);
  });

  it('confirmed/falsified → no-data (incl. inconsistent) or missing → one blocker each, in Russian labels', () => {
    const b = overwriteBlockers(old, [row('H0', 'confirmed'), row('P1', 'no-data', 'inconsistent: …'), row('P3', 'no-data')]);
    expect(b).toHaveLength(2);
    expect(b[0]).toContain('П1');
    expect(b[0]).toContain('inconsistent:');
    expect(b[1]).toContain('П2');
  });

  it('an unreadable existing file blocks', () => {
    expect(overwriteBlockers('{not json', [])).toHaveLength(1);
    expect(overwriteBlockers('{"a":1}', [])).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------------------------
// Helper verdict functions

function ranking(indCorr: number[], indInd: number[], common = 0.5): RankingResult {
  const ts = [5, 10];
  const map = (v: number[]) => Object.fromEntries(ts.map((t, i) => [String(t), v[i]!]));
  return {
    n: 1000,
    seed: 1,
    thicknesses: ts,
    preserved: {
      independent: { correlated: map(indCorr), independent: map(indInd) },
      common: { correlated: map([common, common]), independent: map([common, common]) },
    },
    pairFlips: { independent: { correlated: {}, independent: {} }, common: { correlated: {}, independent: {} } },
  };
}

describe('minPreserved / p1HoldsFrom', () => {
  it('minimum over thicknesses and flux scenarios of the chosen shield scenario', () => {
    const r = ranking([0.97, 0.95], [0.96, 0.99]);
    expect(minPreserved(r, 'independent')).toEqual({ value: 0.95, t: 10, flux: 'correlated' });
    expect(minPreserved(r, 'common').value).toBe(0.5);
  });

  it('P1 holds at ≥ threshold in the independent scenario only (common does not matter)', () => {
    expect(p1HoldsFrom(ranking([0.97, 0.95], [0.96, 0.99]))).toBe(true);
    expect(p1HoldsFrom(ranking([0.97, 0.95], [0.96, 0.99]), 0.951)).toBe(false);
    expect(p1HoldsFrom(ranking([0.97, 0.97], [0.949, 0.99]))).toBe(false);
  });
});

function mcResult(maxC: number, maxI: number, family: [number, number] | null): McDeficitResult {
  return {
    n: 10,
    seed: 1,
    centralD: 0.264,
    measuredD: 0.458,
    maxD: { correlated: maxC, independent: maxI },
    p95D: { correlated: 0.3, independent: 0.3 },
    medianD: { correlated: 0.26, independent: 0.26 },
    nAtOrAboveMeasured: 0,
    nAtOrAboveMeasuredByScenario: { correlated: 0, independent: 0 },
    family: family && { maxD_primaries: family[0], maxD_fragmentation: family[1], nAtOrAboveMeasured: 0, members: [], uniform16D_primaries: 0.264, W: 47.5 },
  };
}

describe('p2HoldsFrom', () => {
  it('strictly below the measured D everywhere → true; reaching it anywhere → false; no family → false', () => {
    expect(p2HoldsFrom(mcResult(0.4579, 0.3, [0.4579, 0.3]))).toBe(true);
    expect(p2HoldsFrom(mcResult(0.458, 0.3, [0.3, 0.3]))).toBe(false);
    expect(p2HoldsFrom(mcResult(0.3, 0.458, [0.3, 0.3]))).toBe(false);
    expect(p2HoldsFrom(mcResult(0.3, 0.3, [0.458, 0.3]))).toBe(false);
    expect(p2HoldsFrom(mcResult(0.3, 0.3, [0.3, 0.458]))).toBe(false);
    expect(p2HoldsFrom(mcResult(0.3, 0.3, null))).toBe(false);
  });
});

describe('ishigamiGate', () => {
  it('passes at ±0.02 for a moderate N and fails at an impossible tolerance with the same indices', () => {
    const g = ishigamiGate(2 ** 13, 20261207);
    expect(g.N).toBe(2 ** 13);
    expect(g.passed).toBe(g.maxAbsErr <= 0.02);
    expect(g.passed).toBe(true);
    const strict = ishigamiGate(2 ** 13, 20261207, 1e-9);
    expect(strict.passed).toBe(false);
    expect(strict.maxAbsErr).toBe(g.maxAbsErr);
  });
});

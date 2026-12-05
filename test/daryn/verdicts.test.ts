/**
 * Verdict functions and their gates (Critic M1 / M7):
 *   - P1 and P2 read an official result file; the verdict is recomputed from the stored numbers and
 *     is 'no-data' unless the file is a non-quick run with exactly the pre-registered settings and its
 *     stored boolean agrees with its numbers. Exercised on a throw-away repo with committed
 *     pre-registrations and synthetic result files in the working tree (`source: 'worktree'`).
 *   - P3 through evaluateBenchmark on synthetic records (manual W, so no monitor file is needed).
 *   - Direct unit tests of minPreserved / p1HoldsFrom / p2HoldsFrom / ishigamiGate.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from '../../src/validation/experimentLog.js';
import { HYPOTHESES, type HypothesisOutcome } from '../../src/validation/hypotheses.js';
import { minPreserved, p1HoldsFrom, type RankingResult } from '../../src/validation/rankingRobustness.js';
import { p2HoldsFrom, type McDeficitResult } from '../../src/validation/mcDeficit.js';
import { ishigamiGate } from '../../src/validation/sobol.js';
import { evaluateBenchmark, type Benchmark } from '../../src/validation/benchmarks/index.js';
import { computeShieldedDose } from '../../src/dose/shieldedDose.js';
import { cleanupTempDirs, TempRepo } from './tempRepo.js';

afterAll(cleanupTempDirs);

type Json = Record<string, any>;
const P1_FILE = 'evidence/daryn/02_ranking_robustness/results.json';
const P2_FILE = 'evidence/daryn/03_mc_deficit/results.json';
/** The committed official results serve as schema-valid templates for the synthetic cases. */
const base02 = (): Json => JSON.parse(readFileSync(join(REPO_ROOT, P1_FILE), 'utf8'));
const base03 = (): Json => JSON.parse(readFileSync(join(REPO_ROOT, P2_FILE), 'utf8'));

let repo: TempRepo;
beforeAll(() => {
  repo = new TempRepo();
  repo.commit({ 'prereg/02_ranking_robustness.md': '# 02\n', 'prereg/03_mc_deficit.md': '# 03\n', 'prereg/08_second_measurement.md': '# 08\n' }, 'preregs');
});

const hyp = (id: 'P1' | 'P2') => HYPOTHESES.find((h) => h.id === id)!;
function verdictOf(id: 'P1' | 'P2', file: string, result: Json): HypothesisOutcome {
  repo.write({ [file]: JSON.stringify(result, null, 1) });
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
  return { D: m.absorbedDose_mGy_day, Q: m.meanQ };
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

function record(quantity: 'D' | 'Q', value: number, extra: Partial<Benchmark> = {}): Benchmark {
  return {
    id: 'synthetic_p3',
    mission: 'Synthetic',
    detector: 'Synthetic detector',
    period: { startUtc: '2020-01-01T00:00:00Z', endUtc: '2020-02-01T00:00:00Z' },
    quantity,
    value,
    sigma: 0,
    units: quantity === 'D' ? 'мГр/сут' : '',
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

  for (const w of [150, -1]) {
    it(`W = ${w} outside 0…130 → no-data`, () => {
      const e = evaluateBenchmark(measurement(0.6, 1.2), { ...manual, W: w });
      expect(e.verdict).toBe('no-data');
      expect(e.reasons.some((r) => r.includes('вне области модели'))).toBe(true);
    });
  }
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

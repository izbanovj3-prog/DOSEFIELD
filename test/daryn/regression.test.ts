/**
 * pstarStats.ts (ARCHITECTURE.md §6, prereg/01_pstar_stats.md): least squares with a Student-t
 * interval, the t quantile, and the control that the analysis sees the same PSTAR maxima as
 * computeNistStoppingSummary() (1.554 % at E ≥ 10 MeV, 4.026 % at all energies).
 */
import { describe, it, expect } from 'vitest';
import { computePstarStats, linearRegression, studentTQuantile } from '../../src/validation/pstarStats.js';
import { computeNistStoppingSummary } from '../../src/validation/validationSummary.js';
import { mulberry32, standardNormal } from '../../src/validation/monteCarlo.js';

describe('linearRegression', () => {
  it('an exact line gives the exact slope and intercept, R² = 1 and a degenerate CI at the truth', () => {
    const x = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const y = x.map((v) => 2.5 * v - 1);
    const r = linearRegression(x, y);
    expect(r.n).toBe(10);
    expect(r.slope).toBeCloseTo(2.5, 12);
    expect(r.intercept).toBeCloseTo(-1, 12);
    expect(r.r2).toBeCloseTo(1, 12);
    expect(r.slopeSE).toBeLessThan(1e-10);
    expect(r.slopeCI95[0]).toBeCloseTo(2.5, 9);
    expect(r.slopeCI95[1]).toBeCloseTo(2.5, 9);
    expect(r.slopeCI95[0]).toBeLessThanOrEqual(r.slopeCI95[1]);
  });

  it('a negative exact slope on ln(E) (the PSTAR design: 10 energies 1…1000 MeV)', () => {
    const E = [1, 2, 5, 10, 20, 50, 100, 250, 500, 1000];
    const x = E.map((e) => Math.log(e));
    const r = linearRegression(x, x.map((v) => 0.3 - 0.12 * v));
    expect(r.slope).toBeCloseTo(-0.12, 12);
    expect(r.intercept).toBeCloseTo(0.3, 12);
    expect(r.r2).toBeCloseTo(1, 12);
  });

  it('on noisy synthetic data the 95 % CI covers the true slope, with the t (not z) width', () => {
    const trueSlope = -1.3;
    const trueIntercept = 0.7;
    const x = [0, 1, 2, 3, 4, 5]; // n = 6, df = 4: a z interval would cover only ≈ 88 %
    // One deterministic data set (seed fixed): the interval covers the truth.
    const rng1 = mulberry32(20261205);
    const y1 = x.map((v) => trueIntercept + trueSlope * v + 0.4 * standardNormal(rng1));
    const r1 = linearRegression(x, y1);
    expect(r1.slopeCI95[0]).toBeLessThan(trueSlope);
    expect(r1.slopeCI95[1]).toBeGreaterThan(trueSlope);
    expect(r1.r2).toBeGreaterThan(0);
    expect(r1.r2).toBeLessThan(1);
    // The half-width is t(0.975, n−2)·SE.
    expect((r1.slopeCI95[1] - r1.slopeCI95[0]) / 2).toBeCloseTo(studentTQuantile(0.975, 4) * r1.slopeSE, 9);
    expect((r1.slopeCI95[0] + r1.slopeCI95[1]) / 2).toBeCloseTo(r1.slope, 9);

    // Coverage over 1000 deterministic replications is ≈ 95 % (binomial sd ≈ 0.7 %).
    const rng = mulberry32(7);
    let covered = 0;
    const reps = 1000;
    for (let k = 0; k < reps; k++) {
      const y = x.map((v) => trueIntercept + trueSlope * v + 0.4 * standardNormal(rng));
      const r = linearRegression(x, y);
      if (r.slopeCI95[0] <= trueSlope && trueSlope <= r.slopeCI95[1]) covered++;
    }
    expect(covered / reps).toBeGreaterThan(0.93);
    expect(covered / reps).toBeLessThan(0.97);
  });
});

describe('studentTQuantile', () => {
  it('matches tabulated values', () => {
    expect(studentTQuantile(0.975, 8)).toBeCloseTo(2.306, 3);
    expect(studentTQuantile(0.975, 4)).toBeCloseTo(2.776, 3);
    expect(studentTQuantile(0.975, 1)).toBeCloseTo(12.706, 2);
    expect(studentTQuantile(0.975, 1e6)).toBeCloseTo(1.96, 3);
    expect(studentTQuantile(0.995, 8)).toBeCloseTo(3.355, 3);
  });

  it('is symmetric around p = 0.5', () => {
    expect(studentTQuantile(0.5, 8)).toBeCloseTo(0, 9);
    expect(studentTQuantile(0.025, 8)).toBeCloseTo(-studentTQuantile(0.975, 8), 9);
  });
});

describe('computePstarStats (prereg/01 control)', () => {
  const s = computePstarStats();
  const nist = computeNistStoppingSummary();

  it('overall max |δ| is 1.554 % at E ≥ 10 MeV and 4.026 % at all energies (±0.001 percentage points)', () => {
    expect(Math.abs(s.maxAbsPct_ge10 - 1.554)).toBeLessThan(0.001);
    expect(Math.abs(s.maxAbsPct_all - 4.026)).toBeLessThan(0.001);
  });

  it('agrees with computeNistStoppingSummary()', () => {
    expect(s.maxAbsPct_ge10).toBeCloseTo(nist.maxSolidPct, 9);
    expect(s.maxAbsPct_all).toBeCloseTo(nist.maxAllPct, 9);
  });

  it('uses the five shield materials, 3 low (1–10 MeV) and 7 high (10–1000 MeV) points each', () => {
    expect(s.materials.map((m) => m.material).sort()).toEqual(['aluminum', 'hydrogen', 'methane', 'polyethylene', 'water']);
    for (const m of s.materials) {
      expect(m.lo.n, m.material).toBe(3);
      expect(m.hi.n, m.material).toBe(7);
      expect(m.regression.n, m.material).toBe(10);
      expect(m.lo.mae).toBeGreaterThanOrEqual(Math.abs(m.lo.bias) - 1e-12);
      expect(m.hi.rmse).toBeGreaterThanOrEqual(m.hi.mae - 1e-12);
    }
  });
});

/**
 * Sobol estimators (ARCHITECTURE.md §6, prereg/04_sobol.md): the Ishigami method check against the
 * analytic indices (±0.02), an additive linear model, the estimator identities, and normalInv.
 */
import { describe, it, expect } from 'vitest';
import { ishigami, normalInv, sobolFromEvaluations, sobolIndices } from '../../src/validation/sobol.js';
import { mulberry32 } from '../../src/validation/monteCarlo.js';

const toPi = (u: number[]): number[] => u.map((v) => -Math.PI + 2 * Math.PI * v);
const ishigamiU = (u: number[]): number => ishigami(toPi(u));

const ANALYTIC = { S: [0.3139, 0.4424, 0], ST: [0.5576, 0.4424, 0.2437] };

describe('ishigami', () => {
  it('has the textbook form sin x1 + a sin² x2 + b x3⁴ sin x1', () => {
    expect(ishigami([0, 0, 0])).toBeCloseTo(0, 12);
    expect(ishigami([Math.PI / 2, Math.PI / 2, 0])).toBeCloseTo(8, 12);
    expect(ishigami([Math.PI / 2, 0, 2])).toBeCloseTo(1 + 0.1 * 16, 12);
    expect(ishigami([Math.PI / 2, Math.PI / 2, 1], 5, 0.2)).toBeCloseTo(1 + 5 + 0.2, 12);
  });
});

describe('sobolIndices', () => {
  it('reproduces the analytic Ishigami indices within ±0.02 (N = 2^15)', () => {
    const r = sobolIndices(ishigamiU, 3, 2 ** 15, 20261207, { nBoot: 0 });
    expect(r.N).toBe(2 ** 15);
    expect(r.evaluations).toBe(2 ** 15 * (3 + 2));
    for (let i = 0; i < 3; i++) {
      expect(Math.abs(r.S[i]! - ANALYTIC.S[i]!), `S${i + 1} = ${r.S[i]}`).toBeLessThan(0.02);
      expect(Math.abs(r.ST[i]! - ANALYTIC.ST[i]!), `ST${i + 1} = ${r.ST[i]}`).toBeLessThan(0.02);
    }
  });

  it('additive linear model y = Σ a_i x_i: S_i = ST_i = a_i² / Σ a²', () => {
    const a = [1, 2, 3];
    const r = sobolIndices((x) => a.reduce((s, ai, i) => s + ai * x[i]!, 0), 3, 2 ** 15, 11, { nBoot: 0 });
    const total = a.reduce((s, ai) => s + ai * ai, 0);
    for (let i = 0; i < 3; i++) {
      const exact = (a[i]! * a[i]!) / total;
      expect(Math.abs(r.S[i]! - exact), `S${i + 1}`).toBeLessThan(0.02);
      expect(Math.abs(r.ST[i]! - exact), `ST${i + 1}`).toBeLessThan(0.02);
    }
    const sumS = r.S.reduce((s, v) => s + v, 0);
    expect(Math.abs(sumS - 1)).toBeLessThan(0.03);
  });

  it('bootstrap intervals bracket the point estimates', () => {
    const r = sobolIndices((x) => x[0]! + 2 * x[1]!, 2, 2 ** 11, 5, { nBoot: 200 });
    expect(r.S_ci).toHaveLength(2);
    expect(r.ST_ci).toHaveLength(2);
    for (let i = 0; i < 2; i++) {
      expect(r.S_ci[i]![0]).toBeLessThanOrEqual(r.S[i]!);
      expect(r.S_ci[i]![1]).toBeGreaterThanOrEqual(r.S[i]!);
      expect(r.ST_ci[i]![0]).toBeLessThanOrEqual(r.ST[i]!);
      expect(r.ST_ci[i]![1]).toBeGreaterThanOrEqual(r.ST[i]!);
    }
  });
});

describe('sobolFromEvaluations (Saltelli 2010 S, Jansen 1999 ST)', () => {
  /** A, B and AB_i built by hand for f(x) = x0 + 2 x1 on [0,1]². */
  function design(N: number, seed: number) {
    const rng = mulberry32(seed);
    const A = Array.from({ length: N }, () => [rng(), rng()]);
    const B = Array.from({ length: N }, () => [rng(), rng()]);
    const f = (x: number[]) => x[0]! + 2 * x[1]!;
    const fA = A.map(f);
    const fB = B.map(f);
    const fAB = [0, 1].map((i) => A.map((row, r) => f(row.map((v, j) => (j === i ? B[r]![j]! : v)))));
    return { fA, fB, fAB };
  }

  it('estimates S and ST of an additive model from hand-built matrices', () => {
    const { fA, fB, fAB } = design(2 ** 14, 3);
    const { S, ST } = sobolFromEvaluations(fA, fB, fAB);
    expect(S).toHaveLength(2);
    expect(ST).toHaveLength(2);
    expect(Math.abs(S[0]! - 0.2)).toBeLessThan(0.02);
    expect(Math.abs(S[1]! - 0.8)).toBeLessThan(0.02);
    expect(Math.abs(ST[0]! - 0.2)).toBeLessThan(0.02);
    expect(Math.abs(ST[1]! - 0.8)).toBeLessThan(0.02);
  });

  it('an input whose column swap changes nothing (f_ABi = f_A) gets S = ST = 0 exactly', () => {
    const { fA, fB } = design(512, 9);
    const { S, ST } = sobolFromEvaluations(fA, fB, [fA.slice()]);
    expect(S[0]).toBeCloseTo(0, 12);
    expect(ST[0]).toBeCloseTo(0, 12);
  });
});

describe('normalInv', () => {
  it('matches the standard normal quantiles', () => {
    expect(normalInv(0.975)).toBeCloseTo(1.959964, 6);
    expect(normalInv(0.025)).toBeCloseTo(-1.959964, 6);
    expect(normalInv(0.5)).toBeCloseTo(0, 9);
    expect(normalInv(0.8413447460685429)).toBeCloseTo(1, 6);
    expect(normalInv(1e-6)).toBeCloseTo(-4.753424, 4);
  });
});

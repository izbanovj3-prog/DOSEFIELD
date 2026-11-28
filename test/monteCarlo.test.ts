/**
 * The acceptance checks of evidence/uq_mc/ASSUMPTIONS.md ("Checks that must pass before the
 * numbers are used"). None of them involves a measured value or a fitted number.
 */
import { describe, it, expect } from 'vitest';
import {
  runMonteCarlo,
  summarize,
  drawSamples,
  FLUX_GROUPS,
  type McConfig,
  type FluxGroup,
} from '../src/validation/monteCarlo.js';
import { computeShieldedDose } from '../src/dose/shieldedDose.js';
import { computeRadComparison } from '../src/dose/radComparison.js';
import { IonRangeTable } from '../src/physics/ionRange.js';
import { MATERIALS } from '../src/physics/materials.js';
import { W_CRUISE_2012 } from '../data/gcr/matthia2013.js';

const rel = (a: number, b: number) => Math.abs(a / b - 1);
const zeroFlux = Object.fromEntries(FLUX_GROUPS.map((g) => [g, 0])) as Record<FluxGroup, number>;
const base: McConfig = {
  seed: 1,
  n: 4,
  sigmaTissue: 0,
  sigmaShield: 0,
  W: [W_CRUISE_2012, W_CRUISE_2012],
  t: [16, 16 + 1e-9, 16 + 2e-9],
  fluxSigma: zeroFlux,
  vary: { flux: false, tissue: false, shield: false, W: false, t: false },
  centralW: W_CRUISE_2012,
  centralT: 16,
};

describe('Monte-Carlo acceptance checks (evidence/uq_mc/ASSUMPTIONS.md)', () => {
  it('1. with every width at 0 the sampler returns the deterministic headline', () => {
    const out = runMonteCarlo(base);
    const c = computeRadComparison();
    for (const mode of ['correlated', 'independent'] as const) {
      for (const H of out[mode].H) expect(rel(H, c.model.H)).toBeLessThan(1e-12);
      for (const D of out[mode].D) expect(rel(D, c.model.D)).toBeLessThan(1e-12);
    }
  });

  it('2. the tissue-stopping option defaults to 1 and then changes nothing', () => {
    const a = computeShieldedDose('aluminum', 16, W_CRUISE_2012);
    const b = computeShieldedDose('aluminum', 16, W_CRUISE_2012, 100, { tissueStoppingScale: 1 });
    expect(b.doseEquivalent_mSv_day).toBe(a.doseEquivalent_mSv_day);
    expect(b.absorbedDose_mGy_day).toBe(a.absorbedDose_mGy_day);
    expect(() => computeShieldedDose('aluminum', 16, W_CRUISE_2012, 100, { tissueStoppingScale: 0 })).toThrow(RangeError);
  });

  it('3. with S_water × k the absorbed dose scales by exactly k', () => {
    const a = computeShieldedDose('aluminum', 16, W_CRUISE_2012).absorbedDose_mGy_day;
    for (const k of [0.96, 1.04]) {
      const b = computeShieldedDose('aluminum', 16, W_CRUISE_2012, 100, { tissueStoppingScale: k }).absorbedDose_mGy_day;
      expect(rel(b, k * a)).toBeLessThan(1e-12);
    }
  });

  it('4. scaling the shield stopping power by k gives the range table R/k (so it equals t → k·t)', () => {
    const al = MATERIALS.aluminum!;
    const k = 1.04;
    // Bethe S is proportional to <Z/A> (the stopping number L does not contain Z/A)
    const scaled = { ...al, key: 'aluminum_x1.04_test', ZoverA: al.ZoverA * k };
    for (const [Z, A] of [[1, 1], [26, 55.8]] as const) {
      const r = new IonRangeTable(Z, A, al);
      const rk = new IonRangeTable(Z, A, scaled);
      for (const E of [20, 300, 5000]) expect(rel(rk.rangeAtEnergy(E), r.rangeAtEnergy(E) / k)).toBeLessThan(1e-10);
    }
  });

  it('5. with only a common 20% flux factor, σ_H/H = 0.20 within sampling error', () => {
    const fluxSigma = Object.fromEntries(FLUX_GROUPS.map((g) => [g, 0.2])) as Record<FluxGroup, number>;
    const out = runMonteCarlo({ ...base, n: 2000, seed: 7, fluxSigma, vary: { ...base.vary, flux: true } });
    // standard error of a standard deviation ≈ σ/√(2N) = 0.0032; 3σ ≈ 0.01
    expect(Math.abs(summarize(out.correlated.H).relSd - 0.2)).toBeLessThan(0.01);
  });

  it('the same seed gives the same samples; a different seed does not', () => {
    const cfg = { ...base, n: 50, sigmaTissue: 0.04, vary: { ...base.vary, tissue: true } };
    expect(drawSamples(cfg).physics).toEqual(drawSamples(cfg).physics);
    expect(drawSamples({ ...cfg, seed: 2 }).physics).not.toEqual(drawSamples(cfg).physics);
  });
});

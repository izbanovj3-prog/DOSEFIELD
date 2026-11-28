/** Acceptance checks of evidence/shell_distribution/ASSUMPTIONS.md (no measured value involved). */
import { describe, it, expect } from 'vitest';
import { tabulateShellDose, uniformWeights, applyWeights } from '../src/validation/shieldingDistribution.js';
import { computeShieldedDose } from '../src/dose/shieldedDose.js';
import { W_CRUISE_2012 } from '../data/gcr/matthia2013.js';

describe('solid-angle shielding distribution', () => {
  const tab = tabulateShellDose('primaries', W_CRUISE_2012, 20, 0.5);

  it('all weight on one grid point reproduces the engine there exactly (delta = uniform shell)', () => {
    const w = new Array<number>(tab.t.length).fill(0);
    w[tab.t.indexOf(16)] = 1;
    const r = applyWeights(tab, w);
    const e = computeShieldedDose('aluminum', 16, W_CRUISE_2012);
    expect(r.H).toBe(e.doseEquivalent_mSv_day);
    expect(r.D).toBe(e.absorbedDose_mGy_day);
    expect(r.meanDepth).toBe(16);
  });

  it('uniform weights sum to 1 and give the mean depth (a + b)/2, for both rules', () => {
    for (const rule of ['simpson', 'trapezoid'] as const) {
      const w = uniformWeights(tab, 5, 10, rule);
      expect(Math.abs(w.reduce((a, b) => a + b, 0) - 1)).toBeLessThan(1e-12);
      expect(Math.abs(applyWeights(tab, w).meanDepth - 7.5)).toBeLessThan(1e-12);
    }
  });

  it('a distribution of depths gives a dose between the doses at its extremes (dose falls with t)', () => {
    const r = applyWeights(tab, uniformWeights(tab, 5, 15));
    const at = (t: number) => tab.H[tab.t.indexOf(t)]!;
    expect(r.H).toBeLessThan(at(5));
    expect(r.H).toBeGreaterThan(at(15));
  });

  it('refuses bounds that are off the grid or give an odd Simpson interval count', () => {
    expect(() => uniformWeights(tab, 5.2, 10)).toThrow(RangeError);
    expect(() => uniformWeights(tab, 5, 5.5)).toThrow(RangeError);
  });
});

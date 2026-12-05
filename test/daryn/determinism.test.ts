/**
 * Every random analysis is a deterministic function of its seed (ARCHITECTURE.md §6, §9): the
 * same seed gives identical results, a different seed gives a different draw. Engine-based runs use
 * tiny N so the suite stays fast; the pre-registered N is never run here.
 */
import { describe, it, expect } from 'vitest';
import { drawSamples, FLUX_GROUPS, type FluxGroup, type McConfig } from '../../src/validation/monteCarlo.js';
import { drawRankingSamples, runRankingRobustness, RANKING_PREREG } from '../../src/validation/rankingRobustness.js';
import { buildRadMcConfig, runMcDeficit } from '../../src/validation/mcDeficit.js';
import { sobolIndices } from '../../src/validation/sobol.js';
import { W_CRUISE_2012 } from '../../data/gcr/matthia2013.js';

const sigma = Object.fromEntries(FLUX_GROUPS.map((g) => [g, 0.1])) as Record<FluxGroup, number>;
const mcCfg = (seed: number): McConfig => ({
  seed,
  n: 20,
  sigmaTissue: 0.05,
  sigmaShield: 0.05,
  W: [40, 55],
  t: [10, 16, 20],
  fluxSigma: sigma,
  vary: { flux: true, tissue: true, shield: true, W: true, t: true },
  centralW: W_CRUISE_2012,
  centralT: 16,
});

describe('drawSamples', () => {
  it('same seed → identical samples; different seed → different samples', () => {
    expect(drawSamples(mcCfg(1))).toEqual(drawSamples(mcCfg(1)));
    expect(drawSamples(mcCfg(2))).not.toEqual(drawSamples(mcCfg(1)));
  });
});

describe('ranking robustness (П1)', () => {
  const tiny = (seed: number) => ({ seed, n: 2, thicknesses: [10] });

  it('the pre-registered configuration is seed 20261205, N = 1000, t ∈ {5,10,20,30,40}', () => {
    expect(RANKING_PREREG).toMatchObject({ seed: 20261205, n: 1000, thicknesses: [5, 10, 20, 30, 40] });
  });

  it('same seed → identical result (tiny N)', () => {
    const a = runRankingRobustness(tiny(20261205));
    const b = runRankingRobustness(tiny(20261205));
    expect(a).toEqual(b);
    expect(a.n).toBe(2);
    expect(a.seed).toBe(20261205);
    for (const stop of ['independent', 'common'] as const)
      for (const flux of ['correlated', 'independent'] as const) {
        const f = a.preserved[stop][flux]['10'];
        expect(f, `${stop}/${flux}`).toBeGreaterThanOrEqual(0);
        expect(f, `${stop}/${flux}`).toBeLessThanOrEqual(1);
      }
  });

  it('different seed → different draw', () => {
    expect(drawRankingSamples(tiny(1))).toEqual(drawRankingSamples(tiny(1)));
    expect(drawRankingSamples(tiny(2))).not.toEqual(drawRankingSamples(tiny(1)));
  });
});

describe('MC deficit (П2)', () => {
  it('buildRadMcConfig carries the seed and N', () => {
    const c = buildRadMcConfig(20261206, 5);
    expect(c.seed).toBe(20261206);
    expect(c.n).toBe(5);
    expect(buildRadMcConfig(20261206, 5)).toEqual(c);
  });

  it('same seed → identical result; different seed → different (tiny N, no shell family)', () => {
    const a = runMcDeficit({ seed: 20261206, n: 5, includeFamily: false });
    const b = runMcDeficit({ seed: 20261206, n: 5, includeFamily: false });
    expect(a).toEqual(b);
    expect(a.family).toBeNull();
    expect(a.n).toBe(5);
    expect(a.measuredD).toBeCloseTo(0.458, 6);
    const c = runMcDeficit({ seed: 20261207, n: 5, includeFamily: false });
    expect(c.maxD.correlated).not.toBe(a.maxD.correlated);
    expect(c.medianD.independent).not.toBe(a.medianD.independent);
    expect(c.centralD).toBe(a.centralD); // the central value does not depend on the seed
  });
});

describe('sobolIndices', () => {
  const f = (x: number[]) => x[0]! + 2 * x[1]! * x[2]!;
  it('same seed → identical indices; different seed → different', () => {
    const a = sobolIndices(f, 3, 256, 20261207, { nBoot: 20 });
    expect(sobolIndices(f, 3, 256, 20261207, { nBoot: 20 })).toEqual(a);
    const b = sobolIndices(f, 3, 256, 20261208, { nBoot: 20 });
    expect(b.S).not.toEqual(a.S);
  });
});

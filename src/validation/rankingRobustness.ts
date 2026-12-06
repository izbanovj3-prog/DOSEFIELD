/**
 * P1 (prereg/02_ranking_robustness.md): does the ranking H(H₂) < H(CH₄) < H(PE) < H(water) < H(Al)
 * at equal areal density survive input uncertainty within its published width?
 *
 * Common random numbers: one draw of every input per sample, shared by all thicknesses and all
 * materials (t is the comparison condition, not sampled). The draw order is fixed and does not
 * depend on the scenario; per sample:
 *   z_tissue, z_shield[m] for the five materials (SHIELD_RANK order), z_shield_common, u_W,
 *   z_flux_common, z_flux[g] for the nine flux groups.
 * Shield stopping power enters as t → k·t (as in monteCarlo.ts); independent scenario: k_m per
 * material, common scenario: one k for all five. Tissue factor through `tissueStoppingScale`.
 * The flux is applied exactly to the per-species doses (`applyFlux`), since the dose is linear in
 * the flux in primaries mode. Nothing here changes a reported number.
 */
import { computeShieldedDose } from '../dose/shieldedDose.js';
import { mulberry32, standardNormal, applyFlux, FLUX_GROUPS, FLUX_SIGMA_BY_GROUP, type FluxGroup } from './monteCarlo.js';
import { computeNistStoppingSummary, SHIELD_RANK } from './validationSummary.js';
import { W_SOLAR_MIN, W_SOLAR_MAX } from '../../data/gcr/matthia2013.js';

export interface RankingConfig {
  seed: number;
  n: number;
  thicknesses: number[];
  perDecade?: number;
}

export const RANKING_PREREG: RankingConfig = { seed: 20261205, n: 1000, thicknesses: [5, 10, 20, 30, 40] };

export type StopScenario = 'independent' | 'common';
export type FluxScenario = 'correlated' | 'independent';

export interface RankingResult {
  n: number;
  seed: number;
  thicknesses: number[];
  /** t (as String(t)) → fraction of samples with the strict ranking */
  preserved: Record<StopScenario, Record<FluxScenario, Record<string, number>>>;
  /** t → "a<b" (adjacent pair along the rank) → fraction of samples where H(a) < H(b) fails */
  pairFlips: Record<StopScenario, Record<FluxScenario, Record<string, Record<string, number>>>>;
}

export const STOP_SCENARIOS: StopScenario[] = ['independent', 'common'];
export const FLUX_SCENARIOS: FluxScenario[] = ['correlated', 'independent'];
export const RANK_PAIRS: string[] = SHIELD_RANK.slice(1).map((m, i) => `${SHIELD_RANK[i]}<${m}`);

const clip0 = (x: number) => (x > 0 ? x : 0);

export interface RankingSample {
  kTissue: number;
  kShield: Record<StopScenario, number[]>;
  W: number;
  flux: Record<FluxScenario, Record<FluxGroup, number>>;
}

/** All samples, drawn up front in the fixed order (see the header). */
export function drawRankingSamples(cfg: RankingConfig): RankingSample[] {
  const sigmaS = Math.hypot(0.04, computeNistStoppingSummary().maxSolidPct / 100);
  const rng = mulberry32(cfg.seed);
  const out: RankingSample[] = [];
  for (let i = 0; i < cfg.n; i++) {
    const zT = standardNormal(rng);
    const zS = SHIELD_RANK.map(() => standardNormal(rng));
    const zSc = standardNormal(rng);
    const uW = rng();
    const zFc = standardNormal(rng);
    const zFg = FLUX_GROUPS.map(() => standardNormal(rng));
    const corr = {} as Record<FluxGroup, number>;
    const ind = {} as Record<FluxGroup, number>;
    FLUX_GROUPS.forEach((g, j) => {
      corr[g] = clip0(1 + FLUX_SIGMA_BY_GROUP[g] * zFc);
      ind[g] = clip0(1 + FLUX_SIGMA_BY_GROUP[g] * zFg[j]!);
    });
    const kc = clip0(1 + sigmaS * zSc);
    out.push({
      kTissue: clip0(1 + sigmaS * zT),
      kShield: { independent: zS.map((z) => clip0(1 + sigmaS * z)), common: SHIELD_RANK.map(() => kc) },
      W: W_SOLAR_MIN + uW * (W_SOLAR_MAX - W_SOLAR_MIN),
      flux: { correlated: corr, independent: ind },
    });
  }
  return out;
}

export function runRankingRobustness(cfg: RankingConfig, onProgress?: (done: number, total: number) => void): RankingResult {
  const samples = drawRankingSamples(cfg);
  const pd = cfg.perDecade ?? 100;
  const ts = cfg.thicknesses;
  const nPairs = RANK_PAIRS.length;
  // counters[stop][flux][tIndex] = { preserved, flips[pair] }
  const cnt = {} as Record<StopScenario, Record<FluxScenario, { preserved: number; flips: number[] }[]>>;
  for (const s of STOP_SCENARIOS) {
    cnt[s] = {} as Record<FluxScenario, { preserved: number; flips: number[] }[]>;
    for (const f of FLUX_SCENARIOS) cnt[s][f] = ts.map(() => ({ preserved: 0, flips: new Array<number>(nPairs).fill(0) }));
  }
  const total = samples.length;
  samples.forEach((smp, i) => {
    for (const s of STOP_SCENARIOS) {
      ts.forEach((t, ti) => {
        const results = SHIELD_RANK.map((m, mi) =>
          computeShieldedDose(m, t * smp.kShield[s][mi]!, smp.W, pd, { tissueStoppingScale: smp.kTissue }),
        );
        for (const f of FLUX_SCENARIOS) {
          const H = results.map((r) => applyFlux(r, smp.flux[f]).H);
          const c = cnt[s][f][ti]!;
          let ok = true;
          for (let p = 0; p < nPairs; p++) {
            if (!(H[p]! < H[p + 1]!)) {
              c.flips[p]!++;
              ok = false;
            }
          }
          if (ok) c.preserved++;
        }
      });
    }
    if (onProgress) onProgress(i + 1, total);
  });
  const preserved = {} as RankingResult['preserved'];
  const pairFlips = {} as RankingResult['pairFlips'];
  for (const s of STOP_SCENARIOS) {
    preserved[s] = {} as Record<FluxScenario, Record<string, number>>;
    pairFlips[s] = {} as Record<FluxScenario, Record<string, Record<string, number>>>;
    for (const f of FLUX_SCENARIOS) {
      preserved[s][f] = {};
      pairFlips[s][f] = {};
      ts.forEach((t, ti) => {
        const c = cnt[s][f][ti]!;
        preserved[s][f][String(t)] = c.preserved / total;
        pairFlips[s][f][String(t)] = Object.fromEntries(RANK_PAIRS.map((p, pi) => [p, c.flips[pi]! / total]));
      });
    }
  }
  return { n: cfg.n, seed: cfg.seed, thicknesses: [...ts], preserved, pairFlips };
}

/** Minimum preserved fraction over flux scenarios and thicknesses for one shield scenario. */
export function minPreserved(r: RankingResult, stop: StopScenario): { value: number; t: number; flux: FluxScenario } {
  let best = { value: Infinity, t: NaN, flux: 'correlated' as FluxScenario };
  for (const f of FLUX_SCENARIOS)
    for (const t of r.thicknesses) {
      const v = r.preserved[stop][f][String(t)]!;
      if (v < best.value) best = { value: v, t, flux: f };
    }
  return best;
}

/** P1 holds: in the verdict scenario (independent shield S) the ranking survives in ≥ threshold of samples at every t and in both flux scenarios. */
export function p1HoldsFrom(r: RankingResult, threshold = 0.95): boolean {
  return minPreserved(r, 'independent').value >= threshold;
}

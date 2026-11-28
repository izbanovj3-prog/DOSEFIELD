/**
 * Monte-Carlo input-uncertainty study (audit step (c)). The distributions are the ones fixed
 * before the first run in evidence/uq_mc/ASSUMPTIONS.md — change them only together with that
 * file and a reason. This module adds an analysis; it does not change any reported number or
 * the ±20.5% quadrature band in uncertainty.ts.
 *
 * Scope: primaries mode, aluminium shell, the MSL/RAD comparison point. Model-form error (the
 * untransported secondary field), fragmentation and geometry are NOT sampled here.
 *
 * How each input enters (exact, no linearisation):
 *  - GCR flux: in primaries mode the dose is linear in each species' flux, so one engine call
 *    gives the per-species doses and any set of flux factors is applied as Σ_Z f_Z·H_Z.
 *  - tissue stopping power: the opt-in `tissueStoppingScale` of computeShieldedDose.
 *  - shield stopping power: scaling S_shield by k gives R_k(E) = R(E)/k and leaves the Jacobian
 *    S(E_in)/S(E_out) unchanged, so it is identical to scaling the areal density by k
 *    (test/monteCarlo.test.ts checks the premise on the range table).
 *  - W and areal density: engine arguments.
 */
import { computeShieldedDose } from '../dose/shieldedDose.js';
import type { DoseResult } from '../dose/doseModel.js';

/** Flux width per species group (fraction), see ASSUMPTIONS.md table row 1. */
export const FLUX_SIGMA_BY_GROUP = {
  H: 0.2, // Norbury et al. 2018, Table 1, hydrogen full spectrum
  He: 0.028, // Norbury et al. 2018, helium ≤ 2.8%
  Li: 0.32, // Whitman et al. 2019, Table 2 (as transcribed in uncertainty.ts)
  Be: 0.29,
  B: 0.16,
  C: 0.082,
  N: 0.042,
  O: 0.065,
  Z9plus: 0.2, // no published comparison: ASSUMPTION
} as const;
export type FluxGroup = keyof typeof FLUX_SIGMA_BY_GROUP;
export const FLUX_GROUPS = Object.keys(FLUX_SIGMA_BY_GROUP) as FluxGroup[];

export function fluxGroupOf(Z: number): FluxGroup {
  const g: FluxGroup[] = ['H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O'];
  return Z >= 9 ? 'Z9plus' : g[Z - 1]!;
}

export interface McConfig {
  seed: number;
  n: number;
  /** relative 1σ-equivalent width of the stopping power, tissue (water) and shield (Al) */
  sigmaTissue: number;
  sigmaShield: number;
  /** uniform range of W */
  W: [number, number];
  /** triangular areal density [low, mode, high], g/cm² */
  t: [number, number, number];
  /** flux widths per group; set all to 0 to switch the flux off */
  fluxSigma: Record<FluxGroup, number>;
  /** which inputs are sampled; the others stay at their central value */
  vary: { flux: boolean; tissue: boolean; shield: boolean; W: boolean; t: boolean };
  /** central values (the headline configuration) */
  centralW: number;
  centralT: number;
  perDecade?: number;
}

/** mulberry32: small, deterministic, good enough for 10⁴ samples. Returns floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normal by Box–Muller (one value per call; the second is discarded for simplicity). */
export function standardNormal(rng: () => number): number {
  let u = 0;
  while (u === 0) u = rng();
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function triangular(rng: () => number, lo: number, mode: number, hi: number): number {
  const u = rng();
  const c = (mode - lo) / (hi - lo);
  return u < c ? lo + Math.sqrt(u * (hi - lo) * (mode - lo)) : hi - Math.sqrt((1 - u) * (hi - lo) * (hi - mode));
}

/** One draw of the non-flux inputs. */
export interface PhysicsSample {
  kTissue: number;
  kShield: number;
  W: number;
  t: number;
}

/** One draw of the flux factor of every group, under both correlation scenarios. */
export interface FluxSample {
  correlated: Record<FluxGroup, number>;
  independent: Record<FluxGroup, number>;
}

const clip0 = (x: number) => (x > 0 ? x : 0);

/**
 * Draws all samples first, in a fixed order, so the stream does not depend on which inputs are
 * varied: each sample always consumes the same number of random values.
 */
export function drawSamples(cfg: McConfig): { physics: PhysicsSample[]; flux: FluxSample[] } {
  const rng = mulberry32(cfg.seed);
  const physics: PhysicsSample[] = [];
  const flux: FluxSample[] = [];
  for (let i = 0; i < cfg.n; i++) {
    const zT = standardNormal(rng);
    const zS = standardNormal(rng);
    const uW = rng();
    const tDraw = triangular(rng, cfg.t[0], cfg.t[1], cfg.t[2]);
    const zCommon = standardNormal(rng);
    const zGroup = FLUX_GROUPS.map(() => standardNormal(rng));
    physics.push({
      kTissue: cfg.vary.tissue ? clip0(1 + cfg.sigmaTissue * zT) : 1,
      kShield: cfg.vary.shield ? clip0(1 + cfg.sigmaShield * zS) : 1,
      W: cfg.vary.W ? cfg.W[0] + uW * (cfg.W[1] - cfg.W[0]) : cfg.centralW,
      t: cfg.vary.t ? tDraw : cfg.centralT,
    });
    const corr = {} as Record<FluxGroup, number>;
    const ind = {} as Record<FluxGroup, number>;
    FLUX_GROUPS.forEach((g, j) => {
      const s = cfg.vary.flux ? cfg.fluxSigma[g] : 0;
      corr[g] = clip0(1 + s * zCommon);
      ind[g] = clip0(1 + s * zGroup[j]!);
    });
    flux.push({ correlated: corr, independent: ind });
  }
  return { physics, flux };
}

/** The engine call for one physics sample (shield stopping enters as areal density × k). */
export function evaluatePhysics(p: PhysicsSample, perDecade = 100): DoseResult {
  return computeShieldedDose('aluminum', p.t * p.kShield, p.W, perDecade, { tissueStoppingScale: p.kTissue });
}

/** Apply flux factors to one engine result. Exact in primaries mode (dose linear in flux). */
export function applyFlux(r: DoseResult, f: Record<FluxGroup, number>): { D: number; H: number; Q: number } {
  let D = 0;
  let H = 0;
  for (const s of r.perSpecies) {
    const k = f[fluxGroupOf(s.Z)];
    D += k * s.dose_mGy_day;
    H += k * s.doseEq_mSv_day;
  }
  return { D, H, Q: D > 0 ? H / D : 0 };
}

export interface McOutcome {
  correlated: { D: number[]; H: number[]; Q: number[] };
  independent: { D: number[]; H: number[]; Q: number[] };
}

export function runMonteCarlo(cfg: McConfig): McOutcome {
  const { physics, flux } = drawSamples(cfg);
  const out: McOutcome = { correlated: { D: [], H: [], Q: [] }, independent: { D: [], H: [], Q: [] } };
  // inputs 2–5 all fixed → one engine call serves every sample
  const physicsVaries = cfg.vary.tissue || cfg.vary.shield || cfg.vary.W || cfg.vary.t;
  const fixed = physicsVaries ? null : evaluatePhysics(physics[0]!, cfg.perDecade);
  for (let i = 0; i < cfg.n; i++) {
    const r = fixed ?? evaluatePhysics(physics[i]!, cfg.perDecade);
    for (const mode of ['correlated', 'independent'] as const) {
      const v = applyFlux(r, flux[i]![mode]);
      out[mode].D.push(v.D);
      out[mode].H.push(v.H);
      out[mode].Q.push(v.Q);
    }
  }
  return out;
}

export interface Summary {
  mean: number;
  sd: number;
  median: number;
  p2_5: number;
  p16: number;
  p84: number;
  p97_5: number;
  /** (p84 − p16) / (2·median): relative 1σ-equivalent half-width */
  relHalfWidth68: number;
  /** sd / mean */
  relSd: number;
}

export function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
}

export function summarize(xs: number[]): Summary {
  const n = xs.length;
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1));
  const s = [...xs].sort((a, b) => a - b);
  const median = quantile(s, 0.5);
  const p16 = quantile(s, 0.16);
  const p84 = quantile(s, 0.84);
  return {
    mean,
    sd,
    median,
    p2_5: quantile(s, 0.025),
    p16,
    p84,
    p97_5: quantile(s, 0.975),
    relHalfWidth68: (p84 - p16) / (2 * median),
    relSd: sd / mean,
  };
}

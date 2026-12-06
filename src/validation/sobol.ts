/**
 * Variance-based global sensitivity (Sobol indices), pre-registration prereg/04_sobol.md.
 *
 * Design: Saltelli radial-free "A, B, AB_i" scheme on the unit hypercube. A and B are N × d
 * matrices of independent uniforms; AB_g is A with the columns of group g taken from B.
 *   first order  S_g  = mean(f_B · (f_ABg − f_A)) / V          (Saltelli et al. 2010)
 *   total        ST_g = mean((f_A − f_ABg)²) / (2V)            (Jansen 1999)
 *   V = variance of the concatenated f_A and f_B.
 * Confidence intervals: row bootstrap (resample the N rows with replacement), percentile.
 *
 * The RAD-point study (`runSobolRad`) maps a unit row to the distributions of
 * evidence/uq_mc/ASSUMPTIONS.md through inverse CDFs, evaluates the existing engine
 * (`evaluatePhysics`) and applies the flux exactly (`applyFlux`). The physics columns are shared
 * by both flux scenarios, so the engine calls are shared too, and AB_flux reuses the engine
 * result of A (only the flux columns differ). Nothing here changes a reported number.
 */
import { mulberry32, triangular, evaluatePhysics, applyFlux, FLUX_GROUPS, type FluxGroup } from './monteCarlo.js';
import { buildRadMcConfig } from './mcDeficit.js';

// ---------------------------------------------------------------------------------------------
// Inverse CDFs.

const ACK_A = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
const ACK_B = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
const ACK_C = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
const ACK_D = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];

/** Inverse of the standard normal CDF (Acklam's rational approximation, relative error < 1.2e-9). */
export function normalInv(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const pLow = 0.02425;
  const [a0, a1, a2, a3, a4, a5] = ACK_A as [number, number, number, number, number, number];
  const [b0, b1, b2, b3, b4] = ACK_B as [number, number, number, number, number];
  const [c0, c1, c2, c3, c4, c5] = ACK_C as [number, number, number, number, number, number];
  const [d0, d1, d2, d3] = ACK_D as [number, number, number, number];
  if (p < pLow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c0 * q + c1) * q + c2) * q + c3) * q + c4) * q + c5) / ((((d0 * q + d1) * q + d2) * q + d3) * q + 1);
  }
  if (p > 1 - pLow) {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c0 * q + c1) * q + c2) * q + c3) * q + c4) * q + c5) / ((((d0 * q + d1) * q + d2) * q + d3) * q + 1);
  }
  const q = p - 0.5;
  const r = q * q;
  return ((((((a0 * r + a1) * r + a2) * r + a3) * r + a4) * r + a5) * q) / (((((b0 * r + b1) * r + b2) * r + b3) * r + b4) * r + 1);
}

/** Inverse CDF of the triangular distribution: the existing sampler fed a fixed uniform u. */
export function triangularInv(u: number, lo: number, mode: number, hi: number): number {
  return triangular(() => u, lo, mode, hi);
}

// ---------------------------------------------------------------------------------------------
// Test function.

/** Ishigami function, x already in [−π, π]³. Analytic S = (0.3139, 0.4424, 0), ST = (0.5576, 0.4424, 0.2437) for a = 7, b = 0.1. */
export function ishigami(x: number[], a = 7, b = 0.1): number {
  const [x1, x2, x3] = x as [number, number, number];
  return Math.sin(x1) + a * Math.sin(x2) ** 2 + b * x3 ** 4 * Math.sin(x1);
}

/** Ishigami on the unit cube: u ∈ [0, 1)³ → x = −π + 2π·u. */
export function ishigamiUnit(u: number[], a = 7, b = 0.1): number {
  return ishigami(u.map((v) => -Math.PI + 2 * Math.PI * v), a, b);
}

export const ISHIGAMI_ANALYTIC = { S: [0.3139, 0.4424, 0], ST: [0.5576, 0.4424, 0.2437] } as const;

// ---------------------------------------------------------------------------------------------
// Saltelli design and estimators.

export interface SaltelliDesign {
  A: number[][];
  B: number[][];
  /** AB[g] = A with the columns of groups[g] taken from B */
  AB: number[][][];
  groups: number[][];
}

/**
 * A and B from one mulberry32 stream: row by row, the first d uniforms of a row go to A and the
 * next d to B. `groups` defaults to one group per column.
 */
export function saltelliMatrices(N: number, d: number, seed: number, groups?: number[][]): SaltelliDesign {
  const g = groups ?? Array.from({ length: d }, (_, i) => [i]);
  const rng = mulberry32(seed);
  const A: number[][] = [];
  const B: number[][] = [];
  for (let r = 0; r < N; r++) {
    const a: number[] = [];
    const b: number[] = [];
    for (let j = 0; j < d; j++) a.push(rng());
    for (let j = 0; j < d; j++) b.push(rng());
    A.push(a);
    B.push(b);
  }
  const AB = g.map((cols) =>
    A.map((row, r) => {
      const x = [...row];
      for (const c of cols) x[c] = B[r]![c]!;
      return x;
    }),
  );
  return { A, B, AB, groups: g };
}

function indicesFromRows(fA: number[], fB: number[], fAB: number[][], rows: ArrayLike<number>): { S: number[]; ST: number[] } {
  const n = rows.length;
  let mean = 0;
  for (let k = 0; k < n; k++) mean += fA[rows[k]!]! + fB[rows[k]!]!;
  mean /= 2 * n;
  let V = 0;
  for (let k = 0; k < n; k++) V += (fA[rows[k]!]! - mean) ** 2 + (fB[rows[k]!]! - mean) ** 2;
  V /= 2 * n;
  const S: number[] = [];
  const ST: number[] = [];
  for (const fg of fAB) {
    let s = 0;
    let st = 0;
    for (let k = 0; k < n; k++) {
      const r = rows[k]!;
      const a = fA[r]!;
      const ab = fg[r]!;
      s += fB[r]! * (ab - a);
      st += (a - ab) ** 2;
    }
    S.push(V > 0 ? s / n / V : 0);
    ST.push(V > 0 ? st / n / (2 * V) : 0);
  }
  return { S, ST };
}

/** Saltelli 2010 first-order and Jansen 1999 total indices from the model evaluations. */
export function sobolFromEvaluations(fA: number[], fB: number[], fAB: number[][]): { S: number[]; ST: number[] } {
  const rows = Array.from({ length: fA.length }, (_, i) => i);
  return indicesFromRows(fA, fB, fAB, rows);
}

/** Percentile bootstrap over rows; each call with the same seed resamples the same rows. */
export function bootstrapSobol(
  fA: number[],
  fB: number[],
  fAB: number[][],
  nBoot: number,
  seed: number,
): { S_ci: [number, number][]; ST_ci: [number, number][] } {
  const n = fA.length;
  const rng = mulberry32(seed);
  const G = fAB.length;
  const Ss: number[][] = Array.from({ length: G }, () => []);
  const STs: number[][] = Array.from({ length: G }, () => []);
  const rows = new Uint32Array(n);
  for (let b = 0; b < nBoot; b++) {
    for (let k = 0; k < n; k++) rows[k] = Math.floor(rng() * n);
    const r = indicesFromRows(fA, fB, fAB, rows);
    for (let g = 0; g < G; g++) {
      Ss[g]!.push(r.S[g]!);
      STs[g]!.push(r.ST[g]!);
    }
  }
  const pct = (xs: number[]): [number, number] => {
    const s = [...xs].sort((a, b) => a - b);
    const q = (p: number) => {
      const pos = (s.length - 1) * p;
      const lo = Math.floor(pos);
      const hi = Math.ceil(pos);
      return s[lo]! + (s[hi]! - s[lo]!) * (pos - lo);
    };
    return [q(0.025), q(0.975)];
  };
  return { S_ci: Ss.map(pct), ST_ci: STs.map(pct) };
}

export interface SobolResult {
  S: number[];
  ST: number[];
  S_ci: [number, number][];
  ST_ci: [number, number][];
  N: number;
  evaluations: number;
}

/**
 * Sobol indices of a scalar f on the unit hypercube [0, 1)^k. `groups` (default: one per column)
 * defines the inputs whose indices are returned. With nBoot = 0 the intervals are empty.
 */
export function sobolIndices(
  f: (x: number[]) => number,
  k: number,
  N: number,
  seed: number,
  opts: { nBoot?: number; groups?: number[][]; bootSeed?: number } = {},
): SobolResult {
  const design = saltelliMatrices(N, k, seed, opts.groups);
  const fA = design.A.map(f);
  const fB = design.B.map(f);
  const fAB = design.AB.map((M) => M.map(f));
  const { S, ST } = sobolFromEvaluations(fA, fB, fAB);
  const nBoot = opts.nBoot ?? 1000;
  const ci = nBoot > 0 ? bootstrapSobol(fA, fB, fAB, nBoot, opts.bootSeed ?? seed + 1) : { S_ci: [], ST_ci: [] };
  return { S, ST, S_ci: ci.S_ci, ST_ci: ci.ST_ci, N, evaluations: N * (2 + design.groups.length) };
}

/** Ishigami gate of prereg/04: every index within ±tol of the analytic value. */
export function ishigamiGate(N: number, seed: number, tol = 0.02): { passed: boolean; S: number[]; ST: number[]; maxAbsErr: number; N: number } {
  const r = sobolIndices((u) => ishigamiUnit(u), 3, N, seed, { nBoot: 0 });
  let maxAbsErr = 0;
  for (let i = 0; i < 3; i++) {
    maxAbsErr = Math.max(maxAbsErr, Math.abs(r.S[i]! - ISHIGAMI_ANALYTIC.S[i]!), Math.abs(r.ST[i]! - ISHIGAMI_ANALYTIC.ST[i]!));
  }
  return { passed: maxAbsErr <= tol, S: r.S, ST: r.ST, maxAbsErr, N };
}

// ---------------------------------------------------------------------------------------------
// The RAD-point study.

export const SOBOL_INPUTS = ['flux', 'tissue', 'shield', 'W', 't'] as const;
export type SobolInput = (typeof SOBOL_INPUTS)[number];
export const SOBOL_OUTPUTS = ['H', 'D', 'Q'] as const;
export type SobolOutput = (typeof SOBOL_OUTPUTS)[number];
export type FluxScenario = 'correlated' | 'independent';

/**
 * Columns of the unit row: 0 = common flux normal (correlated scenario), 1…9 = one normal per
 * flux group (independent scenario), 10 = tissue S, 11 = shield S, 12 = W, 13 = t.
 */
export const RAD_DIM = 1 + FLUX_GROUPS.length + 4;
const COL_TISSUE = 1 + FLUX_GROUPS.length;
const COL_SHIELD = COL_TISSUE + 1;
const COL_W = COL_TISSUE + 2;
const COL_T = COL_TISSUE + 3;
/** design groups: [flux-correlated, flux-independent, tissue, shield, W, t] */
const RAD_GROUPS: number[][] = [[0], FLUX_GROUPS.map((_, j) => 1 + j), [COL_TISSUE], [COL_SHIELD], [COL_W], [COL_T]];

const clip0 = (x: number) => (x > 0 ? x : 0);
// mulberry32 can return exactly 0, where the normal inverse is −∞; nudge it inside (0, 1)
const open01 = (u: number) => (u > 0 ? u : 2 ** -33);

export interface SobolRadScenario {
  /** per output, per input (SOBOL_INPUTS order) */
  S: Record<SobolOutput, number[]>;
  ST: Record<SobolOutput, number[]>;
  S_ci: Record<SobolOutput, [number, number][]>;
  ST_ci: Record<SobolOutput, [number, number][]>;
  sumS: Record<SobolOutput, number>;
  variance: Record<SobolOutput, number>;
  mean: Record<SobolOutput, number>;
}

export interface SobolRadResult {
  N: number;
  seed: number;
  bootSeed: number;
  nBoot: number;
  engineCalls: number;
  scenarios: Record<FluxScenario, SobolRadScenario>;
}

export function runSobolRad(opts: {
  N: number;
  seed: number;
  bootSeed: number;
  nBoot: number;
  perDecade?: number;
  onProgress?: (done: number, total: number) => void;
}): SobolRadResult {
  const cfg = buildRadMcConfig(opts.seed, opts.N);
  const design = saltelliMatrices(opts.N, RAD_DIM, opts.seed, RAD_GROUPS);
  const physicsOf = (u: number[]) => ({
    kTissue: clip0(1 + cfg.sigmaTissue * normalInv(open01(u[COL_TISSUE]!))),
    kShield: clip0(1 + cfg.sigmaShield * normalInv(open01(u[COL_SHIELD]!))),
    W: cfg.W[0] + u[COL_W]! * (cfg.W[1] - cfg.W[0]),
    t: triangularInv(u[COL_T]!, cfg.t[0], cfg.t[1], cfg.t[2]),
  });
  const fluxOf = (u: number[], scen: FluxScenario): Record<FluxGroup, number> => {
    const f = {} as Record<FluxGroup, number>;
    FLUX_GROUPS.forEach((g, j) => {
      const z = normalInv(open01(scen === 'correlated' ? u[0]! : u[1 + j]!));
      f[g] = clip0(1 + cfg.fluxSigma[g] * z);
    });
    return f;
  };

  // engine calls: A, B and the four physics AB matrices; AB_flux shares A's physics columns
  const physicsMatrices = [design.A, design.B, design.AB[2]!, design.AB[3]!, design.AB[4]!, design.AB[5]!];
  const total = physicsMatrices.length * opts.N;
  let done = 0;
  const engine = physicsMatrices.map((M) =>
    M.map((u) => {
      const r = evaluatePhysics(physicsOf(u), opts.perDecade ?? 100);
      done++;
      if (opts.onProgress && done % 256 === 0) opts.onProgress(done, total);
      return r;
    }),
  );
  const [rA, rB, rTissue, rShield, rW, rT] = engine as [typeof engine[0], typeof engine[0], typeof engine[0], typeof engine[0], typeof engine[0], typeof engine[0]];

  const scenarios = {} as Record<FluxScenario, SobolRadScenario>;
  for (const scen of ['correlated', 'independent'] as const) {
    const fluxGroupIdx = scen === 'correlated' ? 0 : 1;
    const evalM = (results: typeof rA, M: number[][]) => results.map((r, i) => applyFlux(r, fluxOf(M[i]!, scen)));
    const yA = evalM(rA, design.A);
    const yB = evalM(rB, design.B);
    const yAB = [
      evalM(rA, design.AB[fluxGroupIdx]!), // flux: A's physics, B's flux columns
      evalM(rTissue, design.AB[2]!),
      evalM(rShield, design.AB[3]!),
      evalM(rW, design.AB[4]!),
      evalM(rT, design.AB[5]!),
    ];
    const sc: SobolRadScenario = { S: {} as any, ST: {} as any, S_ci: {} as any, ST_ci: {} as any, sumS: {} as any, variance: {} as any, mean: {} as any };
    for (const out of SOBOL_OUTPUTS) {
      const fA = yA.map((y) => y[out]);
      const fB = yB.map((y) => y[out]);
      const fAB = yAB.map((ys) => ys.map((y) => y[out]));
      const { S, ST } = sobolFromEvaluations(fA, fB, fAB);
      const ci = bootstrapSobol(fA, fB, fAB, opts.nBoot, opts.bootSeed);
      const all = [...fA, ...fB];
      const m = all.reduce((a, b) => a + b, 0) / all.length;
      sc.S[out] = S;
      sc.ST[out] = ST;
      sc.S_ci[out] = ci.S_ci;
      sc.ST_ci[out] = ci.ST_ci;
      sc.sumS[out] = S.reduce((a, b) => a + b, 0);
      sc.mean[out] = m;
      sc.variance[out] = all.reduce((a, b) => a + (b - m) ** 2, 0) / all.length;
    }
    scenarios[scen] = sc;
  }
  return { N: opts.N, seed: opts.seed, bootSeed: opts.bootSeed, nBoot: opts.nBoot, engineCalls: total, scenarios };
}

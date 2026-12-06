/**
 * Statistics of the stopping-power deviation from NIST PSTAR (pre-registration
 * prereg/01_pstar_stats.md). Pure analysis of numbers the model already computes: the deviation
 * at each tabulated point is the same signed quantity reproduce_paper1.ts reports; nothing in the
 * model is changed or fitted.
 *
 * Per shield material and energy range (low 1 ≤ E < 10 MeV, high 10 ≤ E ≤ 1000 MeV): bias, MAE,
 * RMSE, max |δ| and where it occurs. Per material over all points: ordinary least squares
 * δ = a + b·ln(E / 1 MeV), slope standard error, Student-t 95 % interval, R².
 */
import { electronicMassStoppingPower } from '../physics/stoppingPower.js';
import { MATERIALS } from '../physics/materials.js';
import { PSTAR_DATASETS } from '../../data/pstar/index.js';
import { computeNistStoppingSummary, NIST_SOLID_REGION_MEV } from './validationSummary.js';

// ---------------------------------------------------------------------------------------------
// Special functions: log-gamma, regularized incomplete beta, Student-t CDF and quantile.

const LANCZOS = [
  676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905,
  -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
];

/** ln Γ(x) for x > 0 (Lanczos, g = 7, n = 9; relative error ~1e-15). */
export function logGamma(x: number): number {
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
  const z = x - 1;
  let a = 0.99999999999980993;
  const t = z + 7.5;
  for (let i = 0; i < LANCZOS.length; i++) a += LANCZOS[i]! / (z + i + 1);
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(a);
}

/** Continued fraction for the incomplete beta function (modified Lentz). */
function betaContinuedFraction(x: number, a: number, b: number): number {
  const TINY = 1e-300;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < TINY) d = TINY;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 1000; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-15) break;
  }
  return h;
}

/** Regularized incomplete beta I_x(a, b). */
export function regularizedIncompleteBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const lnFront = logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x);
  const front = Math.exp(lnFront);
  return x < (a + 1) / (a + b + 2)
    ? (front * betaContinuedFraction(x, a, b)) / a
    : 1 - (front * betaContinuedFraction(1 - x, b, a)) / b;
}

/** Student-t cumulative distribution function with `df` degrees of freedom. */
export function studentTCdf(t: number, df: number): number {
  const tail = 0.5 * regularizedIncompleteBeta(df / (df + t * t), df / 2, 0.5);
  return t >= 0 ? 1 - tail : tail;
}

/** Quantile of the Student-t distribution: the t with P(T ≤ t) = p (bisection on the CDF). */
export function studentTQuantile(p: number, df: number): number {
  if (!(p > 0 && p < 1)) throw new RangeError(`p must be in (0, 1), got ${p}`);
  if (!(df > 0)) throw new RangeError(`df must be > 0, got ${df}`);
  if (p === 0.5) return 0;
  if (p < 0.5) return -studentTQuantile(1 - p, df);
  let lo = 0;
  let hi = 1;
  while (studentTCdf(hi, df) < p) hi *= 2;
  for (let i = 0; i < 200 && hi - lo > 1e-14 * Math.max(1, hi); i++) {
    const mid = 0.5 * (lo + hi);
    if (studentTCdf(mid, df) < p) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

// ---------------------------------------------------------------------------------------------
// Ordinary least squares y = intercept + slope·x.

export interface Regression {
  slope: number;
  intercept: number;
  slopeSE: number;
  slopeCI95: [number, number];
  r2: number;
  n: number;
}

export function linearRegression(x: number[], y: number[]): Regression {
  const n = x.length;
  if (n !== y.length) throw new RangeError('x and y must have the same length');
  if (n < 3) throw new RangeError('need at least 3 points for a slope interval');
  const mx = x.reduce((a, b) => a + b, 0) / n;
  const my = y.reduce((a, b) => a + b, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i]! - mx;
    const dy = y[i]! - my;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }
  if (!(sxx > 0)) throw new RangeError('x has no spread');
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  let sse = 0;
  for (let i = 0; i < n; i++) sse += (y[i]! - intercept - slope * x[i]!) ** 2;
  const slopeSE = Math.sqrt(sse / (n - 2) / sxx);
  const tq = studentTQuantile(0.975, n - 2);
  const r2 = syy > 0 ? 1 - sse / syy : 1;
  return { slope, intercept, slopeSE, slopeCI95: [slope - tq * slopeSE, slope + tq * slopeSE], r2, n };
}

// ---------------------------------------------------------------------------------------------
// The pre-registered analysis.

export const PSTAR_STATS_MATERIALS = Object.keys(PSTAR_DATASETS) as (keyof typeof PSTAR_DATASETS)[];

export interface DeviationPoint {
  material: string;
  E_MeV: number;
  S_model: number;
  S_pstar: number;
  /** signed deviation, % */
  dev_pct: number;
}

export interface RangeStats {
  n: number;
  bias: number;
  mae: number;
  rmse: number;
  maxAbs: number;
  maxAbsEnergyMeV: number;
}

export interface MaterialStats {
  material: string;
  lo: RangeStats;
  hi: RangeStats;
  regression: Regression;
  /** slope < 0 and the upper end of its 95 % interval < 0 */
  slopeNegative: boolean;
}

export interface PstarStats {
  points: DeviationPoint[];
  materials: MaterialStats[];
  maxAbsPct_ge10: number;
  maxAbsPct_all: number;
  maxEnergyMeV_ge10: number;
  maxMaterial_ge10: string;
  maxEnergyMeV_all: number;
  maxMaterial_all: string;
  slopeNegativeAll: boolean;
  /** computeNistStoppingSummary() for the control */
  control: { maxSolidPct: number; maxAllPct: number; matches: boolean };
  tCritical: number;
}

function rangeStats(pts: DeviationPoint[]): RangeStats {
  const n = pts.length;
  let bias = 0;
  let mae = 0;
  let ms = 0;
  let maxAbs = -1;
  let maxAbsEnergyMeV = NaN;
  for (const p of pts) {
    bias += p.dev_pct;
    mae += Math.abs(p.dev_pct);
    ms += p.dev_pct ** 2;
    if (Math.abs(p.dev_pct) > maxAbs) {
      maxAbs = Math.abs(p.dev_pct);
      maxAbsEnergyMeV = p.E_MeV;
    }
  }
  return { n, bias: bias / n, mae: mae / n, rmse: Math.sqrt(ms / n), maxAbs, maxAbsEnergyMeV };
}

export function computePstarStats(): PstarStats {
  const points: DeviationPoint[] = [];
  const materials: MaterialStats[] = [];
  for (const key of PSTAR_STATS_MATERIALS) {
    const mat = MATERIALS[key]!;
    const pts: DeviationPoint[] = PSTAR_DATASETS[key].points.map((p) => {
      const S = electronicMassStoppingPower(p.T_MeV, mat);
      return { material: key, E_MeV: p.T_MeV, S_model: S, S_pstar: p.electronic, dev_pct: ((S - p.electronic) / p.electronic) * 100 };
    });
    points.push(...pts);
    const lo = pts.filter((p) => p.E_MeV >= 1 && p.E_MeV < NIST_SOLID_REGION_MEV);
    const hi = pts.filter((p) => p.E_MeV >= NIST_SOLID_REGION_MEV && p.E_MeV <= 1000);
    const regression = linearRegression(
      pts.map((p) => Math.log(p.E_MeV / 1)),
      pts.map((p) => p.dev_pct),
    );
    materials.push({
      material: key,
      lo: rangeStats(lo),
      hi: rangeStats(hi),
      regression,
      slopeNegative: regression.slope < 0 && regression.slopeCI95[1] < 0,
    });
  }
  const argmax = (pts: DeviationPoint[]) => pts.reduce((best, p) => (Math.abs(p.dev_pct) > Math.abs(best.dev_pct) ? p : best));
  const ge10 = argmax(points.filter((p) => p.E_MeV >= NIST_SOLID_REGION_MEV));
  const all = argmax(points);
  const nist = computeNistStoppingSummary();
  const maxAbsPct_ge10 = Math.abs(ge10.dev_pct);
  const maxAbsPct_all = Math.abs(all.dev_pct);
  return {
    points,
    materials,
    maxAbsPct_ge10,
    maxAbsPct_all,
    maxEnergyMeV_ge10: ge10.E_MeV,
    maxMaterial_ge10: ge10.material,
    maxEnergyMeV_all: all.E_MeV,
    maxMaterial_all: all.material,
    slopeNegativeAll: materials.every((m) => m.slopeNegative),
    control: {
      maxSolidPct: nist.maxSolidPct,
      maxAllPct: nist.maxAllPct,
      // the prereg control: 1.554 % (≥ 10 MeV) and 4.026 % (all E) within 0.001
      matches:
        Math.abs(maxAbsPct_ge10 - nist.maxSolidPct) < 1e-9 &&
        Math.abs(maxAbsPct_all - nist.maxAllPct) < 1e-9 &&
        Math.abs(maxAbsPct_ge10 - 1.554) <= 0.001 &&
        Math.abs(maxAbsPct_all - 4.026) <= 0.001,
    },
    tCritical: studentTQuantile(0.975, 8),
  };
}

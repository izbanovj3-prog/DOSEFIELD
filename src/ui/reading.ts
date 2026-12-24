/**
 * How the views read the calculated numbers: interpolation between the worker's own nodes, sums and
 * comparisons. No dose is computed here, and nothing touches the page, so the tests can load it.
 */
import { MATERIALS } from '../physics/materials.js'; // read-only: cited densities
import { HALF_INTERACTED_GCM2, beyondHalfInteracted } from '../validation/applicability.js';
import type { SpectrumData } from './spectrum.js';

export const MATS = ['aluminum', 'polyethylene', 'water', 'hydrogen', 'methane'] as const;
export type Mat = (typeof MATS)[number];
export type Quantity = 'H' | 'D' | 'Q';
/** One node of a dose-vs-thickness curve: the part of dose.worker.ts's CurvePoint the views use. */
export type Reading = { t: number } & Record<Quantity, number>;
type Curves = Record<string, Reading[]>;

/** The calculated curves end here, g/cm² (T_MAX of dose.worker.ts). */
export const CURVE_END = 40;
export const rho = (k: Mat): number => MATERIALS[k]!.density;
/** linear thickness, cm: display only, the dose depends on areal density */
export const cm = (k: Mat, t: number): number => t / rho(k);
/** The 3D drawing shows a layer up to this depth and says so when the real one is deeper. */
export const DRAW_MAX_CM = 19.2;

/** Areal density past which the app calls a single-layer value a rough estimate. */
export const roughFrom = (k: Mat): number => HALF_INTERACTED_GCM2[k]!;
export const isRough = (k: Mat, t: number): boolean => beyondHalfInteracted([{ material: k, thickness: t }]);

/** A curve at any areal density: linear between the worker's 1 g/cm² nodes, as main.ts reads it. */
export function at(pts: Reading[], t: number, q: Quantity = 'H'): number {
  const last = pts.length - 1;
  if (t <= pts[0]!.t) return pts[0]![q];
  if (t >= pts[last]!.t) return pts[last]![q];
  const step = pts[1]!.t - pts[0]!.t;
  const i = Math.min(last - 1, Math.floor((t - pts[0]!.t) / step));
  const a = pts[i]!;
  const b = pts[i + 1]!;
  return a[q] + ((b[q] - a[q]) * (t - a.t)) / (b.t - a.t);
}

/** Where hydrogen saves most against aluminium at equal areal density, over the worker's nodes. */
export function bestSaving(c: Curves): { pct: number; t: number } {
  let best = { pct: 0, t: 0 };
  c.hydrogen!.forEach((p, i) => {
    const pct = (1 - p.H / c.aluminum![i]!.H) * 100;
    if (pct > best.pct) best = { pct, t: p.t };
  });
  return best;
}

export const IONS = ['Fe', 'O', 'H', 'C', 'He'] as const;
export type Ion = (typeof IONS)[number];
/** Composite Simpson over the uniform log-energy nodes of the worker's spectrum (a common factor cancels). */
function simpson(v: number[]): number {
  const n = v.length - 1;
  let s = 0;
  for (let i = 0; i <= n; i++) s += (i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2) * v[i]!;
  return s;
}
/** Share of the unshielded dose equivalent per tracked ion, largest first, and everything else last. */
export function ionShares(s: SpectrumData): { ion: Ion | 'rest'; share: number }[] {
  const all = simpson(s.total);
  const out: { ion: Ion | 'rest'; share: number }[] = IONS.map((ion) => ({ ion, share: simpson(s.perIon[ion]!) / all }));
  out.sort((a, b) => b.share - a.share);
  return [...out, { ion: 'rest', share: 1 - out.reduce((a, x) => a + x.share, 0) }];
}

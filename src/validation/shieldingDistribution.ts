/**
 * Dose behind a distribution of areal density over the solid angle (audit step (a)); the family
 * of distributions is fixed in evidence/shell_distribution/ASSUMPTIONS.md.
 *
 * Straight-ahead CSDA with an isotropic field: each ray contributes 1/(4π) of the uniform-shell
 * dose at that ray's areal density, so for a distribution p(t) over the full solid angle
 *   D = ∫ p(t)·D_shell(t) dt,   H = ∫ p(t)·H_shell(t) dt,   ⟨Q⟩ = H/D.
 * No new physics: D_shell, H_shell are the existing engines. This module adds an analysis and
 * changes no reported number.
 */
import { computeShieldedDose } from '../dose/shieldedDose.js';
import { computeFragmentedDose } from '../dose/fragmentedDose.js';

export type Mode = 'primaries' | 'fragmentation';

export interface ShellTable {
  mode: Mode;
  W: number;
  step: number;
  t: number[];
  D: number[];
  H: number[];
}

/** D_shell(t), H_shell(t) on t = 0, step, …, tMax (aluminium). */
export function tabulateShellDose(mode: Mode, W: number, tMax = 100, step = 0.5): ShellTable {
  const n = Math.round(tMax / step);
  const tab: ShellTable = { mode, W, step, t: [], D: [], H: [] };
  for (let i = 0; i <= n; i++) {
    const t = i * step;
    const r = mode === 'primaries' ? computeShieldedDose('aluminum', t, W) : computeFragmentedDose('aluminum', t, W);
    tab.t.push(t);
    tab.D.push(r.absorbedDose_mGy_day);
    tab.H.push(r.doseEquivalent_mSv_day);
  }
  return tab;
}

/**
 * Quadrature weights (summing to 1) on the table grid for a uniform density on [a, b];
 * a and b must be grid points. Simpson needs an even number of intervals.
 */
export function uniformWeights(tab: ShellTable, a: number, b: number, rule: 'simpson' | 'trapezoid' = 'simpson'): number[] {
  const ia = Math.round(a / tab.step);
  const ib = Math.round(b / tab.step);
  if (Math.abs(ia * tab.step - a) > 1e-9 || Math.abs(ib * tab.step - b) > 1e-9) throw new RangeError('bounds must be grid points');
  if (!(ib > ia) || ib >= tab.t.length) throw new RangeError('need a < b inside the table');
  const m = ib - ia;
  if (rule === 'simpson' && m % 2 !== 0) throw new RangeError('Simpson needs an even number of intervals');
  const w = new Array<number>(tab.t.length).fill(0);
  for (let j = 0; j <= m; j++) {
    const c = rule === 'simpson' ? (j === 0 || j === m ? 1 : j % 2 ? 4 : 2) / 3 : j === 0 || j === m ? 0.5 : 1;
    w[ia + j] = c / m; // (step·c) / (b − a) with b − a = m·step
  }
  return w;
}

export function applyWeights(tab: ShellTable, w: number[]): { D: number; H: number; Q: number; meanDepth: number } {
  let D = 0;
  let H = 0;
  let T = 0;
  w.forEach((wi, i) => {
    D += wi * tab.D[i]!;
    H += wi * tab.H[i]!;
    T += wi * tab.t[i]!;
  });
  return { D, H, Q: H / D, meanDepth: T };
}

/** Family member: fraction f uniform on [tL, 10], the rest uniform on [10, 100] g/cm². */
export function familyWeights(tab: ShellTable, f: number, tL: number, rule: 'simpson' | 'trapezoid' = 'simpson'): number[] {
  const light = uniformWeights(tab, tL, 10, rule);
  const heavy = uniformWeights(tab, 10, 100, rule);
  return light.map((x, i) => f * x + (1 - f) * heavy[i]!);
}

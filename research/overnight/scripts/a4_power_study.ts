/**
 * П4 (proposal) — power study on SYNTHETIC series. No measurement is read or produced.
 *   npx tsx research/overnight/scripts/a4_power_study.ts
 * For a known "true" law it builds dose series, applies the decision rule of A4_P4_PREREGISTRATION.md
 * and counts the verdicts. Deterministic (fixed seed). Runs in well under a minute.
 */
import { computeShieldedDose } from '../../../src/dose/shieldedDose.js';
import { interactionMFP } from '../../../src/physics/fragmentation.js';
import { getRangeTable } from '../../../src/physics/ionRange.js';
import { MATERIALS } from '../../../src/physics/materials.js';
import { differentialFluxMatthia, GCR_SPECIES } from '../../../data/gcr/matthia2013.js';

const T = 16, S_NORM = 0.205, BOOT = 300, REPS = 200, SEED = 20261223;
let state = SEED >>> 0; // mulberry32
const u = (): number => { state = (state + 0x6d2b79f5) >>> 0; let z = state; z = Math.imul(z ^ (z >>> 15), z | 1); z ^= z + Math.imul(z ^ (z >>> 7), z | 61); return ((z ^ (z >>> 14)) >>> 0) / 4294967296; };
const gauss = (): number => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());

const Wg = Array.from({ length: 27 }, (_, i) => i * 5);
const Pg = Wg.map((W) => computeShieldedDose('aluminum', T, W, 50).absorbedDose_mGy_day);
const P = (W: number): number => { const i = Math.min(25, Math.max(0, Math.floor(W / 5))); return Pg[i]! + (Pg[i + 1]! - Pg[i]!) * (W / 5 - i); };
const P0 = P(47.5), K0 = (0.458 - P0) / P0; // Δ/P fixed at the published RAD point, used only as a scale

function fit(x: number[], y: number[], idx: number[]): { c1: number; b1: number; c2: number; b2: number } {
  let mx = 0, my = 0, xx = 0, yy = 0, xy = 0; const n = idx.length;
  for (const i of idx) { mx += x[i]! / n; my += y[i]! / n; }
  for (const i of idx) { const a = x[i]! - mx, b = y[i]! - my; xx += a * a; yy += b * b; xy += a * b; }
  const b1 = xy / xx, b2 = yy / xy; // D on P, and the inverse of P on D
  return { b1, c1: (my - b1 * mx) / my, b2, c2: (my - b2 * mx) / my };
}
const q = (a: number[], p: number): number => a[Math.min(a.length - 1, Math.max(0, Math.round(p * (a.length - 1))))]!;
export type Verdict = 'confirmed' | 'refuted' | 'inconclusive';

export function decide(x: number[], y: number[], g: number, block: number): Verdict {
  const n = x.length, B: Record<'c1' | 'b1' | 'c2' | 'b2', number[]> = { c1: [], b1: [], c2: [], b2: [] };
  for (let k = 0; k < BOOT; k++) {
    const idx: number[] = [];
    while (idx.length < n) { const s = Math.floor(u() * (n - block + 1)); for (let j = 0; j < block && idx.length < n; j++) idx.push(s + j); }
    const f = fit(x, y, idx); for (const key of ['c1', 'b1', 'c2', 'b2'] as const) B[key].push(f[key]);
  }
  for (const a of Object.values(B)) a.sort((p, r) => p - r);
  const lo = (k: keyof typeof B): number => q(B[k], 0.025), hi = (k: keyof typeof B): number => q(B[k], 0.975);
  const noM = lo('c1') > g && lo('c2') > g, noA = lo('b1') > 1 + S_NORM && lo('b2') > 1 + S_NORM;
  if (noM && noA) return 'confirmed';
  if (noA && hi('c1') < g && hi('c2') < g) return 'refuted';
  if (noM && hi('b1') < 1 + S_NORM && hi('b2') < 1 + S_NORM) return 'refuted';
  return 'inconclusive';
}

/** One synthetic series: W follows part of a solar cycle; Δ ∝ (true primaries)^alpha. */
function series(alpha: number, bins: number, noise: number, xNoise: number, gTrue: number, norm: number, amp: number): [number[], number[]] {
  const x: number[] = [], y: number[] = [];
  let e = 0;
  for (let i = 0; i < bins; i++) {
    const W = 50 - amp * Math.cos((2 * Math.PI * i) / 140 + 0.3);
    const prim = P0 * (P(W) / P0) ** (1 + gTrue);
    e = 0.5 * e + Math.sqrt(0.75) * gauss(); // autocorrelated residual, unit variance
    x.push(P(W) * (1 + xNoise * gauss()));
    y.push((norm * prim + K0 * P0 * (prim / P0) ** alpha) * (1 + noise * e));
  }
  return [x, y];
}
function rate(alpha: number, o: { bins?: number; noise?: number; x?: number; gTrue?: number; norm?: number; g?: number; amp?: number; block?: number }): string {
  const c = { confirmed: 0, refuted: 0, inconclusive: 0 };
  for (let r = 0; r < REPS; r++) { const [x, y] = series(alpha, o.bins ?? 60, o.noise ?? 0.03, o.x ?? 0.01, o.gTrue ?? 0, o.norm ?? 1, o.amp ?? 40); c[decide(x, y, o.g ?? 0.1, o.block ?? 6)]++; }
  const pc = (k: number): string => String(Math.round((100 * k) / REPS)).padStart(3);
  return `${pc(c.confirmed)} / ${pc(c.refuted)} / ${pc(c.inconclusive)}`;
}
const laws: Array<[string, number]> = [['additive  a=0.0', 0], ['a=0.2', 0.2], ['a=0.4', 0.4], ['a=0.6', 0.6], ['a=0.8', 0.8], ['multipl.  a=1.0', 1]];
const table = (title: string, cols: Array<[string, Parameters<typeof rate>[1]]>): void => {
  console.log(`\n${title}\n${'true law'.padEnd(17)}${cols.map(([n]) => n.padEnd(20)).join('')}`);
  for (const [n, a] of laws) console.log(n.padEnd(17) + cols.map(([, o]) => rate(a, o).padEnd(20)).join(''));
};
console.log(`t = ${T} g/cm2 Al, D/P at RAD = ${K0.toFixed(3)}; percent of ${REPS} series: confirmed / refuted / inconclusive`);
console.log(`P(W) ratio for amplitude 20/30/40: ${[20, 30, 40].map((a) => (P(50 - a) / P(50 + a)).toFixed(2)).join(' / ')}`);
console.log('true c/D and b for alpha (norm 1, W = 47.5): ' + laws.map(([, a]) => `${a}: ${((1 - a) * K0 / (1 + K0)).toFixed(3)}, ${(1 + a * K0).toFixed(3)}`).join(' | '));
table('A. Random error of one bin (60 bins, g = 0.10, true response error 0)', [['1 %', { noise: 0.01 }], ['3 %', {}], ['5 %', { noise: 0.05 }], ['10 %', { noise: 0.1 }]]);
table('B. Length of the series (3 %, g = 0.10)', [['20 bins', { bins: 20 }], ['40 bins', { bins: 40 }], ['60 bins', {}], ['120 bins', { bins: 120 }]]);
table('C. True error of the model response, bound g = 0.10', [['-0.10', { gTrue: -0.1 }], ['+0.10', { gTrue: 0.1 }], ['-0.15 (> g)', { gTrue: -0.15 }], ['-0.10, g set to 0', { gTrue: -0.1, g: 0 }]]);
table('D. Normalisation and noise in W', [['norm 0.80', { norm: 0.8 }], ['norm 1.20', { norm: 1.2 }], ['P noise 3 %', { x: 0.03 }], ['g = 0.05', { g: 0.05 }]]);

table('E. Solar lever of the series: amplitude of W around 50', [['P ratio 1.45', { amp: 20 }], ['P ratio 1.74', { amp: 30 }], ['P ratio 2.09', {}]]);
console.log('\nF. False "confirmed" exactly at the two boundaries (nominal: at most 2.5 % per boundary; 60 bins, 3 %)');
for (const block of [3, 6, 9]) console.log(`block ${block}: additive, norm 1.205: ${rate(0, { norm: 1.205, block })}   multiplicative, response error -g: ${rate(1, { gTrue: -0.1, block })}`);

// Collision quantities N, M, K: equivalent exponent d ln / d ln P between W = 10 and 90, and small-t limit.
const al = MATERIALS['aluminum']!;
const E = Array.from({ length: 241 }, (_, i) => 10 ** (1 + (i * 4) / 240)); // 10 MeV/n … 100 GeV/n
function NMK(t: number, W: number): number[] {
  const s = [0, 0, 0], dl = Math.log(E[1]! / E[0]!);
  for (const sp of GCR_SPECIES) {
    const lam = interactionMFP(sp.A, al), R = getRangeTable(sp.Z, sp.A, al);
    E.forEach((e, i) => {
      const w = (i === 0 || i === E.length - 1 ? 0.5 : 1) * dl * e * 4 * Math.PI * differentialFluxMatthia(sp.Z, e, W);
      const x = Math.min(t, R.rangeAtEnergy(e)) / lam, p = -Math.expm1(-x);
      s[0]! += w * p; s[1]! += w * p * sp.A; s[2]! += w * p * sp.A * e;
    });
  }
  return s;
}
console.log('\nG. Equivalent exponent of the collision quantities (W = 10 vs 90), and value(t)/t relative to t = 0.01');
for (const t of [0.01, 1, 5, 16, 30, 50]) {
  const a = NMK(t, 10), b = NMK(t, 90), z = NMK(0.01, 47.5), m = NMK(t, 47.5);
  const lp = Math.log(computeShieldedDose('aluminum', t, 10, 50).absorbedDose_mGy_day / computeShieldedDose('aluminum', t, 90, 50).absorbedDose_mGy_day);
  console.log(`t = ${String(t).padStart(5)}  N ${(Math.log(a[0]! / b[0]!) / lp).toFixed(2)}  M ${(Math.log(a[1]! / b[1]!) / lp).toFixed(2)}  K ${(Math.log(a[2]! / b[2]!) / lp).toFixed(2)}   per g: ${m.map((v, i) => (v / t / (z[i]! / 0.01)).toFixed(3)).join(' ')}`);
}

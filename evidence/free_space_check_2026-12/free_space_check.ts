/**
 * Post-hoc check (December 2026): where does the absorbed-dose gap to MSL/RAD come from?
 * Read-only: no model file is changed, nothing here feeds back into the model.
 *   npx tsx evidence/free_space_check_2026-12/free_space_check.ts
 *   [A] model GCR spectrum against AMS-02 / ACE-CRIS in the cruise window (observed_spectra.json)
 *   [B] dose with the spectrum rescaled to those measurements
 *   [C] dose in SILICON against Geant4 (same DLR spectrum), CRaTER and RAD
 *   [D] silicon -> water conversion
 *   [E] HZETRN against Geant4 and Artemis-I flight data: is the build-up of [C] disputed?
 */
import { readFileSync } from 'node:fs';
import { ALUMINUM, WATER, type Material } from '../../src/physics/materials.js';
import { ionStopping } from '../../src/physics/ionStopping.js';
import { getRangeTable } from '../../src/physics/ionRange.js';
import { densityEffect } from '../../src/physics/stoppingPower.js';
import { interactionMFP } from '../../src/physics/fragmentation.js';
import { qualityFactorICRP60, letFromMassStopping } from '../../src/physics/qualityFactor.js';
import { MEV_PER_G_TO_GY, SECONDS_PER_DAY } from '../../src/physics/constants.js';
import { computeShieldedDose } from '../../src/dose/shieldedDose.js';
import { RAD_CRUISE } from '../../data/rad/zeitlin2013.js';
import {
  GCR_SPECIES,
  W_CRUISE_2012,
  differentialFluxMatthia,
  wFromOuluCountsPerMinute,
} from '../../data/gcr/matthia2013.js';

// Silicon target, used only here. Sternheimer, Berger & Seltzer 1984 values as tabulated by the PDG.
// First entered from memory; compared with pdg.lbl.gov (2024 tables) on 24 December 2026, they agree. The guards below
// test them for internal consistency: C = 2 ln(I/hw_p) + 1, delta(x0) = delta0, and the known minimum 1.664.
const SILICON: Material = {
  key: 'silicon-evidence-only', name: 'Silicon', matno: '014', ZoverA: 0.49848, density: 2.329, I_eV: 173,
  densityEffect: { a: 0.14921, m: 3.2546, x0: 0.2015, x1: 2.8716, Cbar: 4.4355, conductor: true, delta0: 0.14 },
  composition: [{ Z: 14, A: 28.085, massFraction: 1 }],
  sourceNote: 'evidence only',
};
function guard(what: string, got: number, want: number, tol: number): void {
  const ok = Math.abs(got - want) <= tol;
  console.log(`  ${what}: ${got.toFixed(4)} (expected ${want} ± ${tol}) ${ok ? 'ok' : 'FAIL'}`);
  if (!ok) throw new Error(`guard failed: ${what}`);
}

type Scale = (Z: number, E: number) => number;
const one: Scale = () => 1;
interface Opt { scale?: Scale; survivors?: boolean; species?: (Z: number) => boolean; Emax?: number }

/** Same integral as src/dose/shieldedDose.ts, with a selectable target medium and spectrum scale. */
function dose(t: number, W: number, target: Material, o: Opt = {}): { D: number; H: number } {
  const n = 600, a = 0, h = Math.log(1e5) / n;
  let D = 0, H = 0;
  for (const s of GCR_SPECIES) {
    if (o.species && !o.species(s.Z)) continue;
    const T = getRangeTable(s.Z, s.A, ALUMINUM);
    const keep = o.survivors ? Math.exp(-t / interactionMFP(s.A, ALUMINUM)) : 1;
    for (let i = 0; i <= n; i++) {
      const Eo = Math.exp(a + i * h);
      const Ei = t > 0 ? T.energyAtRange(T.rangeAtEnergy(Eo) + t) : Eo;
      if (Ei < 10 || Ei > 1e5 || Ei > (o.Emax ?? Infinity)) continue;
      const S = (E: number, m: Material) => ionStopping(E, s.Z, s.A, m).massStopping;
      const jac = t > 0 ? S(Ei, ALUMINUM) / S(Eo, ALUMINUM) : 1;
      const simpson = ((i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * h) / 3;
      const f = 4 * Math.PI * differentialFluxMatthia(s.Z, Ei, W) * (o.scale ?? one)(s.Z, Ei) * jac * Eo * simpson * keep;
      const Sw = S(Eo, WATER);
      D += f * S(Eo, target);
      H += f * Sw * qualityFactorICRP60(letFromMassStopping(Sw, WATER.density));
    }
  }
  const k = MEV_PER_G_TO_GY * SECONDS_PER_DAY * 1000;
  return { D: D * k, H: H * k };
}

const W0 = W_CRUISE_2012;
const ug = (mGy: number) => (mGy * 1000).toFixed(0);
const obs = JSON.parse(readFileSync(new URL('./observed_spectra.json', import.meta.url), 'utf8'));
const meanModel = (Z: number, lo: number, hi: number) => {
  let s = 0;
  for (let j = 0; j < 40; j++) s += differentialFluxMatthia(Z, lo + ((hi - lo) * (j + 0.5)) / 40, W0) / 40;
  return s;
};

console.log('[0] guards');
guard('Si density-effect C from I and plasma energy', 2 * Math.log(173 / (28.816 * Math.sqrt(2.329 * 0.49848))) + 1, 4.4355, 0.001);
guard('Si delta at x0', densityEffect(10 ** 0.20150001, SILICON.densityEffect), 0.14, 0.001);
let min = Infinity;
for (let E = 500; E < 2e4; E *= 1.02) min = Math.min(min, ionStopping(E, 1, 1, SILICON).massStopping);
guard('Si minimum stopping power, MeV cm2/g', min, 1.664, 0.004);
const repo = computeShieldedDose('aluminum', 16, W0);
guard('D(16 g/cm2 Al, water) against computeShieldedDose', dose(16, W0, WATER).D, +repo.absorbedDose_mGy_day.toFixed(5), 2e-5);
guard('H(16 g/cm2 Al) against computeShieldedDose', dose(16, W0, WATER).H, +repo.doseEquivalent_mSv_day.toFixed(4), 2e-4);

console.log(`\n[A] measured / model flux, W = ${W0.toFixed(2)}`);
const ratio: Record<string, Record<number, [number, number][]>> = { overlap: {}, clean: {} };
for (const sel of ['overlap', 'clean']) {
  for (const [k, Z] of [['p', 1], ['He', 2]] as const) {
    const a = obs.ams[sel][k];
    const r = a.flux.map((f: number, i: number) => [(a.lo[i] + a.hi[i]) / 2, (f * 1e-7) / meanModel(Z, a.lo[i] * 1e3, a.hi[i] * 1e3)]);
    ratio[sel]![Z] = r.map(([E, q]: [number, number]) => [Math.log(E * 1e3), q]);
    console.log(`  AMS-02 ${sel} ${k}: ` + r.filter((_: unknown, i: number) => i % 4 === 0 || i === r.length - 1).map(([E, q]: [number, number]) => `${E.toFixed(2)}:${q.toFixed(2)}`).join(' ') + '  (GeV/n : ratio)');
  }
}
for (const s of GCR_SPECIES) {
  const a = obs.cris[s.symbol];
  if (!a || a.counts.reduce((x: number, y: number) => x + y, 0) < 200) continue;
  let num = 0, den = 0;
  const bands = a.edges.map(([lo, hi]: [number, number], i: number) => {
    const m = meanModel(s.Z, lo, hi);
    num += a.flux[i] * a.counts[i];
    den += m * a.counts[i];
    return a.flux[i] / m;
  });
  for (const sel of ['overlap', 'clean']) ratio[sel]![s.Z] = [[5, num / den]];
  console.log(`  CRIS ${s.symbol.padEnd(2)} ${a.edges[0][0]}-${a.edges[6][1]} MeV/n: ${bands.map((x: number) => x.toFixed(2)).join(' ')} | count-weighted ${(num / den).toFixed(2)}`);
}

/** measured/model ratio, interpolated in ln E and held constant outside the data; lowP overrides p below AMS. */
const scaleOf = (sel: string, lowP?: number): Scale => (Z, E) => {
  const r = ratio[sel]![Z];
  if (!r) return 1;
  const x = Math.log(E);
  if (x <= r[0]![0]) return Z === 1 && lowP !== undefined ? lowP : r[0]![1];
  if (x >= r[r.length - 1]![0]) return r[r.length - 1]![1];
  let i = 1;
  while (r[i]![0] < x) i++;
  const [x0, y0] = r[i - 1]!, [x1, y1] = r[i]!;
  return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
};
console.log('\n[B] dose in water with the spectrum rescaled to the measurements');
for (const [name, scale] of [
  ['model spectrum', one],
  ['measured, all rotations', scaleOf('overlap')],
  ['measured, SEP-free rotations', scaleOf('clean')],
  ['all rotations, p < 433 MeV x 0.6', scaleOf('overlap', 0.6)],
  ['all rotations, p < 433 MeV x 1.2', scaleOf('overlap', 1.2)],
] as [string, Scale][]) {
  const f = dose(0, W0, WATER, { scale }), s = dose(16, W0, WATER, { scale });
  console.log(`  ${name.padEnd(33)} free space D ${f.D.toFixed(3)} H ${f.H.toFixed(2)} | 16 g/cm2 Al D ${s.D.toFixed(3)} H ${s.H.toFixed(2)}  D/RAD ${(s.D / RAD_CRUISE.doseRate_mGy_day).toFixed(2)}`);
}
const pLow = dose(0, W0, WATER, { species: (Z) => Z === 1, Emax: 433 }).D / dose(0, W0, WATER).D;
console.log(`  protons below the AMS-02 range (433 MeV): ${(100 * pLow).toFixed(1)} % of free-space D`);

// Oulu means (counts/min) from the record bundled with CosRayModifiedISO 1.2.12 (PyPI wheel, sha256
// c51cf9f6ea8973b5e6e96a0240ca4f0a51c44d7f08df49195e8ee6f4b7df8912), whole calendar months.
const RAD_SI = 0.332; // mGy/day, Guo et al. 2015 (arXiv:1503.06631), +/- 0.023
const REF: [string, number, number][] = [
  // Berger et al. 2020, J. Space Weather Space Clim. 10, 34, Table 6 (Geant4, free space, 0.3 mm Si)
  ['Geant4, March 2015', wFromOuluCountsPerMinute(6003.825), 0.308],
  ['Geant4, January 2019', wFromOuluCountsPerMinute(6700.539), 0.455],
  // 9.86 uGy/h in Si at the lunar surface (Matthia & Berger 2024, Table 3) x 24 h x 2 (sky half blocked)
  ['CRaTER x 2, December 2009', wFromOuluCountsPerMinute(6843.875), (9.86 * 24 * 2) / 1000],
  ['MSL/RAD cruise', W0, RAD_SI],
];
const ts = [0, 5, 10, 16, 20, 30, 40];
console.log('\n[C] dose in SILICON, uGy/day: reference, and model primaries behind t g/cm2 Al (reference/model)');
for (const [name, W, ref] of REF) {
  console.log(`  ${name.padEnd(26)} W ${W.toFixed(1).padStart(4)} ref ${ug(ref)} | ` + ts.map((t) => { const d = dose(t, W, SILICON).D; return `t${t} ${ug(d)} (${(ref / d).toFixed(2)})`; }).join('  '));
}
const [g1, g2] = [REF[0]!, REF[1]!];
const u = (W0 - g1[1]) / (g2[1] - g1[1]);
const direct = Math.exp(Math.log(g1[2]) + u * Math.log(g2[2] / g1[2]));
const q = (r: [string, number, number]) => r[2] / dose(16, r[1], SILICON).D;
const viaRatio = (q(g1) + u * (q(g2) - q(g1))) * dose(16, W0, SILICON).D;
console.log(`  Geant4 interpolated to W = ${W0.toFixed(1)}: ${ug(direct)} (log dose in W), ${ug(viaRatio)} (ratio to the model at 16 g/cm2) | RAD ${ug(RAD_SI)} +/- 23`);
const surv = dose(16, W0, SILICON, { survivors: true }).D;
console.log(`  model primaries surviving nuclear collisions behind 16 g/cm2 (Bradt-Peters): ${ug(surv)}; RAD minus survivors: ${ug(RAD_SI - surv)} (${((100 * (RAD_SI - surv)) / RAD_SI).toFixed(0)} % of RAD)`);

console.log('\n[D] silicon -> water');
const w16 = dose(16, W0, WATER).D, s16 = dose(16, W0, SILICON).D, own = w16 / s16;
const gap = RAD_CRUISE.doseRate_mGy_day - w16, gapOwn = RAD_SI * own - w16;
console.log(`  model stopping-power ratio water/Si: ${own.toFixed(3)} (no delta-ray escape); RAD 1.38, CRaTER 1.33, LND 1.30`);
console.log(`  model / RAD: in silicon ${(s16 / RAD_SI).toFixed(2)}, in water ${(w16 / RAD_CRUISE.doseRate_mGy_day).toFixed(2)}`);
for (const f of [1.3, 1.33, 1.38]) console.log(`  RAD dose in water with factor ${f}: ${(RAD_SI * f).toFixed(3)} -> model/RAD ${(w16 / (RAD_SI * f)).toFixed(2)}`);
console.log(`  share of the ${gap.toFixed(3)} mGy/day gap that the factor could remove, upper bound: ${((100 * (gap - gapOwn)) / gap).toFixed(0)} %`);

console.log('\n[E] HZETRN, Geant4, Artemis-I');
// NTRS 20100033275 (COSPAR 2010), slide 9: 1977 GCR on an Al slab, cGy/yr, READ OFF THE PLOT by eye (about +/- 3 %).
const SLAB: Record<string, Record<number, number>> = {
  HZETRN: { 0: 19.6, 10: 20.9, 16: 20.5, 20: 20.1 },
  Geant4: { 0: 19.5, 10: 20.3 },
  UPROP: { 0: 18.4, 16: 13.0, 20: 11.9 },
};
const W77 = wFromOuluCountsPerMinute(6416.4); // Oulu mean of 1977, CosRayModifiedISO 1.2.12
for (const [code, d] of Object.entries(SLAB)) {
  console.log(`  slab ${code}: D(t)/D(0) ` + Object.keys(d).filter((t) => t !== '0').map((t) => `t${t} ${(d[+t]! / d[0]!).toFixed(2)}`).join('  '));
}
const rel = (t: number, survivors = false, W = W77) => dose(t, W, WATER, { survivors }).D / dose(0, W, WATER).D;
for (const s of [false, true]) console.log(`  slab this model, ${s ? 'survivors' : 'primaries'}: D(t)/D(0) ` + [10, 16, 20].map((t) => `t${t} ${rel(t, s).toFixed(2)}`).join('  '));
console.log(`  free space 1977, cGy/yr: this model ${(dose(0, W77, WATER).D * 36.525).toFixed(1)} (water), NASA plot ${SLAB.HZETRN![0]}`);

const rows = readFileSync(new URL('./oulu_artemis1.csv', import.meta.url), 'utf8').trim().split('\n').slice(1).map((l) => Number(l.split(',')[3]));
const N = rows.reduce((a, b) => a + b, 0) / rows.length, WA = wFromOuluCountsPerMinute(N);
console.log(`  Artemis-I, 16 Nov - 11 Dec 2022: Oulu ${N.toFixed(1)} counts/min (${rows.length} days), W ${WA.toFixed(2)}`);
// npj Microgravity 2025, doi:10.1038/s41526-025-00459-y, Tables 1 and 3: g/cm2 median, mean; silicon mGy/day measured, HZETRN2020
const ART: [string, number, number, number, number][] = [
  ['BioSentinel', 8.9, 11.3, 0.276, 0.287],
  ['Orion HSU2', 25.0, 36.0, 0.32, 0.33],
  ['Orion HSU1', 35.1, 44.0, 0.328, 0.34],
  ['Orion HPU', 40.5, 49.5, 0.336, 0.345],
];
for (const [name, med, mean, meas, hz] of ART) {
  const [a, b] = [dose(med, WA, SILICON).D, dose(mean, WA, SILICON).D];
  console.log(`  ${name.padEnd(12)} measured ${ug(meas)} HZETRN ${ug(hz)} | primaries at median ${med}: ${ug(a)} (measured/model ${(meas / a).toFixed(2)}), at mean ${mean}: ${ug(b)} (${(meas / b).toFixed(2)})`);
}
// Build-up over primaries at RAD's thickness, linear between the two thinnest sites. RAD (Guo et al. 2015): average ~16,
// half of the solid angle at 8-10 -> median taken as 9. Mean is compared with mean, median with median.
const p16 = dose(16, W0, SILICON).D;
const share = (D: number) => `${ug(D)} uGy/day = ${((100 * (D - p16)) / (RAD_SI - p16)).toFixed(0)} % of the gap to RAD (${ug(RAD_SI)} +/- 23, model ${ug(p16)})`;
for (const [what, W] of [['1977 Oulu mean', W77], ['deep solar minimum, for sensitivity', 0]] as [string, number][]) {
  const f = SLAB.HZETRN![16]! / SLAB.HZETRN![0]! / rel(16, false, W);
  console.log(`  RAD estimate, slab HZETRN, W ${W.toFixed(1)} (${what}), ratio ${f.toFixed(2)} at 16 g/cm2: ${share(f * p16)}`);
}
for (const [axis, col, t] of [['mean', 2, 16], ['median', 1, 9]] as ['mean' | 'median', 1 | 2, number][]) {
  for (const [what, v] of [['measured', 3], ['HZETRN', 4]] as [string, 3 | 4][]) {
    const r = (i: number) => ART[i]![v] / dose(ART[i]![col], WA, SILICON).D;
    const f = r(0) + ((t - ART[0]![col]) / (ART[1]![col] - ART[0]![col])) * (r(1) - r(0));
    console.log(`  RAD estimate, Artemis ${what}, ${axis} ${t} g/cm2, ratio ${f.toFixed(2)}: ${share(f * dose(t, W0, SILICON).D)}`);
  }
}

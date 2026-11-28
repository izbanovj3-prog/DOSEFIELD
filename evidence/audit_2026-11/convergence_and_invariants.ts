/**
 * Audit 2026-11: grid convergence of the headline numbers and the reduction invariants.
 * Read-only; changes nothing.   npx tsx evidence/audit_2026-11/convergence_and_invariants.ts
 * (The range-table density, PTS_PER_DECADE = 160 in src/physics/ionRange.ts, is not an argument:
 *  to test it, set it to 640 in a throwaway copy and rerun; the audit found ΔH = 0.0003%.)
 */
import { computeFreeSpaceDose } from '../../src/dose/doseModel.js';
import { computeShieldedDose } from '../../src/dose/shieldedDose.js';
import { computeFragmentedDose } from '../../src/dose/fragmentedDose.js';
import { computeMultiLayerDose } from '../../src/dose/multiLayerDose.js';
import { W_CRUISE_2012 } from '../../data/gcr/matthia2013.js';

const pct = (a: number, b: number) => ((a / b - 1) * 100).toFixed(4) + '%';

console.log('grid convergence (nodes per decade; change relative to the finest grid)');
let ref = computeFreeSpaceDose(0, 960);
for (const pd of [60, 120, 240, 480]) {
  const r = computeFreeSpaceDose(0, pd);
  console.log(` free space W=0      pd ${pd}: H ${pct(r.doseEquivalent_mSv_day, ref.doseEquivalent_mSv_day)} D ${pct(r.absorbedDose_mGy_day, ref.absorbedDose_mGy_day)}`);
}
ref = computeShieldedDose('aluminum', 16, W_CRUISE_2012, 1600);
for (const pd of [50, 100, 200, 400, 800]) {
  const r = computeShieldedDose('aluminum', 16, W_CRUISE_2012, pd);
  console.log(` RAD primaries       pd ${pd}: H ${pct(r.doseEquivalent_mSv_day, ref.doseEquivalent_mSv_day)} D ${pct(r.absorbedDose_mGy_day, ref.absorbedDose_mGy_day)}`);
}
ref = computeFragmentedDose('aluminum', 16, W_CRUISE_2012, 1920);
for (const pd of [60, 120, 240, 480, 960]) {
  const r = computeFragmentedDose('aluminum', 16, W_CRUISE_2012, pd);
  console.log(` RAD fragmentation   pd ${pd}: H ${pct(r.doseEquivalent_mSv_day, ref.doseEquivalent_mSv_day)} <Q> ${pct(r.meanQ, ref.meanQ)}`);
}

console.log('\ninvariants');
const fs = computeFreeSpaceDose(0);
for (const pd of [100, 200, 400, 800]) {
  const r = computeShieldedDose('aluminum', 0, 0, pd);
  console.log(` t=0 shielded vs free space, pd ${pd}: H ${pct(r.doseEquivalent_mSv_day, fs.doseEquivalent_mSv_day)}`);
}
const f0 = computeFragmentedDose('aluminum', 0, 0);
console.log(` t=0 fragmented vs free space: H ${pct(f0.doseEquivalent_mSv_day, fs.doseEquivalent_mSv_day)} D ${pct(f0.absorbedDose_mGy_day, fs.absorbedDose_mGy_day)}`);
for (const [t, W] of [[20, 0], [16, W_CRUISE_2012]] as const) {
  const ml = computeMultiLayerDose([{ material: 'aluminum', thickness: t }], W);
  const sl = computeShieldedDose('aluminum', t, W);
  console.log(` one-layer stack vs single layer, Al ${t}, W ${W.toFixed(2)}: H ${pct(ml.doseEquivalent_mSv_day, sl.doseEquivalent_mSv_day)} D ${pct(ml.absorbedDose_mGy_day, sl.absorbedDose_mGy_day)}`);
}
const s = [
  { material: 'aluminum', thickness: 10 },
  { material: 'polyethylene', thickness: 5 },
];
console.log(` layer order, Al10+PE5 vs PE5+Al10 (W=0): H ${pct(computeMultiLayerDose(s, 0).doseEquivalent_mSv_day, computeMultiLayerDose([...s].reverse(), 0).doseEquivalent_mSv_day)}`);
let prev = Infinity;
let mono = true;
for (let W = 0; W <= 200; W += 10) {
  const h = computeShieldedDose('aluminum', 16, W).doseEquivalent_mSv_day;
  if (!(h < prev)) mono = false;
  prev = h;
}
console.log(` H(Al 16) strictly decreasing for W = 0..200 step 10: ${mono}`);

console.log('\nthin shields (Al, W=0, primaries): t -> D, H');
for (const t of [0, 0.05, 0.1, 0.25, 0.5, 1, 2]) {
  const r = computeShieldedDose('aluminum', t, 0);
  console.log(`  ${t}: D ${r.absorbedDose_mGy_day.toFixed(4)} H ${r.doseEquivalent_mSv_day.toFixed(4)}`);
}

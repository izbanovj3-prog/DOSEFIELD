/**
 * Audit 2026-11, finding F1: in fragmentation mode protons are attenuated by exp(-t/λ) but
 * fragmentYield(1, ·) is empty, so the removed protons leave the problem. Quantifies how much of
 * the reported fragmentation-mode numbers comes from that. Read-only; changes nothing.
 *   npx tsx evidence/audit_2026-11/f1_proton_removal.ts
 */
import { computeShieldedDose } from '../../src/dose/shieldedDose.js';
import { computeFragmentedDose } from '../../src/dose/fragmentedDose.js';
import { interactionMFP, fragmentYield } from '../../src/physics/fragmentation.js';
import { MATERIALS } from '../../src/physics/materials.js';
import { W_CRUISE_2012 } from '../../data/gcr/matthia2013.js';

console.log('fragmentYield(1,1) =', JSON.stringify(fragmentYield(1, 1)), ' fragmentYield(2,4) =', JSON.stringify(fragmentYield(2, 4)));
for (const k of ['aluminum', 'polyethylene', 'water']) {
  const l = interactionMFP(1, MATERIALS[k]!);
  console.log(`proton removal MFP in ${k}: ${l.toFixed(2)} g/cm2; survival behind 16: ${(Math.exp(-16 / l) * 100).toFixed(1)}%, 20: ${(Math.exp(-20 / l) * 100).toFixed(1)}%`);
}

/** fragmentation-mode result with the proton channel NOT attenuated (protons kept as in primaries mode) */
function protonsKept(mat: string, t: number, W: number) {
  const f = computeFragmentedDose(mat, t, W);
  const p = f.perSpecies.find((s) => s.Z === 1)!;
  const ps = Math.exp(-t / interactionMFP(1, MATERIALS[mat]!));
  const D = f.absorbedDose_mGy_day - p.dose_mGy_day + p.dose_mGy_day / ps;
  const H = f.doseEquivalent_mSv_day - p.doseEq_mSv_day + p.doseEq_mSv_day / ps;
  return { f, D, H, Q: H / D, lostD: p.dose_mGy_day / ps - p.dose_mGy_day };
}

const p = computeShieldedDose('aluminum', 16, W_CRUISE_2012);
const v = protonsKept('aluminum', 16, W_CRUISE_2012);
console.log(`\nRAD point (Al 16 g/cm2, W = ${W_CRUISE_2012.toFixed(4)})`);
console.log(` primaries only             : D=${p.absorbedDose_mGy_day.toFixed(4)} H=${p.doseEquivalent_mSv_day.toFixed(4)} <Q>=${p.meanQ.toFixed(3)}`);
console.log(` fragmentation (as coded)   : D=${v.f.absorbedDose_mGy_day.toFixed(4)} H=${v.f.doseEquivalent_mSv_day.toFixed(4)} <Q>=${v.f.meanQ.toFixed(3)}`);
console.log(` fragmentation, protons kept: D=${v.D.toFixed(4)} H=${v.H.toFixed(4)} <Q>=${v.Q.toFixed(3)}`);
console.log(` share of the D drop (primaries -> fragmentation) carried by removed protons: ${(100 * v.lostD / (p.absorbedDose_mGy_day - v.f.absorbedDose_mGy_day)).toFixed(1)}%`);
const a = protonsKept('aluminum', 20, 0);
const pe = protonsKept('polyethylene', 20, 0);
console.log(`\nPE vs Al at 20 g/cm2, W = 0, fragmentation mode: as coded ${(100 * (1 - pe.f.doseEquivalent_mSv_day / a.f.doseEquivalent_mSv_day)).toFixed(2)}%, protons kept ${(100 * (1 - pe.H / a.H)).toFixed(2)}%`);

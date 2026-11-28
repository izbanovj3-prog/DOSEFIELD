/**
 * Audit 2026-11: small reproductions behind findings F9, F12, F14, F5, D5 and the timing used to
 * size a Monte-Carlo study. Read-only.   npx tsx evidence/audit_2026-11/misc_checks.ts
 */
import { ionStopping } from '../../src/physics/ionStopping.js';
import { effectiveCharge } from '../../src/physics/effectiveCharge.js';
import { WATER } from '../../src/physics/materials.js';
import { qualityFactorICRP60, letFromMassStopping } from '../../src/physics/qualityFactor.js';
import { differentialFluxMatthia, GCR_SPECIES } from '../../data/gcr/matthia2013.js';
import { computeShieldedDose } from '../../src/dose/shieldedDose.js';
import { computeFragmentedDose } from '../../src/dose/fragmentedDose.js';
import { computeFreeSpaceDose } from '../../src/dose/doseModel.js';
import { MEV_PER_G_TO_GY, SECONDS_PER_DAY } from '../../src/physics/constants.js';

// F9: the 1e5 MeV/n ceiling is enforced only because exp(log(1e5)) rounds above 1e5
console.log('F9  Math.exp(Math.log(1e5)) =', Math.exp(Math.log(1e5)), ' > 1e5 ?', Math.exp(Math.log(1e5)) > 1e5);

// F12: ICRP-60 Q(L) is discontinuous at 100 keV/µm (property of ICRP-60 itself)
console.log('F12 Q(100) =', qualityFactorICRP60(100).toFixed(4), ' Q(100+1e-9) =', qualityFactorICRP60(100 + 1e-9).toFixed(4));

// F14: METHODS §4 writes S_ion(E/n) = z_eff² · S_proton(E/n); the code uses A·u for ions and m_p for protons
for (const En of [10, 100, 1000]) {
  const fe = ionStopping(En, 26, 55.8, WATER);
  const p = ionStopping(En, 1, 1, WATER).massStopping;
  console.log(`F14 Fe at ${En} MeV/n: S_Fe / (z_eff² · S_p) = ${(fe.massStopping / (effectiveCharge(26, fe.beta) ** 2 * p)).toFixed(6)}`);
}

// F5: dose from 1e5..1e6 MeV/n, free space (the doseModel.ts comment says "< 0.1%")
function tail(W: number) {
  let dose = 0, doseEq = 0;
  const n = 400, uLo = Math.log(1e5), uHi = Math.log(1e6), h = (uHi - uLo) / n;
  for (const sp of GCR_SPECIES) {
    for (let i = 0; i <= n; i++) {
      const w = i === 0 || i === n ? 1 : i % 2 ? 4 : 2;
      const E = Math.exp(uLo + i * h);
      const S = ionStopping(E, sp.Z, sp.A, WATER).massStopping;
      const Q = qualityFactorICRP60(letFromMassStopping(S, WATER.density));
      const phi = 4 * Math.PI * differentialFluxMatthia(sp.Z, E, W) * E;
      dose += w * phi * S;
      doseEq += w * phi * S * Q;
    }
  }
  const k = (h / 3) * MEV_PER_G_TO_GY * SECONDS_PER_DAY * 1000;
  const r = computeFreeSpaceDose(W);
  return { dD: (100 * dose * k) / r.absorbedDose_mGy_day, dH: (100 * doseEq * k) / r.doseEquivalent_mSv_day };
}
for (const W of [0, 130]) { const t = tail(W); console.log(`F5  free space W=${W}: dose above 1e5 MeV/n = ${t.dD.toFixed(3)}% of D, ${t.dH.toFixed(3)}% of H`); }

// D5: the UI hero sentence "~0.70 Sv" — which conditions give it
const hero = computeShieldedDose('aluminum', 10, 0).doseEquivalent_mSv_day;
const rad = computeShieldedDose('aluminum', 16, 47.49528).doseEquivalent_mSv_day;
console.log(`D5  H(Al 10, W 0, primaries) x 360 d = ${(hero * 360).toFixed(1)} mSv;  H(Al 16, W 47.50) x 360 d = ${(rad * 360).toFixed(1)} mSv`);

// timing for a Monte-Carlo study (warm caches first)
computeShieldedDose('aluminum', 16, 47.5); computeFragmentedDose('aluminum', 16, 47.5);
let t0 = performance.now(); for (let i = 0; i < 5; i++) computeShieldedDose('aluminum', 15 + i * 0.3, 40 + i); const tp = (performance.now() - t0) / 5;
t0 = performance.now(); for (let i = 0; i < 5; i++) computeFragmentedDose('aluminum', 15 + i * 0.3, 40 + i); const tf = (performance.now() - t0) / 5;
console.log(`timing: one computeShieldedDose ${tp.toFixed(0)} ms, one computeFragmentedDose ${tf.toFixed(0)} ms (warm range tables)`);

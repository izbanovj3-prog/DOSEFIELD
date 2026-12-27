/**
 * DOSEFIELD — Phase 4 external benchmark (console): model vs measured MSL/RAD cruise dose.
 *
 * CHECK #2 (spec): model GCR dose-equivalent behind representative spacecraft shielding
 * vs the MEASURED MSL/RAD cruise value. The exit code only catches gross errors (a ratio outside 0.5–2.0).
 * Passing it is not a criterion of accuracy or a validation of the dose: it is one measurement, and the
 * absorbed dose is several σ below it.
 */

import { computeRadComparison } from '../dose/radComparison.js';
import { RAD_CRUISE } from '../../data/rad/zeitlin2013.js';
import { W_CRUISE_2012, W_CRUISE_LOW, W_CRUISE_HIGH } from '../../data/gcr/matthia2013.js';

const f = (x: number, w: number, d = 3): string => x.toFixed(d).padStart(w);
const c = computeRadComparison();
const noGrossError = (r: number) => r >= 0.5 && r <= 2.0;
const sig = (model: number, meas: number, s: number): string => f((model - meas) / s, 5, 1) + ' σ';

console.log('='.repeat(80));
console.log('DOSEFIELD — Phase 4:  model vs measured MSL/RAD cruise dose-equivalent');
console.log('='.repeat(80));
console.log(`Measured: ${RAD_CRUISE.source}`);
console.log(
  `Conditions: Matthiä W=${W_CRUISE_2012.toFixed(2)} from the OULU neutron-monitor mean over the Zeitlin 2013 window, SEP days excluded ` +
    `(bracket ${W_CRUISE_LOW.toFixed(2)}–${W_CRUISE_HIGH.toFixed(2)} incl. SEP-masked full-cruise mean; cruise φ≈${RAD_CRUISE.phi_MV_low}–${RAD_CRUISE.phi_MV_high} MV, Guo 2015); ` +
    `shielding ≈${RAD_CRUISE.shielding_gcm2} g/cm² as Al `+
    `(${RAD_CRUISE.shielding_low}–${RAD_CRUISE.shielding_high}). Primary-only, no secondaries.`,
);

console.log('\n  ' + '-'.repeat(76));
console.log('  quantity                 model        measured        ratio     in RAD σ');
console.log('  ' + '-'.repeat(76));
console.log(
  `  absorbed dose [mGy/day]  ${f(c.model.D, 7)}      ${f(c.measured.D, 7)}±${f(RAD_CRUISE.doseRate_sigma, 4, 3)}   ${f(c.ratioD, 6)}      ${sig(c.model.D, c.measured.D, RAD_CRUISE.doseRate_sigma)}`,
);
console.log(
  `  dose-equivalent [mSv/d]  ${f(c.model.H, 7)}      ${f(c.measured.H, 7)}±${f(RAD_CRUISE.doseEquivalent_sigma, 4, 2)}   ${f(c.ratioH, 6)}      ${sig(c.model.H, c.measured.H, RAD_CRUISE.doseEquivalent_sigma)}`,
);
console.log(
  `  mean quality ⟨Q⟩          ${f(c.model.Q, 7)}      ${f(c.measured.Q, 7)}±${f(RAD_CRUISE.meanQ_sigma, 4, 2)}   ${f(c.ratioQ, 6)}      ${sig(c.model.Q, c.measured.Q, RAD_CRUISE.meanQ_sigma)}`,
);
console.log('  ' + '-'.repeat(76));
console.log(
  `  model dose-equivalent over W/shielding brackets: ${f(c.H_lo, 5)}–${f(c.H_hi, 5)} mSv/day`,
);

console.log('\n  INTERPRETATION (honest):');
const dir = c.ratioH < 1 ? 'UNDER' : 'OVER';
console.log(
  `   • Dose-equivalent ${dir}-predicted by ${(Math.abs(1 - c.ratioH) * 100).toFixed(0)}% ` +
    `(ratio ${c.ratioH.toFixed(2)}); absorbed dose by ${(Math.abs(1 - c.ratioD) * 100).toFixed(0)}% (ratio ${c.ratioD.toFixed(2)}).`,
);
console.log(
  `   • ⟨Q⟩ is OVER-predicted (${c.model.Q.toFixed(2)} vs ${c.measured.Q.toFixed(2)}): with no nuclear`,
);
console.log('     fragmentation, HZE ions are not broken into lower-LET fragments and no low-Q');
console.log('     secondary protons are added — both of which lower the real ⟨Q⟩.');
console.log('   • Absorbed dose is the more robust comparison (less sensitive to the LET spectrum).');
console.log('   • Phase 5 (projectile fragmentation) softens ⟨Q⟩ but LOWERS D. Secondaries made in the shield are not');
console.log('     transported. Secondary charged particles may contribute substantially; their share is not established.');

const gatePass = noGrossError(c.ratioH) && noGrossError(c.ratioD);
console.log(`\n  RAD benchmark comparison: absorbed dose ${c.ratioD.toFixed(2)}× — experimental validation not established.`);
console.log(`  Gross-error check (D and H within 0.5–2.0 of RAD; says nothing about accuracy): ${gatePass ? 'no gross error' : 'FAIL'}`);
console.log('='.repeat(80));
process.exit(gatePass ? 0 : 1);

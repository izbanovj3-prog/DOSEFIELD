/**
 * Tests added by the 2026-11 physics audit (AUDIT.md, section "Тесты"), to close holes found by
 * mutation testing: each block below names the mutants that previously passed the whole CI net
 * (vitest + validate:phase1..5 + verify:deployed) and now fail here.
 *
 * Three kinds of check, labelled per block:
 *  - HAND VALUE: the expected number was evaluated independently of this code (in Python, from
 *    the published formula and constants), so the tolerance is the rounding of that hand value.
 *  - TRANSCRIPTION / FINGERPRINT: published inputs are frozen; editing them must come with a
 *    re-pull from the source and a new fingerprint. Pinning a measurement tunes nothing.
 *  - REGRESSION PIN: the value this code computed at the numeric freeze (0130722, identical at
 *    d0c0785). NOT a validation target and NOT fitted to anything: it only makes an unintended
 *    change of a reported number fail loudly. Changing a pin requires an explained, approved change.
 */
import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { effectiveCharge } from '../src/physics/effectiveCharge.js';
import { maxEnergyTransfer, kinematics } from '../src/physics/stoppingPower.js';
import { interactionMFP, fragmentYield } from '../src/physics/fragmentation.js';
import { MATERIALS } from '../src/physics/materials.js';
import { M_P_C2 } from '../src/physics/constants.js';
import { getRangeTable } from '../src/physics/ionRange.js';
import { ionStopping, betaFromEnergyPerNucleon } from '../src/physics/ionStopping.js';
import { PSTAR_DATASETS } from '../data/pstar/index.js';
import {
  GCR_SPECIES,
  W_CRUISE_2012,
  differentialFluxMatthia,
  wFromOuluCountsPerMinute,
  OULU_MEAN_ZEITLIN_WINDOW_SEP_MASKED_PER_MIN,
} from '../data/gcr/matthia2013.js';
import { RAD_CRUISE } from '../data/rad/zeitlin2013.js';
import { computeFreeSpaceDose } from '../src/dose/doseModel.js';
import { computeShieldedDose } from '../src/dose/shieldedDose.js';
import { computeFragmentedDose } from '../src/dose/fragmentedDose.js';
import { computeMultiLayerDose, computeMultiLayerFragmentedDose } from '../src/dose/multiLayerDose.js';
import { computeRadComparison } from '../src/dose/radComparison.js';

const rel = (a: number, b: number) => Math.abs(a / b - 1);
const fingerprint = (x: unknown) => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16);

describe('HAND VALUE — formulas evaluated independently (Python), not by this code', () => {
  // Kills M4a (125 → 130 gives 25.694) and M4b (Z^-2/3 → Z^-1/3 gives 26.000). The older test
  // at β = 0.99 cannot see the exponent: there z_eff = 25.99998 for any of these forms.
  it('Barkas z_eff(Fe, β = 0.3) = 26·(1 − exp(−125·0.3·26^(−2/3))) = 25.6375013', () => {
    expect(rel(effectiveCharge(26, 0.3), 25.637501277877803)).toBeLessThan(1e-9);
  });

  // Kills M3b (dropping 2γ·m_e/M moves T_max by +0.225%).
  it('T_max for a 1000 MeV proton = 3.33186356 MeV (full form with 2γ·m_e/M and (m_e/M)²)', () => {
    const { beta2, gamma } = kinematics(1000, M_P_C2);
    expect(rel(maxEnergyTransfer(beta2, gamma, M_P_C2), 3.3318635589810155)).toBeLessThan(1e-9);
  });

  // Kills M10a (r0 1.35 → 1.30 gives λ 23.51) and M10b (b 0.83 → 0.5 gives λ 19.59). The value
  // tests the transcription of r0 and b, whose original source is still unconfirmed (METHODS §10.1).
  it('Bradt–Peters λ(Fe, A = 55.8, in Al A = 26.9815) = 26.9815 / (N_A·π·1.35²·(55.8^⅓ + 26.9815^⅓ − 0.83)² fm²) = 21.80493 g/cm²', () => {
    expect(rel(interactionMFP(55.8, MATERIALS.aluminum!), 21.8049286445923)).toBeLessThan(1e-9);
  });

  // Kills M7e (W constant replaced) and M7g (Oulu slope −0.093 → −0.092) independently of any dose code.
  it('cruise W = −0.093·6357.04 + 638.7 = 47.49528 (Matthiä relation, SEP-masked Oulu mean)', () => {
    expect(OULU_MEAN_ZEITLIN_WINDOW_SEP_MASKED_PER_MIN).toBe(6357.04);
    expect(rel(wFromOuluCountsPerMinute(6357.04), 47.49528)).toBeLessThan(1e-12);
    expect(rel(W_CRUISE_2012, 47.49528)).toBeLessThan(1e-12);
  });
});

describe('TRANSCRIPTION / FINGERPRINT — published inputs are frozen', () => {
  // Kills M12c (measured D 0.458 → 0.50) and M12d (⟨Q⟩ 3.82 → 3.5); before, only H was pinned.
  it('MSL/RAD comparison values as published (Guo et al. 2015, A&A 577 A58; ⟨Q⟩ Zeitlin et al. 2013)', () => {
    expect(RAD_CRUISE).toMatchObject({
      doseRate_mGy_day: 0.458,
      doseRate_sigma: 0.032,
      doseEquivalent_mSv_day: 1.75,
      doseEquivalent_sigma: 0.3,
      meanQ: 3.82,
      meanQ_sigma: 0.25,
      shielding_gcm2: 16,
      shielding_low: 10,
      shielding_high: 20,
    });
  });

  // Kills M12f (a PSTAR row edited by 1%, below the 2.5% gate) and any silent coefficient typo in the
  // GCR or material tables. If one of these fails: re-pull the table from its cited source, check
  // the edit, then update the fingerprint in the same commit and say why.
  it('NIST PSTAR tables (5 shipped materials) unchanged', () => {
    expect(fingerprint(PSTAR_DATASETS)).toBe('0323c5846de66065');
  });
  it('Matthiä 2013 GCR coefficients (28 species) unchanged', () => {
    expect(fingerprint(GCR_SPECIES)).toBe('abb71e36585841ce');
  });
  it('MSL/RAD record unchanged', () => {
    expect(fingerprint(RAD_CRUISE)).toBe('174c927be82a4f2e');
  });
  it('material inputs (Z/A, I, ρ, Sternheimer set, composition) unchanged', () => {
    expect(fingerprint(MATERIALS)).toBe('ebcc75d090bd2289');
  });
});

describe('INVARIANT — must hold by construction, no fitted number involved', () => {
  // Kills M9b (Jacobian only for the innermost layer) and M9c (outermost layer skipped) through
  // physics, not only through the mirror implementation in src/ui/spectrum.ts.
  it('splitting one layer into two of the same material changes nothing (Al 10 + Al 5 ≡ Al 15)', () => {
    const one = computeMultiLayerDose([{ material: 'aluminum', thickness: 15 }], 0);
    const two = computeMultiLayerDose(
      [{ material: 'aluminum', thickness: 10 }, { material: 'aluminum', thickness: 5 }],
      0,
    );
    expect(rel(two.doseEquivalent_mSv_day, one.doseEquivalent_mSv_day)).toBeLessThan(1e-6);
    expect(rel(two.absorbedDose_mGy_day, one.absorbedDose_mGy_day)).toBeLessThan(1e-6);
    const oneF = computeMultiLayerFragmentedDose([{ material: 'aluminum', thickness: 15 }], 0);
    const twoF = computeMultiLayerFragmentedDose(
      [{ material: 'aluminum', thickness: 10 }, { material: 'aluminum', thickness: 5 }],
      0,
    );
    expect(rel(twoF.doseEquivalent_mSv_day, oneF.doseEquivalent_mSv_day)).toBeLessThan(1e-6);
  });

  // Kills M8d (spectrum floor 10 → 12 MeV/n moved t = 0 by 4.8e-3). Actual agreement at the default
  // grid: 1.7e-4 (shielded) and 6.1e-4 (fragmented); the existing tests allow 1e-2.
  it('t = 0 reduces to free space to 1e-3 (shielded and fragmented)', () => {
    const free = computeFreeSpaceDose(0).doseEquivalent_mSv_day;
    expect(rel(computeShieldedDose('aluminum', 0, 0).doseEquivalent_mSv_day, free)).toBeLessThan(1e-3);
    expect(rel(computeFragmentedDose('aluminum', 0, 0).doseEquivalent_mSv_day, free)).toBeLessThan(1e-3);
  });
});

describe('AUTHOR DECISION (audit F1, 2026-11) — protons removed by nuclear interactions are a loss', () => {
  // Kept on purpose and documented in METHODS §7: a proton's nuclear-interaction products are the
  // untransported secondary field, so it has no fragment yield. Changing this changes the
  // fragmentation-mode numbers and needs a new, explained decision.
  it('the proton fragment yield is empty, heavier ions conserve charge', () => {
    expect(fragmentYield(1, 1)).toEqual([]);
    const fe = fragmentYield(26, 55.8);
    expect(fe.reduce((s, f) => s + f.Z * f.multiplicity, 0)).toBeCloseTo(26, 9);
  });
  it('behind 16 g/cm² Al the proton dose in fragmentation mode is exp(−t/λ_p) of primaries mode', () => {
    const lam = interactionMFP(1, MATERIALS.aluminum!);
    const fr = computeFragmentedDose('aluminum', 16, W_CRUISE_2012).perSpecies.find((s) => s.Z === 1)!;
    const pr = computeShieldedDose('aluminum', 16, W_CRUISE_2012).perSpecies.find((s) => s.Z === 1)!;
    // 0.5%: the two engines differ by ≈0.2% for protons (tissue term uses u·c² vs m_p·c², audit F3)
    expect(rel(fr.dose_mGy_day / pr.dose_mGy_day, Math.exp(-16 / lam))).toBeLessThan(5e-3);
  });
});

describe('INPUT GUARDS — latent bugs found by the audit fail loudly instead of returning a wrong number', () => {
  it('range tables are cached per (material, Z, A), not per (material, Z)', () => {
    const he4 = getRangeTable(2, 4, MATERIALS.water!);
    const he3 = getRangeTable(2, 3, MATERIALS.water!);
    expect(he3).not.toBe(he4);
    expect(he3.A).toBe(3);
    expect(he4.A).toBe(4);
    expect(getRangeTable(2, 4, MATERIALS.water!)).toBe(he4); // the cache still works
  });
  it('Z = 1 with A ≠ 1 is refused (the proton rest mass would be wrong)', () => {
    expect(() => ionStopping(100, 1, 2, MATERIALS.water!)).toThrow();
    expect(() => betaFromEnergyPerNucleon(100, 1, 2)).toThrow();
    expect(ionStopping(100, 1, 1, MATERIALS.water!).massStopping).toBeGreaterThan(0);
  });
  it('W outside the stated validity 0 ≤ W ≤ 200 is refused instead of returning NaN', () => {
    expect(() => differentialFluxMatthia(1, 1000, -1)).toThrow(RangeError);
    expect(() => differentialFluxMatthia(1, 1000, 201)).toThrow(RangeError);
    expect(() => computeFreeSpaceDose(-1)).toThrow(RangeError);
    expect(differentialFluxMatthia(1, 1000, 0)).toBeGreaterThan(0);
    expect(differentialFluxMatthia(1, 1000, 200)).toBeGreaterThan(0);
  });
});

describe('REGRESSION PIN — values computed at the numeric freeze (not targets, not fitted)', () => {
  // 1e-6 relative: the reproduction is bit-identical across commits (evidence/freeze.md), so this
  // leaves room only for last-digit platform noise, not for a physics change.
  const PIN = 1e-6;

  it('free space, W = 0: D 0.4824113527, H 2.935730153, ⟨Q⟩ 6.085532889', () => {
    const r = computeFreeSpaceDose(0);
    expect(rel(r.absorbedDose_mGy_day, 0.4824113527)).toBeLessThan(PIN);
    expect(rel(r.doseEquivalent_mSv_day, 2.935730153)).toBeLessThan(PIN);
    expect(rel(r.meanQ, 6.085532889)).toBeLessThan(PIN);
  });

  it('RAD point (Al 16, W = 47.4953) primaries: ⟨Q⟩ 4.995330445, D bracket 0.2510018342–0.2766551425', () => {
    const c = computeRadComparison();
    expect(rel(c.model.Q, 4.995330445)).toBeLessThan(PIN);
    expect(rel(c.D_lo, 0.2510018342)).toBeLessThan(PIN);
    expect(rel(c.D_hi, 0.2766551425)).toBeLessThan(PIN);
  });

  // Kills M10a/M10b at the dose level: before, fragmentation numbers were only checked for direction.
  it('RAD point with fragmentation: D 0.2211339945, H 1.016716418, ⟨Q⟩ 4.597739125', () => {
    const f = computeFragmentedDose('aluminum', RAD_CRUISE.shielding_gcm2, W_CRUISE_2012);
    expect(rel(f.absorbedDose_mGy_day, 0.2211339945)).toBeLessThan(PIN);
    expect(rel(f.doseEquivalent_mSv_day, 1.016716418)).toBeLessThan(PIN);
    expect(rel(f.meanQ, 4.597739125)).toBeLessThan(PIN);
  });

  it('polyethylene vs aluminium at 20 g/cm², W = 0: 11.57327364% (primaries), 33.30908092% (fragmentation)', () => {
    const adv = (a: number, b: number) => 100 * (1 - b / a);
    const prim = adv(
      computeShieldedDose('aluminum', 20, 0).doseEquivalent_mSv_day,
      computeShieldedDose('polyethylene', 20, 0).doseEquivalent_mSv_day,
    );
    const frag = adv(
      computeFragmentedDose('aluminum', 20, 0).doseEquivalent_mSv_day,
      computeFragmentedDose('polyethylene', 20, 0).doseEquivalent_mSv_day,
    );
    expect(rel(prim, 11.57327364)).toBeLessThan(PIN);
    expect(rel(frag, 33.30908092)).toBeLessThan(PIN);
  });

  // Kills M9a (layer loop reversed), which before was caught only by the mirror code in spectrum.ts.
  it('two-layer stack Al 10 + PE 5 at W = 0: H 1.666127205; the reversed stack differs (1.676490764)', () => {
    const s = [
      { material: 'aluminum', thickness: 10 },
      { material: 'polyethylene', thickness: 5 },
    ];
    expect(rel(computeMultiLayerDose(s, 0).doseEquivalent_mSv_day, 1.666127205)).toBeLessThan(PIN);
    expect(rel(computeMultiLayerDose([...s].reverse(), 0).doseEquivalent_mSv_day, 1.676490764)).toBeLessThan(PIN);
  });
});

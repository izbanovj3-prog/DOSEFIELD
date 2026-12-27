/**
 * Heavy-ion electronic mass stopping power via effective-charge (z_eff²) scaling of the
 * Phase-1 Bethe engine.
 *
 * Physics (project spec): at EQUAL energy-per-nucleon all ions share the same velocity β,
 * and the Bethe stopping number L(β) is charge-independent in our approximation, so
 *
 *   S_ion(E/n) = z_eff(Z, β)² · S_proton(E/n)          [MeV·cm²/g]
 *
 * This is exactly the Bethe formula evaluated with z = z_eff at the ion's β, which is how
 * we compute it (reusing `electronicMassStoppingPower`, compared with PSTAR for protons).
 *
 * APPROXIMATIONS (labeled): omits Barkas (z³) and Bloch (z⁴) corrections and any nuclear
 * charge-changing (fragmentation) — primaries only. Effective charge from Barkas (1963).
 */

import { kinematics, electronicMassStoppingPower } from './stoppingPower.js';
import { effectiveCharge } from './effectiveCharge.js';
import { M_P_C2, M_U_C2 } from './constants.js';
import type { Material } from './materials.js';

export interface IonStoppingResult {
  /** velocity β = v/c */
  beta: number;
  /** Barkas effective charge */
  zEff: number;
  /** electronic mass stopping power, MeV·cm²/g */
  massStopping: number;
}

/**
 * The rest mass below is m_p for Z = 1 and A·u otherwise, with T = E_n·A. That is right only if a
 * Z = 1 projectile has A = 1: for a deuteron (Z = 1, A = 2) it would use m_p with T = 2·E_n and
 * return a wrong β (0.566 instead of 0.430 at 100 MeV/n). No caller does this today (audit
 * 2026-11), so refuse it loudly instead of returning a wrong number.
 */
function assertProtonIsA1(Z: number, A: number): void {
  if (Z === 1 && A !== 1) {
    throw new Error(`ionStopping: Z = 1 is modelled as a proton (A = 1); got A = ${A}`);
  }
}

/** β = v/c for an ion at kinetic energy per nucleon E_n [MeV/n]. */
export function betaFromEnergyPerNucleon(E_n_MeV: number, Z: number, A: number): number {
  assertProtonIsA1(Z, A);
  const restMass = Z === 1 ? M_P_C2 : A * M_U_C2;
  const { beta2 } = kinematics(E_n_MeV * A, restMass);
  return Math.sqrt(beta2);
}

/**
 * Electronic mass stopping power [MeV·cm²/g] of ion (Z, A) at energy/nucleon E_n in `mat`.
 */
export function ionStopping(E_n_MeV: number, Z: number, A: number, mat: Material): IonStoppingResult {
  assertProtonIsA1(Z, A);
  const restMass = Z === 1 ? M_P_C2 : A * M_U_C2;
  const T_total = E_n_MeV * A;
  const { beta2 } = kinematics(T_total, restMass);
  const beta = Math.sqrt(beta2);
  const zEff = effectiveCharge(Z, beta);
  const massStopping = electronicMassStoppingPower(T_total, mat, zEff, restMass);
  return { beta, zEff, massStopping };
}

/** Convenience: just the mass stopping power [MeV·cm²/g]. */
export function ionMassStoppingPower(E_n_MeV: number, Z: number, A: number, mat: Material): number {
  return ionStopping(E_n_MeV, Z, A, mat).massStopping;
}

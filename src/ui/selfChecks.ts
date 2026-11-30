/**
 * Live self-checks shown in the Validation Suite. Run by the worker on every configuration change
 * and by test/selfChecks.test.ts, so what the user sees is also what CI checks.
 *
 * Each check is a property the model must have, evaluated at fixed probes that depend only on the
 * solar modulation W; any of them can fail if the physics code regresses. (Until 2026-11 two of
 * the five were arithmetic identities — duration linearity and rate × days = total — which could
 * never fail; they were replaced by checks 3 and 5 below.)
 */
import { computeShieldedDose } from '../dose/shieldedDose.js';
import { computeFreeSpaceDose } from '../dose/doseModel.js';
import { computeNistStoppingSummary } from '../validation/validationSummary.js';

export interface SelfCheck {
  name: string;
  pass: boolean;
  detail: string;
}

/** Relative tolerance of the zero-thickness identity (actual ≤ 1.7e-4 over W = 0…130). */
export const ZERO_THICKNESS_TOL = 1e-3;
/** The stopping-power tolerance a shipped material must meet above 10 MeV (test/physics.test.ts). */
export const PSTAR_GATE_PCT = 2.5;

export function runSelfChecks(W: number): SelfCheck[] {
  const out: SelfCheck[] = [];

  // 1 — thick shielding reduces dose-equivalent. Worded for a THICK shield: slowing primaries raises
  // their LET and Q, and the 10 MeV/n spectrum floor matters at small t, so a thin shield can raise
  // the dose slightly before it falls.
  const free = computeFreeSpaceDose(W);
  const thick = computeShieldedDose('aluminum', 40, W).doseEquivalent_mSv_day;
  out.push({
    name: 'Thick shielding reduces dose',
    pass: thick < free.doseEquivalent_mSv_day,
    detail: `Al 40 g/cm² ${thick.toFixed(2)} < free space ${free.doseEquivalent_mSv_day.toFixed(2)} mSv/day`,
  });

  // 2 — solar-modulation monotonicity: more modulation (higher W) → less GCR → less dose.
  const Wpts = [0, 43, 87, 130];
  const Hs = Wpts.map((w) => computeFreeSpaceDose(w).doseEquivalent_mSv_day);
  let mono = true;
  for (let i = 1; i < Hs.length; i++) if (!(Hs[i]! < Hs[i - 1]!)) mono = false;
  out.push({
    name: 'Solar modulation monotonic (↑W → ↓dose)',
    pass: mono,
    detail: `W 0→130: ${Hs.map((h) => h.toFixed(2)).join(' > ')} mSv/day`,
  });

  // 3 — zero shield thickness reproduces the free-space result (two separate code paths).
  const zero = computeShieldedDose('aluminum', 0, W);
  const relH = Math.abs(zero.doseEquivalent_mSv_day / free.doseEquivalent_mSv_day - 1);
  const relD = Math.abs(zero.absorbedDose_mGy_day / free.absorbedDose_mGy_day - 1);
  const rel = Math.max(relH, relD);
  out.push({
    name: 'Zero thickness = free space',
    pass: rel < ZERO_THICKNESS_TOL,
    detail: `t = 0 vs free space: |ΔH|, |ΔD| ≤ ${(100 * rel).toFixed(3)} % (limit ${100 * ZERO_THICKNESS_TOL} %)`,
  });

  // 4 — material ordering at equal areal density: H₂ < polyethylene < aluminium.
  const al = computeShieldedDose('aluminum', 10, W).doseEquivalent_mSv_day;
  const pe = computeShieldedDose('polyethylene', 10, W).doseEquivalent_mSv_day;
  const h2 = computeShieldedDose('hydrogen', 10, W).doseEquivalent_mSv_day;
  out.push({
    name: 'Material ordering H₂ < PE < Al',
    pass: h2 < pe && pe < al,
    detail: `@10 g/cm²: H₂ ${h2.toFixed(2)} < PE ${pe.toFixed(2)} < Al ${al.toFixed(2)} mSv/day`,
  });

  // 5 — the stopping-power engine still agrees with NIST PSTAR (all five materials, ≥ 10 MeV).
  const pstar = computeNistStoppingSummary().maxSolidPct;
  out.push({
    name: 'Stopping power within PSTAR tolerance',
    pass: pstar < PSTAR_GATE_PCT,
    detail: `max |S − PSTAR| ≥ 10 MeV, five materials: ${pstar.toFixed(2)} % < ${PSTAR_GATE_PCT} %`,
  });

  return out;
}

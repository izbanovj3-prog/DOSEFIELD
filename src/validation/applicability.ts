/**
 * Where the primaries-only picture stops being a small approximation (no physics is changed here).
 *
 * The model slows primaries down but lets none of them disappear in nuclear collisions. The share
 * of its dose carried by nuclei that would already have collided in the shield measures how much
 * of the result rests on that omission:
 *
 *   share(t, W) = Σ_Z H_Z(t, W)·[1 − e^(−t/λ_Z)] / Σ_Z H_Z(t, W),   λ_Z = interactionMFP(A_Z, shield)
 *
 * H_Z is the model's own dose (or dose equivalent) per species, λ_Z the model's own Bradt–Peters
 * mean free path: no measurement and no other code enters. Limits: share(0) = 0, share → 1 for thick
 * shields, monotonic in t. It is NOT an error estimate: a collision leaves fragments and secondaries
 * that still give dose, so the error of H can be smaller or larger than the share.
 */
import { GCR_SPECIES } from '../../data/gcr/matthia2013.js';
import { computeShieldedDose } from '../dose/shieldedDose.js';
import { interactionMFP } from '../physics/fragmentation.js';
import { MATERIALS } from '../physics/materials.js';

/** Share of the primaries-mode D and H behind t g/cm² carried by nuclei that would have collided. */
export function interactedShare(shieldKey: string, t: number, W: number, perDecade = 100): { D: number; H: number } {
  const material = MATERIALS[shieldKey];
  if (!material) throw new RangeError(`unknown shield material: ${shieldKey}`);
  if (!(Number.isFinite(t) && t >= 0)) throw new RangeError(`areal density must be ≥ 0 g/cm², got ${t}`);
  let D = 0, H = 0, d = 0, h = 0;
  for (const s of computeShieldedDose(shieldKey, t, W, perDecade).perSpecies) {
    const sp = GCR_SPECIES.find((g) => g.Z === s.Z)!;
    const p = -Math.expm1(-t / interactionMFP(sp.A, material));
    D += s.dose_mGy_day; H += s.doseEq_mSv_day;
    d += p * s.dose_mGy_day; h += p * s.doseEq_mSv_day;
  }
  return { D: d / D, H: h / H };
}

/**
 * Areal density [g/cm²] at which the H share reaches one half, at W = 47.50, rounded to 0.5.
 * Derived, not chosen: test/applicability.test.ts recomputes every value from interactedShare().
 * "One half" is a stated convention for the notice, not an accuracy limit.
 */
export const HALF_INTERACTED_GCM2: Readonly<Record<string, number>> = {
  aluminum: 20.5, water: 8.5, polyethylene: 7, methane: 5, hydrogen: 2,
};

/**
 * True when a stack (outermost first) is thicker than its half-interacted depth: Σ tᵢ/t½ᵢ > 1.
 * A bad thickness throws: NaN would otherwise compare as "thin" and hide the notice.
 */
export function beyondHalfInteracted(layers: ReadonlyArray<{ material: string; thickness: number }>): boolean {
  let depth = 0;
  for (const l of layers) {
    const half = HALF_INTERACTED_GCM2[l.material];
    if (half === undefined) throw new RangeError(`unknown shield material: ${l.material}`);
    if (!(Number.isFinite(l.thickness) && l.thickness >= 0)) throw new RangeError(`areal density must be ≥ 0 g/cm², got ${l.thickness}`);
    depth += l.thickness / half;
  }
  return depth > 1;
}

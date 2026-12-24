/**
 * The applicability notice (METHODS §13 item 12): its thicknesses are recomputed from the model here,
 * so they cannot become unexplained constants, and its limits and boundary behaviour are pinned.
 */
import { describe, it, expect } from 'vitest';
import { beyondHalfInteracted, HALF_INTERACTED_GCM2, interactedShare } from '../src/validation/applicability.js';
import { MATERIALS } from '../src/physics/materials.js';
import { W_CRUISE_2012 } from '../data/gcr/matthia2013.js';

describe('interactedShare', () => {
  it('is 0 without a shield, rises with thickness and stays below 1', () => {
    const h = [0, 1, 5, 20, 60, 200].map((t) => interactedShare('aluminum', t, 47.5, 40));
    expect(h[0]).toEqual({ D: 0, H: 0 });
    for (let i = 1; i < h.length; i++) {
      expect(h[i]!.H).toBeGreaterThan(h[i - 1]!.H);
      expect(h[i]!.D).toBeGreaterThan(h[i - 1]!.D);
      expect(h[i]!.H).toBeLessThan(1);
    }
  });

  it('is linear in t for a thin shield, and larger for H than for D (heavy nuclei collide sooner)', () => {
    const a = interactedShare('aluminum', 0.01, 47.5, 40);
    const b = interactedShare('aluminum', 0.02, 47.5, 40);
    expect(b.H / a.H).toBeCloseTo(2, 2);
    expect(a.H).toBeGreaterThan(a.D);
  });

  it('is deterministic and rejects bad input', () => {
    expect(interactedShare('water', 10, 47.5, 40)).toEqual(interactedShare('water', 10, 47.5, 40));
    expect(() => interactedShare('lead', 10, 47.5)).toThrow(RangeError);
    for (const t of [-1, Number.NaN, Number.POSITIVE_INFINITY]) expect(() => interactedShare('aluminum', t, 47.5)).toThrow(RangeError);
  });
});

describe('HALF_INTERACTED_GCM2', () => {
  it('covers exactly the shipped materials', () => {
    expect(Object.keys(HALF_INTERACTED_GCM2).sort()).toEqual(Object.keys(MATERIALS).sort());
  });

  for (const [key, half] of Object.entries(HALF_INTERACTED_GCM2)) {
    it(`${key}: the H share crosses 1/2 within ±0.25 g/cm² of ${half}`, () => {
      expect(interactedShare(key, half - 0.25, W_CRUISE_2012).H).toBeLessThan(0.5);
      expect(interactedShare(key, half + 0.25, W_CRUISE_2012).H).toBeGreaterThan(0.5);
    });
  }

  it('depends little on solar activity: aluminium at W = 0 and 130 stays within 0.45…0.55', () => {
    for (const W of [0, 130]) {
      const { H } = interactedShare('aluminum', HALF_INTERACTED_GCM2.aluminum!, W, 40);
      expect(H).toBeGreaterThan(0.45);
      expect(H).toBeLessThan(0.55);
    }
  });
});

describe('beyondHalfInteracted (when the site shows the notice)', () => {
  const al = (thickness: number) => ({ material: 'aluminum', thickness });
  const pe = (thickness: number) => ({ material: 'polyethylene', thickness });
  it('is strict at the boundary and false for no shield', () => {
    expect(beyondHalfInteracted([])).toBe(false);
    expect(beyondHalfInteracted([al(0)])).toBe(false);
    expect(beyondHalfInteracted([al(20.5)])).toBe(false);
    expect(beyondHalfInteracted([al(20.6)])).toBe(true);
    expect(beyondHalfInteracted([pe(10)])).toBe(true);
  });
  it('adds the layers up, in any order', () => {
    expect(beyondHalfInteracted([al(15)])).toBe(false);
    expect(beyondHalfInteracted([pe(5)])).toBe(false);
    expect(beyondHalfInteracted([al(15), pe(5)])).toBe(true);
    expect(beyondHalfInteracted([pe(5), al(15)])).toBe(true);
  });
  it('rejects an unknown material', () => {
    expect(() => beyondHalfInteracted([{ material: 'lead', thickness: 1 }])).toThrow(RangeError);
  });
  it('rejects a thickness that is not a number ≥ 0 instead of hiding the notice', () => {
    for (const t of [Number.NaN, -1, Number.POSITIVE_INFINITY]) expect(() => beyondHalfInteracted([al(40), al(t)])).toThrow(RangeError);
  });
});

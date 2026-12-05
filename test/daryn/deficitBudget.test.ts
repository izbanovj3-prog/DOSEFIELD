/**
 * Absorbed-dose deficit waterfall (prereg/06_deficit_budget.md, ARCHITECTURE.md §6): arithmetic of
 * buildDeficitBudget on synthetic inputs. Steps in the pre-registered order: model, + neutrons
 * (extrapolated 0.006 in the main column), + inputs (larger p95 D − model D), + geometry (family max
 * D − uniform 16 g/cm² D), residual = measured − sum. Prediction: residual > 50 % of the deficit.
 */
import { describe, it, expect } from 'vitest';
import { buildDeficitBudget, type DeficitBudgetInputs } from '../../src/validation/deficitBudget.js';

const inputs: DeficitBudgetInputs = {
  modelD: 0.264,
  neutronMeasured: 0.0038,
  neutronExtrapolated: 0.006,
  p95D_correlated: 0.3,
  p95D_independent: 0.31,
  familyMaxD_primaries: 0.29,
  uniform16D: 0.262,
  measuredD: 0.458,
  measuredSigmaD: 0.032,
};

describe('buildDeficitBudget', () => {
  const b = buildDeficitBudget(inputs);

  it('step increments follow prereg/06', () => {
    expect(b.model).toBe(0.264);
    expect(b.neutronMeasured).toBe(0.0038);
    expect(b.neutronExtrapolated).toBe(0.006);
    expect(b.mcP95Increment).toBeCloseTo(0.31 - 0.264, 12); // the larger of the two flux scenarios
    expect(b.mcP95Scenario).toBe('independent');
    expect(b.geometryIncrement).toBeCloseTo(0.29 - 0.262, 12);
    expect(b.explained).toBeCloseTo(0.006 + 0.046 + 0.028, 12);
    expect(b.measured).toBe(0.458);
  });

  it('residual = measured − (model + neutrons + inputs + geometry); deficit = measured − model; share = residual / deficit', () => {
    expect(b.residual).toBeCloseTo(0.458 - (0.264 + 0.006 + 0.046 + 0.028), 12);
    expect(b.deficit).toBeCloseTo(0.458 - 0.264, 12);
    expect(b.residualShareOfDeficit).toBeCloseTo(b.residual / b.deficit, 12);
    expect(b.residualShareOfDeficit).toBeCloseTo(0.114 / 0.194, 9);
    expect(b.residualHolds).toBe(true);
  });

  it('the waterfall steps are in the fixed order and add up to the measured value', () => {
    expect(b.steps.map((s) => s.key)).toEqual(['model', 'neutrons', 'inputs', 'geometry', 'residual']);
    const values = b.steps.map((s) => s.value);
    const expected = [0.264, 0.006, 0.046, 0.028, 0.114];
    values.forEach((v, i) => expect(v, b.steps[i]!.key).toBeCloseTo(expected[i]!, 12));
    let run = 0;
    for (const s of b.steps) {
      run += s.value;
      expect(s.cumulative, s.key).toBeCloseTo(run, 12);
    }
    expect(b.steps.at(-1)!.cumulative).toBeCloseTo(b.measured, 12);
    const sumBeforeResidual = values.slice(0, 4).reduce((s, v) => s + v, 0);
    expect(b.steps.at(-1)!.value).toBeCloseTo(b.measured - sumBeforeResidual, 12);
  });

  it('variant: measured neutrons (0.0038) instead of 0.006', () => {
    const v = b.variantNeutronMeasured;
    expect(v.neutrons).toBe(0.0038);
    expect(v.target).toBe(0.458);
    expect(v.explained).toBeCloseTo(0.0038 + 0.046 + 0.028, 12);
    expect(v.residual).toBeCloseTo(0.458 - 0.264 - v.explained, 12);
    expect(v.residualShareOfDeficit).toBeCloseTo(v.residual / v.deficit, 12);
  });

  it('variant: target = measured − 1σ (0.426)', () => {
    const v = b.variantMeasuredMinus1Sigma;
    expect(v.target).toBeCloseTo(0.426, 12);
    expect(v.explained).toBeCloseTo(b.explained, 12);
    expect(v.residual).toBeCloseTo(0.426 - 0.264 - b.explained, 12);
    expect(v.residualShareOfDeficit).toBeCloseTo(v.residual / v.deficit, 12);
  });

  it('the larger p95 scenario is taken whichever it is', () => {
    const c = buildDeficitBudget({ ...inputs, p95D_correlated: 0.33 });
    expect(c.mcP95Scenario).toBe('correlated');
    expect(c.mcP95Increment).toBeCloseTo(0.33 - 0.264, 12);
  });

  it('prediction falsified when steps 2–4 close ≥ 50 % of the deficit', () => {
    const f = buildDeficitBudget({ ...inputs, p95D_independent: 0.4 });
    expect(f.residualShareOfDeficit).toBeLessThan(0.5);
    expect(f.residualHolds).toBe(false);
  });

  it('exactly 50 % is not "more than 50 %" (dyadic inputs, exact arithmetic)', () => {
    const e = buildDeficitBudget({
      modelD: 0.25,
      neutronMeasured: 0.0625,
      neutronExtrapolated: 0.125,
      p95D_correlated: 0.3125,
      p95D_independent: 0.25,
      familyMaxD_primaries: 0.5625,
      uniform16D: 0.5,
      measuredD: 0.75,
      measuredSigmaD: 0.0625,
    });
    expect(e.explained).toBe(0.25);
    expect(e.residual).toBe(0.25);
    expect(e.residualShareOfDeficit).toBe(0.5);
    expect(e.residualHolds).toBe(false);
  });

  it('is pure: same inputs → same output, inputs untouched', () => {
    const copy = structuredClone(inputs);
    expect(buildDeficitBudget(inputs)).toEqual(b);
    expect(inputs).toEqual(copy);
  });
});

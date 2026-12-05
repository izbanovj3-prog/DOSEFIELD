/**
 * Absorbed-dose deficit waterfall (prereg/06_deficit_budget.md). A pure function of numbers that
 * were already computed and committed elsewhere (paper1_results_0130722.json and
 * evidence/daryn/03_mc_deficit/results.json); it computes nothing physical and changes no number.
 *
 * Steps, in the pre-registered order:
 *   1 model D at the RAD point;
 *   2 + neutrons (Köhler et al. 2015): 0.006 mGy/day extrapolated in the main column, 0.0038 measured as a variant;
 *   3 + input uncertainty: p95 D of analysis 03 minus the central model D, the larger flux scenario;
 *   4 + geometry: max D over the shell family (analysis 03 part B, primaries) minus D of the uniform 16 g/cm² shell;
 *   5 residual to the measured D = measured − (1 + 2 + 3 + 4).
 * Increments 3 and 4 are added as if independent, which deliberately overstates the explained part.
 */

export interface DeficitBudgetInputs {
  /** step 1: computeRadComparison().model.D, mGy/day */
  modelD: number;
  /** Köhler et al. 2015, mGy/day */
  neutronMeasured: number;
  neutronExtrapolated: number;
  /** analysis 03, part A */
  p95D_correlated: number;
  p95D_independent: number;
  /** analysis 03, part B (primaries) */
  familyMaxD_primaries: number;
  /** D of the uniform 16 g/cm² shell (primaries) — the geometry reference */
  uniform16D: number;
  /** MSL/RAD, Zeitlin et al. 2013 */
  measuredD: number;
  measuredSigmaD: number;
}

export interface WaterfallStep {
  key: 'model' | 'neutrons' | 'inputs' | 'geometry' | 'residual';
  /** the increment of this step (for 'model': the model value itself), mGy/day */
  value: number;
  /** running total after this step, mGy/day */
  cumulative: number;
}

export interface DeficitBudgetVariant {
  target: number;
  neutrons: number;
  explained: number;
  residual: number;
  deficit: number;
  residualShareOfDeficit: number;
}

export interface DeficitBudget {
  model: number;
  neutronMeasured: number;
  neutronExtrapolated: number;
  mcP95Increment: number;
  mcP95Scenario: 'correlated' | 'independent';
  geometryIncrement: number;
  /** steps 2–4 (main column: extrapolated neutrons) */
  explained: number;
  residual: number;
  measured: number;
  /** measured − model */
  deficit: number;
  residualShareOfDeficit: number;
  /** prediction: residual > 50 % of the deficit */
  residualHolds: boolean;
  steps: WaterfallStep[];
  /** without a verdict: measured neutrons (0.0038) instead of 0.006 */
  variantNeutronMeasured: DeficitBudgetVariant;
  /** without a verdict: target measured − 1σ */
  variantMeasuredMinus1Sigma: DeficitBudgetVariant;
}

function variant(i: DeficitBudgetInputs, target: number, neutrons: number, mc: number, geo: number): DeficitBudgetVariant {
  const explained = neutrons + mc + geo;
  const residual = target - (i.modelD + explained);
  const deficit = target - i.modelD;
  return { target, neutrons, explained, residual, deficit, residualShareOfDeficit: residual / deficit };
}

export function buildDeficitBudget(i: DeficitBudgetInputs): DeficitBudget {
  const mcScenario = i.p95D_independent > i.p95D_correlated ? 'independent' : 'correlated';
  const mcP95Increment = Math.max(i.p95D_correlated, i.p95D_independent) - i.modelD;
  const geometryIncrement = i.familyMaxD_primaries - i.uniform16D;
  const main = variant(i, i.measuredD, i.neutronExtrapolated, mcP95Increment, geometryIncrement);
  let cum = i.modelD;
  const steps: WaterfallStep[] = [{ key: 'model', value: i.modelD, cumulative: cum }];
  for (const [key, value] of [
    ['neutrons', i.neutronExtrapolated],
    ['inputs', mcP95Increment],
    ['geometry', geometryIncrement],
  ] as const) {
    cum += value;
    steps.push({ key, value, cumulative: cum });
  }
  steps.push({ key: 'residual', value: main.residual, cumulative: cum + main.residual });
  return {
    model: i.modelD,
    neutronMeasured: i.neutronMeasured,
    neutronExtrapolated: i.neutronExtrapolated,
    mcP95Increment,
    mcP95Scenario: mcScenario,
    geometryIncrement,
    explained: main.explained,
    residual: main.residual,
    measured: i.measuredD,
    deficit: main.deficit,
    residualShareOfDeficit: main.residualShareOfDeficit,
    residualHolds: main.residualShareOfDeficit > 0.5,
    steps,
    variantNeutronMeasured: variant(i, i.measuredD, i.neutronMeasured, mcP95Increment, geometryIncrement),
    variantMeasuredMinus1Sigma: variant(i, i.measuredD - i.measuredSigmaD, i.neutronExtrapolated, mcP95Increment, geometryIncrement),
  };
}

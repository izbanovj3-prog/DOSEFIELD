/**
 * Run the pre-registered Monte-Carlo input-uncertainty study (evidence/uq_mc/ASSUMPTIONS.md)
 * and write evidence/uq_mc/results.json and a printed summary.
 *
 *   npx tsx scripts/uq_monte_carlo.ts [out.json]
 *
 * Deterministic (fixed seed). Takes about 6 minutes: 4000 joint samples + 4 one-at-a-time runs
 * of 4000, ≈ 17 ms per engine call. Nothing here changes a reported number.
 */
import { writeFileSync } from 'node:fs';
import {
  runMonteCarlo,
  summarize,
  FLUX_SIGMA_BY_GROUP,
  FLUX_GROUPS,
  type McConfig,
  type FluxGroup,
} from '../src/validation/monteCarlo.js';
import { computeNistStoppingSummary } from '../src/validation/validationSummary.js';
import { doseRelUncertainty } from '../src/validation/uncertainty.js';
import { computeRadComparison } from '../src/dose/radComparison.js';
import { RAD_CRUISE } from '../data/rad/zeitlin2013.js';
import {
  W_CRUISE_2012,
  W_CRUISE_2012_UNMASKED,
  W_CRUISE_FULL,
  W_CRUISE_FULL_UNMASKED,
} from '../data/gcr/matthia2013.js';

const implRel = computeNistStoppingSummary().maxSolidPct / 100;
const sigmaStop = Math.hypot(0.04, implRel);
const Ws = [W_CRUISE_2012, W_CRUISE_2012_UNMASKED, W_CRUISE_FULL, W_CRUISE_FULL_UNMASKED];
const all = { flux: true, tissue: true, shield: true, W: true, t: true };
const none = { flux: false, tissue: false, shield: false, W: false, t: false };

const cfg: McConfig = {
  seed: 20261128,
  n: 4000,
  sigmaTissue: sigmaStop,
  sigmaShield: sigmaStop,
  W: [Math.min(...Ws), Math.max(...Ws)],
  t: [RAD_CRUISE.shielding_low, RAD_CRUISE.shielding_gcm2, RAD_CRUISE.shielding_high],
  fluxSigma: { ...FLUX_SIGMA_BY_GROUP } as Record<FluxGroup, number>,
  vary: all,
  centralW: W_CRUISE_2012,
  centralT: RAD_CRUISE.shielding_gcm2,
};

const head = computeRadComparison();
const t0 = Date.now();
const log = (s: string) => console.log(s);

log(`seed ${cfg.seed}, N ${cfg.n}; implementation deviation ${(implRel * 100).toFixed(3)}% → stopping σ ${(sigmaStop * 100).toFixed(3)}%`);
log(`W uniform [${cfg.W[0].toFixed(4)}, ${cfg.W[1].toFixed(4)}]; t triangular(${cfg.t.join(', ')}) g/cm²`);
log(`headline (deterministic): H ${head.model.H.toFixed(4)} mSv/d, D ${head.model.D.toFixed(4)} mGy/d, <Q> ${head.model.Q.toFixed(3)}`);

const joint = runMonteCarlo(cfg);
log(`joint run done in ${((Date.now() - t0) / 1000).toFixed(0)} s`);

const inputs = ['flux', 'tissue', 'shield', 'W', 't'] as const;
const oat: Record<string, ReturnType<typeof runMonteCarlo>> = {};
for (const k of inputs) {
  oat[k] = runMonteCarlo({ ...cfg, vary: { ...none, [k]: true } });
  log(`one-at-a-time ${k} done (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}

const result: any = {
  assumptions: 'evidence/uq_mc/ASSUMPTIONS.md',
  config: { ...cfg, implRel, sigmaStop },
  headline: { H: head.model.H, D: head.model.D, Q: head.model.Q, W: head.model.W, t: head.model.shielding },
  quadratureBand: doseRelUncertainty(implRel),
  measured: { H: RAD_CRUISE.doseEquivalent_mSv_day, D: RAD_CRUISE.doseRate_mGy_day, Q: RAD_CRUISE.meanQ },
  scenarios: {} as any,
};

for (const mode of ['correlated', 'independent'] as const) {
  const j = joint[mode];
  const sH = summarize(j.H);
  const sD = summarize(j.D);
  const sQ = summarize(j.Q);
  const varOat: Record<string, number> = {};
  for (const k of inputs) varOat[k] = summarize(oat[k]![mode].H).sd ** 2;
  const sumOat = Object.values(varOat).reduce((a, b) => a + b, 0);
  const shares = Object.fromEntries(inputs.map((k) => [k, varOat[k]! / sumOat]));
  const pAbove = (xs: number[], x: number) => xs.filter((v) => v >= x).length / xs.length;
  result.scenarios[mode] = {
    H: sH,
    D: sD,
    Q: sQ,
    ratioH: summarize(j.H.map((h) => h / RAD_CRUISE.doseEquivalent_mSv_day)),
    ratioD: summarize(j.D.map((d) => d / RAD_CRUISE.doseRate_mGy_day)),
    fractionOfSamplesWithH_ge_measured: pAbove(j.H, RAD_CRUISE.doseEquivalent_mSv_day),
    fractionOfSamplesWithD_ge_measured: pAbove(j.D, RAD_CRUISE.doseRate_mGy_day),
    oneAtATime: Object.fromEntries(inputs.map((k) => [k, { relSdH: summarize(oat[k]![mode].H).relSd, relSdD: summarize(oat[k]![mode].D).relSd, varianceShareH: shares[k] }])),
    jointVarH_over_sumOfOneAtATime: sH.sd ** 2 / sumOat,
  };
  log(`\n=== scenario: GCR flux ${mode} across species ===`);
  log(`H mSv/d: median ${sH.median.toFixed(4)}  mean ${sH.mean.toFixed(4)}  68% [${sH.p16.toFixed(4)}, ${sH.p84.toFixed(4)}]  95% [${sH.p2_5.toFixed(4)}, ${sH.p97_5.toFixed(4)}]  half-width ${(100 * sH.relHalfWidth68).toFixed(1)}%  sd/mean ${(100 * sH.relSd).toFixed(1)}%`);
  log(`D mGy/d: median ${sD.median.toFixed(4)}  68% [${sD.p16.toFixed(4)}, ${sD.p84.toFixed(4)}]  95% [${sD.p2_5.toFixed(4)}, ${sD.p97_5.toFixed(4)}]  half-width ${(100 * sD.relHalfWidth68).toFixed(1)}%`);
  log(`<Q>:     median ${sQ.median.toFixed(3)}  68% [${sQ.p16.toFixed(3)}, ${sQ.p84.toFixed(3)}]`);
  log(`share of samples with H >= measured 1.75: ${(100 * result.scenarios[mode].fractionOfSamplesWithH_ge_measured).toFixed(2)}%;  D >= 0.458: ${(100 * result.scenarios[mode].fractionOfSamplesWithD_ge_measured).toFixed(2)}%`);
  log('variance share of H (one at a time):');
  for (const k of inputs) log(`   ${k.padEnd(7)} ${(100 * shares[k]!).toFixed(1)}%   (alone: sd/mean H ${(100 * summarize(oat[k]![mode].H).relSd).toFixed(2)}%, D ${(100 * summarize(oat[k]![mode].D).relSd).toFixed(2)}%)`);
  log(`joint variance / sum of one-at-a-time variances = ${result.scenarios[mode].jointVarH_over_sumOfOneAtATime.toFixed(3)}`);
}
log(`\nexisting quadrature band (uncertainty.ts): ±${(100 * result.quadratureBand).toFixed(1)}%`);
result.provenance = { script: 'scripts/uq_monte_carlo.ts', node: process.version, seconds: (Date.now() - t0) / 1000 };

const target = process.argv[2] ?? 'evidence/uq_mc/results.json';
writeFileSync(target, JSON.stringify(result, null, 1));
log(`written: ${target}`);

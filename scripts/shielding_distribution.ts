/**
 * Run the pre-registered solid-angle family (evidence/shell_distribution/ASSUMPTIONS.md) and write
 * evidence/shell_distribution/results.json plus a printed table.
 *   npx tsx scripts/shielding_distribution.ts [out.json]
 * Deterministic, about 10 s. Changes no reported number.
 */
import { writeFileSync } from 'node:fs';
import { tabulateShellDose, familyWeights, applyWeights, type Mode } from '../src/validation/shieldingDistribution.js';
import { computeShieldedDose } from '../src/dose/shieldedDose.js';
import { computeFragmentedDose } from '../src/dose/fragmentedDose.js';
import { W_CRUISE_2012 } from '../data/gcr/matthia2013.js';
import { RAD_CRUISE } from '../data/rad/zeitlin2013.js';

const W = W_CRUISE_2012;
const F = [0.5, 0.6, 0.7, 0.8, 0.9];
const TL = [1, 5];
const out: any = { assumptions: 'evidence/shell_distribution/ASSUMPTIONS.md', W, measured: { D: RAD_CRUISE.doseRate_mGy_day, H: RAD_CRUISE.doseEquivalent_mSv_day, Q: RAD_CRUISE.meanQ }, modes: {} };
const f3 = (x: number) => x.toFixed(3);

for (const mode of ['primaries', 'fragmentation'] as Mode[]) {
  const tab = tabulateShellDose(mode, W);
  const uni = mode === 'primaries' ? computeShieldedDose('aluminum', 16, W) : computeFragmentedDose('aluminum', 16, W);
  const members: any[] = [];
  console.log(`\n=== ${mode}, W = ${W.toFixed(2)} — uniform 16 g/cm2 shell: D ${f3(uni.absorbedDose_mGy_day)} (${f3(uni.absorbedDose_mGy_day / RAD_CRUISE.doseRate_mGy_day)}x)  H ${f3(uni.doseEquivalent_mSv_day)} (${f3(uni.doseEquivalent_mSv_day / RAD_CRUISE.doseEquivalent_mSv_day)}x)  <Q> ${f3(uni.meanQ)}`);
  console.log('   f    t_L  mean depth   D mGy/d  ratio D   H mSv/d  ratio H   <Q>    quadrature dH (Simpson vs trapezoid)');
  for (const tL of TL) for (const f of F) {
    const r = applyWeights(tab, familyWeights(tab, f, tL, 'simpson'));
    const rt = applyWeights(tab, familyWeights(tab, f, tL, 'trapezoid'));
    const m = { f, tL, meanDepth: r.meanDepth, D: r.D, H: r.H, Q: r.Q, ratioD: r.D / RAD_CRUISE.doseRate_mGy_day, ratioH: r.H / RAD_CRUISE.doseEquivalent_mSv_day, quadratureRelDiffH: rt.H / r.H - 1 };
    members.push(m);
    console.log(`  ${f.toFixed(1)}  ${String(tL).padStart(3)}   ${m.meanDepth.toFixed(2).padStart(6)}      ${r.D.toFixed(4)}   ${f3(m.ratioD)}     ${r.H.toFixed(4)}   ${f3(m.ratioH)}    ${f3(r.Q)}   ${(100 * m.quadratureRelDiffH).toExponential(1)}%`);
  }
  const rng = (k: string) => [Math.min(...members.map((x) => x[k])), Math.max(...members.map((x) => x[k]))];
  out.modes[mode] = { uniform16: { D: uni.absorbedDose_mGy_day, H: uni.doseEquivalent_mSv_day, Q: uni.meanQ }, members, range: { D: rng('D'), H: rng('H'), Q: rng('Q'), ratioD: rng('ratioD'), ratioH: rng('ratioH'), meanDepth: rng('meanDepth') } };
  const R = out.modes[mode].range;
  console.log(`  range over the family: ratio D ${f3(R.ratioD[0])}–${f3(R.ratioD[1])}, ratio H ${f3(R.ratioH[0])}–${f3(R.ratioH[1])}, <Q> ${f3(R.Q[0])}–${f3(R.Q[1])}, mean depth ${R.meanDepth[0].toFixed(1)}–${R.meanDepth[1].toFixed(1)} g/cm2`);
}
out.provenance = { script: 'scripts/shielding_distribution.ts', node: process.version };
const target = process.argv[2] ?? 'evidence/shell_distribution/results.json';
writeFileSync(target, JSON.stringify(out, null, 1));
console.log(`\nwritten: ${target}`);

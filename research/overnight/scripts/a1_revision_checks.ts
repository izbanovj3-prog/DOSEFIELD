/**
 * Numbers behind research/overnight/A1_REVISION_REPORT.md. POST-HOC: nothing here is pre-registered,
 * and nothing here changes a frozen number, a verdict or the model.
 *   npx tsx research/overnight/scripts/a1_revision_checks.ts   # about a minute; prints a1_revision_checks.out.txt
 * Every section first reproduces the published value and stops if it cannot.
 */
import { readFileSync } from 'node:fs';
import { computeShieldedDose } from '../../../src/dose/shieldedDose.js';
import { computeFragmentedDose } from '../../../src/dose/fragmentedDose.js';
import { chargeChangingCrossSection } from '../../../src/physics/fragmentation.js';
import { getRangeTable } from '../../../src/physics/ionRange.js';
import { ionMassStoppingPower } from '../../../src/physics/ionStopping.js';
import { electronicMassStoppingPower, kinematics } from '../../../src/physics/stoppingPower.js';
import { effectiveCharge } from '../../../src/physics/effectiveCharge.js';
import { MATERIALS, WATER } from '../../../src/physics/materials.js';
import { qualityFactorICRP60, letFromMassStopping } from '../../../src/physics/qualityFactor.js';
import { M_U_C2, MEV_PER_G_TO_GY, N_A, SECONDS_PER_DAY } from '../../../src/physics/constants.js';
import { drawRankingSamples, RANKING_PREREG } from '../../../src/validation/rankingRobustness.js';
import { mulberry32, standardNormal } from '../../../src/validation/monteCarlo.js';
import { SHIELD_RANK } from '../../../src/validation/validationSummary.js';
import { differentialFluxMatthia, GCR_SPECIES } from '../../../data/gcr/matthia2013.js';

const json = (p: string) => JSON.parse(readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8'));
const guard = (what: string, got: number, want: number, tol: number): void => {
  const ok = Math.abs(got - want) <= tol;
  console.log(`  guard: ${what} ${got.toFixed(4)} (published ${want}) ${ok ? 'ok' : 'FAIL'}`);
  if (!ok) throw new Error(`guard failed: ${what}`);
};
const pc = (x: number, d = 1): string => (100 * x).toFixed(d);

// ───────────────────────── A. deficit budget and the silicon → water factor ─────────────────────────
console.log('[A] deficit budget 06 against the silicon -> water factor f (RAD detector B: 332 uGy/day in silicon)');
const bud = json('evidence/daryn/06_deficit_budget/results.json').manifest.inputs.inputs;
const model = bud.modelD as number, neutrons = bud.neutronExtrapolated as number;
const inputs = bud.p95D_correlated - model, geometry = bud.familyMaxD_primaries - bud.uniform16D;
const explained = neutrons + inputs + geometry, gap0 = 0.458 - model, RAD_SI = 0.332;
guard('remainder share', (gap0 - explained) / gap0, 0.55, 0.0005);
console.log(`  terms, mGy/day: neutrons ${neutrons.toFixed(4)}, inputs ${inputs.toFixed(4)}, geometry ${geometry.toFixed(4)}, sum ${explained.toFixed(4)} (a plain sum: the order cannot matter)`);
const mult = 1 - (model * (1 + inputs / model) * (1 + geometry / model) + neutrons - model) / gap0;
console.log(`  inputs and geometry multiplied instead of added: remainder ${pc(mult)} %`);
console.log('  f      RAD in water  gap     remainder   % of the gap at this f   % of the published 0.194 gap');
for (const [f, src] of [[0.481 / RAD_SI, 'first RAD value 0.481 (quoted in Guo 2015, note 2) / 0.332; the factor itself is derived here'], [0.458 / RAD_SI, 'Guo 2015, section 2'], [1.33, 'CRaTER, Schwadron 2012, eq. B1'], [1.3, 'LND, Zhang 2020, Introduction'], [1.24, 'HERA on Artemis I, George 2024, Methods; +/- 5 %'], [1.22, 'stopping-power ratio of this model, no delta-ray escape'], [1.21, 'Geant4, 0.3 mm slabs, lunar surface, Matthia & Berger 2024, Table 3 note']] as [number, string][]) {
  const gap = RAD_SI * f - model, rest = gap - explained;
  console.log(`  ${f.toFixed(2)}   ${(RAD_SI * f).toFixed(3)}         ${gap.toFixed(3)}   ${rest.toFixed(3)}       ${pc(rest / gap)}                    ${pc(rest / gap0)}   ${src}`);
}
console.log(`  remainder is half of the gap at f = ${((model + 2 * explained) / RAD_SI).toFixed(2)}`);
console.log(`  neutrons left out (a silicon detector hardly sees them), f = 1.38: ${pc((gap0 - inputs - geometry) / gap0)} %`);
for (const s of [-1, 1]) console.log(`  f = 1.38, RAD ${s < 0 ? '-' : '+'} 0.032: remainder ${pc(1 - explained / (gap0 + s * 0.032))} % of that gap`);

// ───────────────────────── B. share of the secondaries scaled from Artemis I ─────────────────────────
console.log('\n[B] secondaries scaled from Artemis I (silicon, uGy/day): four choices, then the RAD error alone');
const txt = readFileSync(new URL('../../../evidence/free_space_check_2026-12/free_space_check.out.txt', import.meta.url), 'utf8');
const M_SI = 216.244; // model behind 16 g/cm2 Al in silicon; this and the estimates below are free_space_check.ts output at 3 decimals
const est = [['measured, median 9 g/cm2', 288.728], ['measured, mean 16 g/cm2', 296.365], ['HZETRN, median 9 g/cm2', 300.215], ['HZETRN, mean 16 g/cm2', 307.563]].map(([name, d]) => {
  const m = txt.match(new RegExp(`Artemis ${name}, .*?: (\\d+) uGy/day = (\\d+) %`));
  if (!m || Number(m[1]) !== Math.round(d as number)) throw new Error(`estimate not in the committed output: ${name}`);
  return { name: name as string, d: d as number, share: Number(m[2]) };
});
const sh = (d: number, rad: number): number => (d - M_SI) / (rad - M_SI);
for (const e of est) {
  guard(`share, ${e.name}`, 100 * sh(e.d, 332), e.share, 0.5);
  console.log(`    RAD 332 + 23: ${pc(sh(e.d, 355), 0)} %   RAD 332 - 23: ${pc(sh(e.d, 309), 0)} %`);
}

// ───────────────────────── C. polyethylene advantage in the fragmentation mode ─────────────────────────
console.log('\n[C] polyethylene advantage over aluminium, H, 20 g/cm2, W = 0');
type Sigma = (Ap: number, At: number) => number; // cm2
interface Opt { sigma: Sigma; depth: boolean; keepProtons: boolean; recollide?: boolean }
const bp = (r0: number, b: number): Sigma => (Ap, At) => Math.PI * r0 * r0 * (Math.cbrt(Ap) + Math.cbrt(At) - b) ** 2 * 1e-26;
// formula / measured on hydrogen: N, O (mean of three energies), Ne, Mg — arXiv:1102.2848 Table IV; Si — arXiv:0812.0236 Table 2
const MEAS: [string, number, number, number][] = [['N 375', 14, 236, 12], ['O 375', 16, 224, 17], ['O 578', 16, 264, 17], ['O 980', 16, 276, 16], ['Ne 375', 20.2, 311, 15], ['Ne 572', 20.2, 311, 14], ['Mg 358', 24.3, 328, 18], ['Si 1000', 28.1, 483, 76]];
const mb = (A: number, At: number): number => chargeChangingCrossSection(A, At) * 1e27;
console.log('  formula / measured on hydrogen: ' + MEAS.map(([n, A, m, e]) => `${n}: ${(mb(A, 1.008) / m).toFixed(2)} (${m} +/- ${e} mb)`).join(', '));
console.log('  iron on hydrogen, derived from CH2 data (arXiv:0812.0236 Table 1) with the formula for carbon:');
for (const [E, s, e] of [[1.0, 1105, 60], [0.41, 948, 54], [0.3, 949, 61]] as [number, number, number][]) {
  const h = (3 * s - mb(55.8, 12.011)) / 2, dh = 1.5 * e;
  console.log(`    ${E} GeV/n: ${h.toFixed(0)} +/- ${dh.toFixed(0)} mb, formula ${mb(55.8, 1.008).toFixed(0)}, ratio ${(mb(55.8, 1.008) / h).toFixed(2)} (${(mb(55.8, 1.008) / (h + dh)).toFixed(2)}-${(mb(55.8, 1.008) / (h - dh)).toFixed(2)})`);
}
const corrected = (fe: number): Sigma => (Ap, At) => {
  const s = chargeChangingCrossSection(Ap, At);
  if (At > 2 || Ap < 2) return s; // protons unchanged: no data used here
  const X = [14, 16, 20.2, 24.3, 28.1, 55.8].map(Math.cbrt), Y = [1.62, 1.63, 1.54, 1.64, 1.22, fe], x = Math.cbrt(Ap);
  if (x <= X[0]!) return s / Y[0]!;
  if (x >= X[5]!) return s / Y[5]!;
  const i = X.findIndex((v) => v > x) - 1;
  return s / (Y[i]! + ((Y[i + 1]! - Y[i]!) * (x - X[i]!)) / (X[i + 1]! - X[i]!));
};
const mfp = (A: number, key: string, s: Sigma): number => 1 / MATERIALS[key]!.composition.reduce((a, el) => a + ((el.massFraction * N_A) / el.A) * s(A, el.A), 0);
const GL = (() => { // 12-point Gauss-Legendre on (0, 1)
  const n = 12, x: number[] = [], w: number[] = [];
  for (let i = 1; i <= n; i++) {
    let z = Math.cos((Math.PI * (i - 0.25)) / (n + 0.5)), dp = 0;
    for (let k = 0; k < 50; k++) { let p0 = 1, p1 = z; for (let j = 2; j <= n; j++) [p0, p1] = [p1, ((2 * j - 1) * z * p1 - (j - 1) * p0) / j]; dp = (n * (z * p1 - p0)) / (z * z - 1); z -= p1 / dp; }
    x.push((z + 1) / 2); w.push(1 / ((1 - z * z) * dp * dp));
  }
  return { x, w };
})();
const KAPPA = MEV_PER_G_TO_GY * SECONDS_PER_DAY * 1000;
const unit = (E: number): { s: number; beta: number } => ({ s: electronicMassStoppingPower(E, WATER, 1, M_U_C2), beta: Math.sqrt(kinematics(E, M_U_C2).beta2) });
const hOf = (S: number): number => S * qualityFactorICRP60(letFromMassStopping(S, WATER.density));
/**
 * Fragments born at the exit face (as shipped) or along the depth. Integrated over the RESIDUAL energy of
 * whatever reaches the tissue, as the engine does. (Integrating over incident energy is noisy by about 2 points
 * of advantage at 200-300 nodes per decade, because particles that barely get out carry a LET spike.)
 */
function H(key: string, t: number, W: number, o: Opt, perDecade = 40): number {
  const n = 2 * Math.ceil((perDecade * 5) / 2), h = Math.log(1e5) / n, mat = MATERIALS[key]!;
  const Eo = Array.from({ length: n + 1 }, (_, i) => Math.exp(i * h)), wt = Eo.map((E, i) => ((i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * h * E) / 3), u = Eo.map(unit);
  const hz = Array.from({ length: 28 }, (_, z) => u.map((q) => hOf(effectiveCharge(z + 1, q.beta) ** 2 * q.s)));
  let tot = 0;
  for (const { Z, A } of GCR_SPECIES) {
    const table = getRangeTable(Z, A, mat), l = mfp(A, key, o.sigma), p = Z === 1 && o.keepProtons ? 1 : Math.exp(-t / l), m = 2 / (Z - 1);
    const flux = (Ei: number): number => (Ei < 10 || Ei > 1e5 ? 0 : 4 * Math.PI * differentialFluxMatthia(Z, Ei, W) * ionMassStoppingPower(Ei, Z, A, mat));
    for (let i = 0; i <= n; i++) {
      const E = Eo[i]!, f = (flux(table.energyAtRange(table.rangeAtEnergy(E) + t)) / ionMassStoppingPower(E, Z, A, mat)) * wt[i]!;
      tot += f * p * hOf(ionMassStoppingPower(E, Z, A, WATER));
      if (Z > 1 && !o.depth) for (let z = 1; z < Z; z++) tot += f * (1 - p) * m * hz[z - 1]![i]!;
    }
    if (Z > 1 && o.depth) for (let z = 1; z < Z; z++) {
      const Af = (A * z) / Z, a = z === 1 ? 1 : Af, k = Af / a, ft = getRangeTable(z, a, mat); // z = 1: proton range times A (R ~ A at equal velocity)
      const Rf = Eo.map((E) => k * ft.rangeAtEnergy(E)), Sf = Eo.map((E) => ionMassStoppingPower(E, z, a, mat));
      for (let g = 0; g < 12; g++) {
        const x = GL.x[g]! * t, pb = (Math.exp(-x / l) / l) * GL.w[g]! * t * m * (o.recollide ? Math.exp(-(t - x) / mfp(Af, key, o.sigma)) : 1);
        for (let i = 0; i <= n; i++) {
          const Ex = ft.energyAtRange((Rf[i]! + t - x) / k), f = flux(table.energyAtRange(table.rangeAtEnergy(Ex) + x)); // energy at birth, then at entry
          if (f > 0) tot += (((f / ionMassStoppingPower(Ex, Z, A, mat)) * ionMassStoppingPower(Ex, z, a, mat)) / Sf[i]!) * wt[i]! * pb * hz[z - 1]![i]!;
        }
      }
    }
  }
  return tot * KAPPA;
}
const ship: Opt = { sigma: chargeChangingCrossSection, depth: false, keepProtons: false };
const adv = (o: Opt, perDecade?: number): number => 1 - H('polyethylene', 20, 0, o, perDecade) / H('aluminum', 20, 0, o, perDecade);
const engine = 1 - computeFragmentedDose('polyethylene', 20, 0, 100).doseEquivalent_mSv_day / computeFragmentedDose('aluminum', 20, 0, 100).doseEquivalent_mSv_day;
const prim = 1 - computeShieldedDose('polyethylene', 20, 0, 100).doseEquivalent_mSv_day / computeShieldedDose('aluminum', 20, 0, 100).doseEquivalent_mSv_day;
guard('engine, primaries, %', 100 * prim, 11.6, 0.05);
guard('engine, fragmentation, %', 100 * engine, 33.3, 0.05);
guard('this quadrature, as shipped, %', 100 * adv(ship), 33.3, 0.05);
const fine = adv({ ...ship, depth: true }, 80), coarse = adv({ ...ship, depth: true });
console.log(`  grid check, fragments born along the depth: ${pc(coarse, 2)} % at 40 nodes per decade, ${pc(fine, 2)} % at 80`);
if (Math.abs(fine - coarse) > 5e-4) throw new Error('not converged');
const row = (name: string, o: Partial<Opt>): void => console.log(`  ${name.padEnd(74)} ${pc(adv({ ...ship, ...o }))} %`);
row('r0, b of arXiv:0812.0236 (1.31, 1.0)', { sigma: bp(1.31, 1.0) });
row('r0, b of arXiv:1102.2848 (1.375, 0.938)', { sigma: bp(1.375, 0.938) });
row('r0, b of arXiv:1401.4897 (1.39, 1.13)', { sigma: bp(1.39, 1.13) });
row('r0, b quoted there as earlier values (1.29, 0.86)', { sigma: bp(1.29, 0.86) });
row('protons not removed', { keepProtons: true });
row('hydrogen cross sections corrected to data (iron ratio 1.06)', { sigma: corrected(1.06) });
row('fragments born along the depth', { depth: true });
row('depth + hydrogen corrected (iron ratio 1.06)', { depth: true, sigma: corrected(1.06) });
row('depth + hydrogen corrected (iron ratio 1.46)', { depth: true, sigma: corrected(1.46) });
row('depth + hydrogen corrected (iron 1.06) + protons not removed', { depth: true, sigma: corrected(1.06), keepProtons: true });
row('depth + hydrogen corrected (iron 1.46) + protons not removed', { depth: true, sigma: corrected(1.46), keepProtons: true });
row('limiting case, unphysical: depth, fragments that collide again are lost', { depth: true, recollide: true });

// ───────────────────────── D. material order against the assumed stopping-power error ─────────────────────────
console.log('\n[D] share of draws that keep the full order H2 < CH4 < PE < water < Al, at 5/10/20/30/40 g/cm2');
const TS = RANKING_PREREG.thicknesses, Wg = Array.from({ length: 14 }, (_, i) => i * 10), nT = 25, t0 = Math.log(3.5), dT = (Math.log(56) - t0) / (nT - 1);
const tab = SHIELD_RANK.map((k) => Wg.map((W) => Array.from({ length: nT }, (_, i) => Math.log(computeShieldedDose(k, Math.exp(t0 + i * dT), W, 30).doseEquivalent_mSv_day))));
const lnH = (m: number, t: number, W: number): number => {
  const iw = Math.min(12, Math.floor(W / 10)), fw = W / 10 - iw, x = (Math.log(t) - t0) / dT, it = Math.max(0, Math.min(nT - 2, Math.floor(x))), f = x - it, q = tab[m]!;
  return (1 - fw) * ((1 - f) * q[iw]![it]! + f * q[iw]![it + 1]!) + fw * ((1 - f) * q[iw + 1]![it]! + f * q[iw + 1]![it + 1]!);
};
const keeps = (k: number[], t: number, W: number): boolean => { let last = -Infinity; for (let m = 0; m < 5; m++) { const v = lnH(m, t * k[m]!, W); if (v <= last) return false; last = v; } return true; };
const S0 = 0.0429;
const own = drawRankingSamples(RANKING_PREREG);
const kept = (sig: number): number[] => TS.map((t) => own.filter((s) => keeps(s.kShield.independent.map((k) => 1 + ((k - 1) * sig) / S0), t, s.W)).length / own.length);
[0.855, 0.845, 0.837, 0.833, 0.827].forEach((v, i) => guard(`preregistered draws, t = ${TS[i]}`, kept(S0)[i]!, v, 0.003));
for (const s of [S0, 0.03, 0.02, 0.0155]) console.log(`  same 1000 draws, error +/- ${pc(s, 2)} %: ${kept(s).map((x) => pc(x)).join(' / ')} %`);
const rng = mulberry32(20261223), N = 100000;
const draws = Array.from({ length: N }, () => ({ z: SHIELD_RANK.map(() => standardNormal(rng)), W: rng() * 130 }));
for (const s of [S0, 0.03, 0.02, 0.0155]) console.log(`  ${N} new draws,  error +/- ${pc(s, 2)} %: ${TS.map((t) => pc(draws.filter((d) => keeps(d.z.map((z) => 1 + s * z), t, d.W)).length / N)).join(' / ')} %`);
// Is "hydrogen-rich beats aluminium" safe from the same error? Count the draws where water or polyethylene is not below aluminium.
const rng2 = mulberry32(20261224), M2 = 2_000_000, AL = SHIELD_RANK.indexOf('aluminum');
for (const [name, m] of [['water', SHIELD_RANK.indexOf('water')], ['polyethylene', SHIELD_RANK.indexOf('polyethylene')]] as const) {
  let n = 0;
  for (let i = 0; i < M2; i++) {
    const t = TS[i % TS.length]!, W = rng2() * 130;
    if (lnH(m, t * (1 + S0 * standardNormal(rng2)), W) >= lnH(AL, t * (1 + S0 * standardNormal(rng2)), W)) n++;
  }
  console.log(`  ${name} not below aluminium, error +/- 4.29 %: ${n} of ${M2} draws`);
}

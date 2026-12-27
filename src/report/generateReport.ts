/**
 * DOSEFIELD auto-generated portfolio report — markdown + PNG plots.
 *
 * Produces report/DOSEFIELD_report.md and report/plots/*.png covering: the NIST PSTAR
 * stopping-power validation, the free-space GCR dose, the shielding-material curve, and the
 * MSL/RAD cruise-dose comparison with an honest error discussion + a Limitations section.
 *
 * Run: npm run report
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, type Canvas, type SKRSContext2D } from '@napi-rs/canvas';
import { MATERIALS } from '../physics/materials.js';
import { electronicMassStoppingPower } from '../physics/stoppingPower.js';
import { PSTAR_DATASETS } from '../../data/pstar/index.js';
import { computeFreeSpaceDose } from '../dose/doseModel.js';
import { computeShieldedDose } from '../dose/shieldedDose.js';
import { computeFragmentedDose } from '../dose/fragmentedDose.js';
import { interactionMFP } from '../physics/fragmentation.js';
import { computeValidationSummary } from '../validation/validationSummary.js';
import { doseRelUncertainty, GCR_FLUX_REL_UNC } from '../validation/uncertainty.js';
import type { RadComparison } from '../dose/radComparison.js';
import { RAD_CRUISE } from '../../data/rad/zeitlin2013.js';
import { W_SOLAR_MIN, W_CRUISE_2012 } from '../../data/gcr/matthia2013.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'report');
const PLOTS = join(OUT, 'plots');
mkdirSync(PLOTS, { recursive: true });

// ---- theme -----------------------------------------------------------------
const C = {
  bg: '#0a0f1a', panel: '#0e1626', grid: '#22324e', dim: '#7286a3', text: '#cdd9ea',
  al: '#ffb000', poly: '#46e06a', water: '#38bdf8', hydrogen: '#ff79c6', methane: '#a78bfa', accent: '#36f5b0', warn: '#ff6b6b', mark: '#e7f0ff',
};
const FONT = '13px sans-serif';
type Ctx = SKRSContext2D;

function frame(w: number, h: number, title: string): { canvas: Canvas; ctx: Ctx } {
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = C.accent;
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, 18, 26);
  return { canvas, ctx };
}
function save(canvas: Canvas, name: string): string {
  writeFileSync(join(PLOTS, name), canvas.toBuffer('image/png'));
  return `plots/${name}`;
}

// ============================ Plot 1: NIST PSTAR ============================
function plotNist(): string {
  const W = 900, H = 460;
  const { canvas, ctx } = frame(W, H, 'Stopping power: Bethe–Bloch model vs NIST PSTAR (protons)');
  const pad = { l: 64, r: 16, t: 44, b: 48 };
  const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
  const [ex0, ex1] = [0, 3]; // log10 energy 1..1000 MeV
  const [sy0, sy1] = [0, 2.6]; // log10 stopping 1..~400
  const xOf = (E: number) => pad.l + ((Math.log10(E) - ex0) / (ex1 - ex0)) * pw;
  const yOf = (S: number) => pad.t + ph - ((Math.log10(S) - sy0) / (sy1 - sy0)) * ph;

  ctx.strokeStyle = C.grid; ctx.fillStyle = C.dim; ctx.font = FONT; ctx.lineWidth = 1;
  for (let e = ex0; e <= ex1; e++) { const x = xOf(10 ** e); ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, pad.t + ph); ctx.stroke(); ctx.textAlign = 'center'; ctx.fillText(`${10 ** e} MeV`, x, H - pad.b + 18); }
  for (let s = sy0; s <= sy1; s += 1) { const y = yOf(10 ** s); ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + pw, y); ctx.stroke(); ctx.textAlign = 'right'; ctx.fillText(String(10 ** s), pad.l - 8, y + 4); }
  ctx.textAlign = 'center'; ctx.fillText('proton energy', pad.l + pw / 2, H - 10);
  ctx.save(); ctx.translate(16, pad.t + ph / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('mass stopping power (MeV·cm²/g)', 0, 0); ctx.restore();

  const colorOf: Record<string, string> = { aluminum: C.al, water: C.water, polyethylene: C.poly };
  for (const key of Object.keys(PSTAR_DATASETS) as (keyof typeof PSTAR_DATASETS)[]) {
    const mat = MATERIALS[key]!; const col = colorOf[key]!;
    ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i <= 120; i++) { const E = 10 ** (ex0 + (ex1 - ex0) * (i / 120)); const x = xOf(E); const y = yOf(electronicMassStoppingPower(E, mat)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
    ctx.fillStyle = col;
    for (const p of PSTAR_DATASETS[key].points) { ctx.beginPath(); ctx.arc(xOf(p.T_MeV), yOf(p.electronic), 3, 0, 7); ctx.fill(); }
  }
  ctx.textAlign = 'left'; ctx.font = FONT;
  const leg = [['Aluminium', C.al], ['Water', C.water], ['Polyethylene', C.poly]] as const;
  leg.forEach(([t, c], i) => { ctx.fillStyle = c; ctx.fillText('— ' + t + ' (line=model, dots=PSTAR)', pad.l + 8, pad.t + 16 + i * 17); });
  return save(canvas, 'nist_validation.png');
}

// ======================= Plot 2: shielding curve ==========================
function plotShielding(thick: number[], series: Record<string, number[]>): string {
  const W = 900, H = 440;
  const { canvas, ctx } = frame(W, H, 'Dose-equivalent vs shield areal density (solar minimum, primaries only)');
  const pad = { l: 60, r: 16, t: 44, b: 48 };
  const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
  const tMax = 40; let hMax = 0; for (const k of Object.keys(series)) for (const v of series[k]!) hMax = Math.max(hMax, v); hMax = Math.ceil(hMax * 2) / 2;
  const xOf = (t: number) => pad.l + (t / tMax) * pw;
  const yOf = (h: number) => pad.t + ph - (h / hMax) * ph;
  ctx.strokeStyle = C.grid; ctx.fillStyle = C.dim; ctx.font = FONT; ctx.lineWidth = 1;
  for (let h = 0; h <= hMax + 1e-9; h += 0.5) { const y = yOf(h); ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + pw, y); ctx.stroke(); ctx.textAlign = 'right'; ctx.fillText(h.toFixed(1), pad.l - 8, y + 4); }
  for (let t = 0; t <= tMax; t += 5) { const x = xOf(t); ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, pad.t + ph); ctx.stroke(); ctx.textAlign = 'center'; ctx.fillText(String(t), x, H - pad.b + 18); }
  ctx.textAlign = 'center'; ctx.fillText('shield areal density (g/cm²)', pad.l + pw / 2, H - 10);
  ctx.save(); ctx.translate(16, pad.t + ph / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('dose-equivalent (mSv/day)', 0, 0); ctx.restore();
  const cols: Record<string, string> = { aluminum: C.al, polyethylene: C.poly, water: C.water, hydrogen: C.hydrogen, methane: C.methane };
  for (const k of ['aluminum', 'water', 'polyethylene', 'methane', 'hydrogen']) { ctx.strokeStyle = cols[k]!; ctx.lineWidth = 2.4; ctx.beginPath(); series[k]!.forEach((h, i) => { const x = xOf(thick[i]!); const y = yOf(h); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); }
  ctx.textAlign = 'left';
  const leg = [['Hydrogen (best)', C.hydrogen], ['Methane', C.methane], ['Polyethylene (best solid)', C.poly], ['Water', C.water], ['Aluminium', C.al]] as const;
  leg.forEach(([t, c], i) => { ctx.fillStyle = c; ctx.fillText('— ' + t, pad.l + pw - 200, pad.t + 16 + i * 17); });
  return save(canvas, 'shielding_curve.png');
}

// ======================= Plot 3: RAD comparison ===========================
function plotRad(c: RadComparison): string {
  const W = 760, H = 440;
  const { canvas, ctx } = frame(W, H, 'Model vs measured MSL/RAD cruise dose-equivalent');
  const pad = { l: 64, r: 20, t: 50, b: 60 };
  const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
  const yMax = 2.4;
  const yOf = (v: number) => pad.t + ph - (v / yMax) * ph;
  ctx.strokeStyle = C.grid; ctx.fillStyle = C.dim; ctx.font = FONT; ctx.lineWidth = 1;
  for (let v = 0; v <= yMax + 1e-9; v += 0.4) { const y = yOf(v); ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + pw, y); ctx.stroke(); ctx.textAlign = 'right'; ctx.fillText(v.toFixed(1), pad.l - 8, y + 4); }
  ctx.save(); ctx.translate(16, pad.t + ph / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('dose-equivalent (mSv/day)', 0, 0); ctx.restore();
  const bars = [
    { label: 'MODEL (primary-only)', v: c.model.H, lo: c.H_lo, hi: c.H_hi, col: C.accent },
    { label: 'MEASURED (RAD)', v: c.measured.H, lo: c.measured.H - RAD_CRUISE.doseEquivalent_sigma, hi: c.measured.H + RAD_CRUISE.doseEquivalent_sigma, col: C.water },
  ];
  const bw = 120; const gap = (pw - bars.length * bw) / (bars.length + 1);
  bars.forEach((b, i) => {
    const x = pad.l + gap + i * (bw + gap);
    ctx.fillStyle = b.col; ctx.globalAlpha = 0.85; ctx.fillRect(x, yOf(b.v), bw, pad.t + ph - yOf(b.v)); ctx.globalAlpha = 1;
    // whisker
    const cx = x + bw / 2; ctx.strokeStyle = C.mark; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(cx, yOf(b.lo)); ctx.lineTo(cx, yOf(b.hi)); ctx.moveTo(cx - 7, yOf(b.hi)); ctx.lineTo(cx + 7, yOf(b.hi)); ctx.moveTo(cx - 7, yOf(b.lo)); ctx.lineTo(cx + 7, yOf(b.lo)); ctx.stroke();
    ctx.fillStyle = C.text; ctx.textAlign = 'center'; ctx.font = 'bold 16px sans-serif'; ctx.fillText(b.v.toFixed(2), cx, yOf(b.v) - 12);
    ctx.font = FONT; ctx.fillStyle = C.dim; ctx.fillText(b.label, cx, H - pad.b + 20);
  });
  ctx.fillStyle = C.dim; ctx.textAlign = 'center'; ctx.font = FONT;
  ctx.fillText(`ratio model/measured = ${c.ratioH.toFixed(2)}  ·  whiskers = model W/shield bracket & measurement ±σ`, pad.l + pw / 2, H - 14);
  return save(canvas, 'rad_comparison.png');
}

// ===================== Plot 4: Phase 5 ⟨Q⟩ movement =======================
function plotPhase5(primQ: number, fragQ: number, measQ: number): string {
  const W = 760, H = 440;
  const { canvas, ctx } = frame(W, H, 'Phase 5: fragmentation softens mean quality factor <Q> toward measured RAD');
  const pad = { l: 64, r: 20, t: 50, b: 60 };
  const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
  const yMax = 6;
  const yOf = (v: number) => pad.t + ph - (v / yMax) * ph;
  ctx.strokeStyle = C.grid; ctx.fillStyle = C.dim; ctx.font = FONT; ctx.lineWidth = 1;
  for (let v = 0; v <= yMax + 1e-9; v += 1) { const y = yOf(v); ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + pw, y); ctx.stroke(); ctx.textAlign = 'right'; ctx.fillText(v.toFixed(0), pad.l - 8, y + 4); }
  ctx.save(); ctx.translate(16, pad.t + ph / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('mean quality factor <Q>', 0, 0); ctx.restore();
  const bars = [
    { label: 'primary-only', v: primQ, col: C.al },
    { label: '+ fragmentation', v: fragQ, col: C.poly },
    { label: 'measured (RAD)', v: measQ, col: C.water },
  ];
  const bw = 110; const gap = (pw - bars.length * bw) / (bars.length + 1);
  bars.forEach((b, i) => {
    const x = pad.l + gap + i * (bw + gap);
    ctx.fillStyle = b.col; ctx.globalAlpha = 0.85; ctx.fillRect(x, yOf(b.v), bw, pad.t + ph - yOf(b.v)); ctx.globalAlpha = 1;
    ctx.fillStyle = C.text; ctx.textAlign = 'center'; ctx.font = 'bold 16px sans-serif'; ctx.fillText(b.v.toFixed(2), x + bw / 2, yOf(b.v) - 10);
    ctx.font = FONT; ctx.fillStyle = C.dim; ctx.fillText(b.label, x + bw / 2, H - pad.b + 20);
  });
  // arrow primary -> frag
  ctx.strokeStyle = C.accent; ctx.fillStyle = C.accent; ctx.textAlign = 'center'; ctx.font = FONT;
  ctx.fillText('softening →', pad.l + pw / 2, H - 14);
  return save(canvas, 'phase5_quality.png');
}

// ============================== compute ===================================
console.log('Computing report data…');

// Validation summary shared with the live UI worker. This keeps the report and the
// on-page validation strip on the same code path instead of duplicating literals or loops.
const validation = computeValidationSummary();
const nistMaxAll = validation.nist.maxAllPct;
const nistMaxSolid = validation.nist.maxSolidPct;
// Phase A: input-uncertainty band from THIS RUN's computed PSTAR deviation (see uncertainty.ts)
const bandRel = doseRelUncertainty(nistMaxSolid / 100);

const free = computeFreeSpaceDose(W_SOLAR_MIN);
const feFrac = (free.perSpecies.find((p) => p.Z === 26)?.doseEqFraction ?? 0) * 100;

const thick: number[] = []; for (let t = 0; t <= 40 + 1e-9; t += 2) thick.push(t);
const series: Record<string, number[]> = { aluminum: [], polyethylene: [], water: [], hydrogen: [], methane: [] };
for (const m of Object.keys(series)) for (const t of thick) series[m]!.push(computeShieldedDose(m, t, W_SOLAR_MIN).doseEquivalent_mSv_day);
const i20 = thick.indexOf(20);
const polyBenefit20 = (1 - series.polyethylene![i20]! / series.aluminum![i20]!) * 100;

const rad = validation.rad;

// Phase 5 — fragmentation
const feMfp = {
  aluminum: interactionMFP(55.8, MATERIALS.aluminum!),
  water: interactionMFP(55.8, MATERIALS.water!),
  polyethylene: interactionMFP(55.8, MATERIALS.polyethylene!),
};
const p5prim = computeShieldedDose('aluminum', RAD_CRUISE.shielding_gcm2, W_CRUISE_2012);
const p5frag = computeFragmentedDose('aluminum', RAD_CRUISE.shielding_gcm2, W_CRUISE_2012);
const benefitPrim20 = (1 - computeShieldedDose('polyethylene', 20, W_SOLAR_MIN).doseEquivalent_mSv_day / computeShieldedDose('aluminum', 20, W_SOLAR_MIN).doseEquivalent_mSv_day) * 100;
const benefitFrag20 = (1 - computeFragmentedDose('polyethylene', 20, W_SOLAR_MIN).doseEquivalent_mSv_day / computeFragmentedDose('aluminum', 20, W_SOLAR_MIN).doseEquivalent_mSv_day) * 100;

console.log('Rendering plots…');
const nistPng = plotNist();
const shieldPng = plotShielding(thick, series);
const radPng = plotRad(rad);
const phase5Png = plotPhase5(p5prim.meanQ, p5frag.meanQ, RAD_CRUISE.meanQ);

// ============================== markdown ==================================
const fx = (n: number, d = 2) => n.toFixed(d);
const md = `# DOSEFIELD — Checks & Results Report

*A scientifically-honest 1D deep-space radiation dose & shielding model.*
**Stopping power is benchmarked against the NIST PSTAR tables (within ${fx(nistMaxSolid)}% at ≥10 MeV). The dose is only compared
with NASA MSL/RAD, and the comparison is not an independent validation.**

PSTAR is itself a calculated reference that uses the same mean excitation energies, so agreement with it checks the
implementation and the omitted corrections; it is not a new experiment. MSL/RAD is one measurement from one cruise,
already published when the model was built. The model gives **${fx(rad.ratioD)}×** the measured absorbed dose and **${fx(rad.ratioH)}×** the
measured dose-equivalent; the second ratio is closer to 1 partly because two errors cancel (§4).

This report is auto-generated (\`npm run report\`). Every number below comes from the
deterministic physics core; reference values are pulled from cited sources, with no fudge
factors applied to force agreement.

---

## 1. Stopping power vs the NIST PSTAR reference tables

The Bethe–Bloch engine (with Sternheimer density-effect; shell/Barkas/Bloch corrections
omitted and labeled) reproduces NIST PSTAR proton stopping power for all five shipped materials
(aluminium, water, polyethylene, liquid hydrogen, methane; the plot below shows the first three).

| metric | value |
|---|---|
| max error at 10 selected energies, 1–1000 MeV | **${fx(nistMaxAll)}%** |
| max error at the same energies, 10–1000 MeV (Bethe valid region) | **${fx(nistMaxSolid)}%** |

Over all 66 energies that PSTAR lists from 1 to 1000 MeV the maximum is 4.09%, for aluminium at 1.25 MeV; from 10 to
1000 MeV it stays 1.55% (METHODS §11.1). The few-% residual near 1 MeV is the expected low-energy limit of Bethe without shell
corrections — reported, not tuned away.

![NIST validation](${nistPng})

---

## 2. Free-space GCR dose (solar minimum, primaries only)

GCR spectrum: Matthiä et al. (2013), DLR modification of the ISO 15390 model, solar minimum (W=0).

| quantity | model |
|---|---|
| absorbed dose | **${fx(free.absorbedDose_mGy_day, 3)} mGy/day** |
| dose-equivalent (ICRP-60) | **${fx(free.doseEquivalent_mSv_day)} mSv/day** (${fx((free.doseEquivalent_mSv_day * 365) / 1000)} Sv/yr) |
| mean quality factor ⟨Q⟩ | **${fx(free.meanQ)}** |
| iron (Fe) share of dose-equivalent | **${fx(feFrac, 0)}%** |

Absorbed dose and integral flux are of the expected order (coarse sanity ranges only, no literature benchmark); H and ⟨Q⟩ are
upper bounds (free space, primaries only) that exceed shielded measurements — see §4.

---

## 3. Shielding: dose-equivalent vs material

In the model, at equal areal density the five shields rank **in order of hydrogen content** (⟨Z/A⟩) —
more electrons per gram stop more per g/cm². Dose-equivalent increases strictly along
**hydrogen < methane < polyethylene < water < aluminium** at every thickness from 5 to 40 g/cm²
(tested model property, not a measurement; polyethylene vs water does not survive the assumed ±4.3% stopping-power
uncertainty — П1, \`evidence/daryn/02_ranking_robustness\`). Hydrogen, the per-mass optimum, cuts dose-equivalent up to **${fx(validation.trend.maxBestBenefitPct, 1)}%**
below aluminium (at 40 g/cm², primaries only); polyethylene — the best *solid* — beats aluminium by **${fx(polyBenefit20, 1)}%** at 20 g/cm² in this primary-only model.

> Honest caveat: this mode has no nuclear collisions. Per g/cm², heavy ions interact sooner in hydrogen-rich shields than
> in aluminium (§5). That is an interaction probability, not a dose: the fragments are an assumption of Phase 5, and
> secondaries made in the shield are not transported in any mode.

![Shielding curve](${shieldPng})

---

## 4. MSL/RAD cruise-dose comparison (the headline number)

Model run at the cruise solar modulation W = ${fx(W_CRUISE_2012, 2)}, derived from the OULU neutron-monitor mean over the Zeitlin et al. (2013) averaging window, excluding the days of the five SEP events listed by Guo et al. (2015), via the Matthiä relation (cruise φ≈${RAD_CRUISE.phi_MV_low}–${RAD_CRUISE.phi_MV_high} MV, Guo et al. 2015),
behind ≈${RAD_CRUISE.shielding_gcm2} g/cm² of aluminium (Guo 2015 average depth; mixed materials represented as Al) — no constant fitted to the comparison data.

| quantity | model | measured (RAD) | ratio |
|---|---|---|---|
| absorbed dose [mGy/day] | ${fx(rad.model.D, 3)} | ${fx(rad.measured.D, 3)} ± ${RAD_CRUISE.doseRate_sigma} | **${fx(rad.ratioD)}** |
| dose-equivalent [mSv/day] | ${fx(rad.model.H)} | ${fx(rad.measured.H)} ± ${RAD_CRUISE.doseEquivalent_sigma} | **${fx(rad.ratioH)}** |
| mean quality ⟨Q⟩ | ${fx(rad.model.Q)} | ${fx(rad.measured.Q)} ± ${RAD_CRUISE.meanQ_sigma} | **${fx(rad.ratioQ)}** |

Model dose-equivalent over the W/shielding brackets: **${fx(rad.H_lo)}–${fx(rad.H_hi)} mSv/day** — the
measured **${fx(rad.measured.H)} mSv/day** lies ${rad.measured.H >= rad.H_lo && rad.measured.H <= rad.H_hi ? 'inside' : 'OUTSIDE'} this range.

With propagated input uncertainty the model value reads **H = ${fx(rad.model.H)} ±
${fx(rad.model.H * bandRel)} mSv/day** (±${fx(bandRel * 100, 1)}%, 1σ-style; quadrature of GCR-flux
±${fx(GCR_FLUX_REL_UNC * 100, 0)}% — DLR-model full-spectrum |Rd| vs AMS-02 hydrogen, Norbury et al. 2018,
*Life Sci. Space Res.* 18, 64, Table 1 — and stopping-power ±4% — ICRU-49 compound bound — plus
this run's computed ${fx(nistMaxSolid)}% PSTAR deviation). The band is **input uncertainty only**:
it deliberately excludes the un-modeled secondary production discussed below, which is a scope
limit, not an input error.

![RAD comparison](${radPng})

**Honest error discussion.** This is one benchmark comparison: absorbed dose ${fx(rad.ratioD)}×, dose equivalent ${fx(rad.ratioH)}×. Experimental
validation of the dose is not established. The structure of the disagreement is physically meaningful:

- **Absorbed dose is under-predicted** (ratio ${fx(rad.ratioD)}): RAD also records secondary particles
  (charged particles, target fragments and, as a minor part, neutrons) produced in the spacecraft,
  which the primary-only model omits. Secondary charged particles may contribute substantially; their
  share is not established.
- **⟨Q⟩ is over-predicted** (ratio ${fx(rad.ratioQ)}), in part because without nuclear fragmentation the HZE ions are not
  broken into lower-LET fragments, and no low-Q secondaries dilute the field — both of which
  lower the *real* ⟨Q⟩.
- These partially **cancel** in the dose-equivalent (H = D·⟨Q⟩), giving a closer ratio (${fx(rad.ratioH)}).

Measured values: ${RAD_CRUISE.source}.

---

## 5. Phase 5 — simplified nuclear fragmentation (optional, post-MVP)

A simplified projectile-fragmentation model (Bradt–Peters charge-changing cross-sections,
single-collision fragment buildup) shows how fragmentation moves the model's ⟨Q⟩
toward RAD — **without** claiming HZETRN-level accuracy.

Iron charge-changing mean free path (calculated; the interaction probability, not the fragments produced):

| shield | Fe λ (g/cm²) | Fe not yet interacted after 16 g/cm² |
|---|---|---|
| Aluminium | ${fx(feMfp.aluminum, 1)} | ${fx(Math.exp(-16 / feMfp.aluminum) * 100, 0)}% |
| Water | ${fx(feMfp.water, 1)} | ${fx(Math.exp(-16 / feMfp.water) * 100, 0)}% |
| Polyethylene | ${fx(feMfp.polyethylene, 1)} | ${fx(Math.exp(-16 / feMfp.polyethylene) * 100, 0)}% |

At the RAD point (16 g/cm² Al, cruise W), fragmentation **softens ⟨Q⟩ toward the measured 3.82**
(${fx(p5prim.meanQ)} → ${fx(p5frag.meanQ)}), and the **polyethylene advantage at 20 g/cm² grows from
${fx(benefitPrim20, 1)}% to ${fx(benefitFrag20, 1)}%**. This is the central output of this mode, not a validated estimate. The cross-section
formula is 1.2–1.85 times too large for hydrogen targets (arXiv:1102.2848, arXiv:0812.0236); correcting that, letting
fragments start where the parent broke up, and keeping the protons, one at a time or together, gives 26–33%
(\`research/overnight/scripts/a1_revision_checks.ts\`), a sensitivity range and not a bound. Within this model fragmentation widens an advantage that
polyethylene already has; it is not shown to be the main reason in reality.

![Phase 5 quality factor](${phase5Png})

> **Honest limitation:** the absorbed dose does *not* rise toward the measured 0.46 mGy/day here.
> This mode still omits the secondary **charged particles** and target fragments made in the shield (neutrons are
> a minor part, Köhler et al. 2015). Producing those is exactly what a full transport code (HZETRN) does — and
> is deliberately out of scope. Secondary charged particles may contribute substantially; their share is
> not established. Phase 5 isolates the ⟨Q⟩-softening and material-ordering physics.

---

## 6. Limitations

- **1-D, deterministic**: straight-ahead continuous-slowing-down (CSDA) transport through a uniform
  spherical shell (the same areal density along every ray) — no 3-D geometry, no
  range straggling, no lateral scatter.
- **Primaries only.** Nuclear **fragmentation and secondary production are not modeled** (a
  simplified version is the optional Phase 5). Secondary charged particles may contribute
  substantially; their share is not established (§4).
- Heavy-ion stopping uses **z_eff² effective-charge scaling** (omits Barkas z³ / Bloch z⁴).
- Bethe stopping power degrades below ~1 MeV (shell corrections omitted).
- Thin tissue target (no self-shielding); ICRP-60 quality factor on unrestricted LET in water.
- **This is not a substitute for HZETRN / OLTARIS.** It is a tractable, transparent,
  first-principles estimate whose every approximation is labeled.

---

## Data sources & citations

- **NIST PSTAR** — proton stopping power & range, physics.nist.gov/PhysRefData/Star (accessed 2026-06-16).
- **Sternheimer density-effect** — PDG (2023); Sternheimer, Berger, Seltzer, *At. Data Nucl. Data Tables* 30, 261 (1984).
- **GCR spectrum** — Matthiä et al., *Adv. Space Res.* 51 (2013) 329 (DLR modification of ISO 15390).
- **Quality factor** — ICRP Publication 60 (1991).
- **Effective charge** — Barkas, *Nuclear Research Emulsions* (1963).
- **MSL/RAD** — Zeitlin et al., *Science* 340 (2013) 1080; Guo et al., *A&A* 577 (2015) A58.
- **Constants** — CODATA 2018.

*Generated by DOSEFIELD \`npm run report\`.*
`;

writeFileSync(join(OUT, 'DOSEFIELD_report.md'), md);
console.log(`Report written: ${join(OUT, 'DOSEFIELD_report.md')}`);
console.log(`Plots: ${nistPng}, ${shieldPng}, ${radPng}, ${phase5Png}`);

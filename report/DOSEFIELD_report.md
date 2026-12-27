# DOSEFIELD — Checks & Results Report

*A scientifically-honest 1D deep-space radiation dose & shielding model.*
**Stopping power is benchmarked against the NIST PSTAR tables (within 1.55% at ≥10 MeV). The dose is only compared
with NASA MSL/RAD, and the comparison is not an independent validation.**

PSTAR is itself a calculated reference that uses the same mean excitation energies, so agreement with it checks the
implementation and the omitted corrections; it is not a new experiment. MSL/RAD is one measurement from one cruise,
already published when the model was built. The model gives **0.58×** the measured absorbed dose and **0.75×** the
measured dose-equivalent; the second ratio is closer to 1 partly because two errors cancel (§4).

This report is auto-generated (`npm run report`). Every number below comes from the
deterministic physics core; reference values are pulled from cited sources, with no fudge
factors applied to force agreement.

---

## 1. Stopping power vs the NIST PSTAR reference tables

The Bethe–Bloch engine (with Sternheimer density-effect; shell/Barkas/Bloch corrections
omitted and labeled) reproduces NIST PSTAR proton stopping power for all five shipped materials
(aluminium, water, polyethylene, liquid hydrogen, methane; the plot below shows the first three).

| metric | value |
|---|---|
| max error at 10 selected energies, 1–1000 MeV | **4.03%** |
| max error at the same energies, 10–1000 MeV (Bethe valid region) | **1.55%** |

Over all 66 energies that PSTAR lists from 1 to 1000 MeV the maximum is 4.09%, for aluminium at 1.25 MeV; from 10 to
1000 MeV it stays 1.55% (METHODS §11.1). The few-% residual near 1 MeV is the expected low-energy limit of Bethe without shell
corrections — reported, not tuned away.

![NIST validation](plots/nist_validation.png)

---

## 2. Free-space GCR dose (solar minimum, primaries only)

GCR spectrum: Matthiä et al. (2013), DLR modification of the ISO 15390 model, solar minimum (W=0).

| quantity | model |
|---|---|
| absorbed dose | **0.482 mGy/day** |
| dose-equivalent (ICRP-60) | **2.94 mSv/day** (1.07 Sv/yr) |
| mean quality factor ⟨Q⟩ | **6.09** |
| iron (Fe) share of dose-equivalent | **27%** |

Absorbed dose and integral flux are of the expected order (coarse sanity ranges only, no literature benchmark); H and ⟨Q⟩ are
upper bounds (free space, primaries only) that exceed shielded measurements — see §4.

---

## 3. Shielding: dose-equivalent vs material

In the model, at equal areal density the five shields rank **in order of hydrogen content** (⟨Z/A⟩) —
more electrons per gram stop more per g/cm². Dose-equivalent increases strictly along
**hydrogen < methane < polyethylene < water < aluminium** at every thickness from 5 to 40 g/cm²
(tested model property, not a measurement; polyethylene vs water does not survive the assumed ±4.3% stopping-power
uncertainty — П1, `evidence/daryn/02_ranking_robustness`). Hydrogen, the per-mass optimum, cuts dose-equivalent up to **44.2%**
below aluminium (at 40 g/cm², primaries only); polyethylene — the best *solid* — beats aluminium by **11.6%** at 20 g/cm² in this primary-only model.

> Honest caveat: this mode has no nuclear collisions. Per g/cm², heavy ions interact sooner in hydrogen-rich shields than
> in aluminium (§5). That is an interaction probability, not a dose: the fragments are an assumption of Phase 5, and
> secondaries made in the shield are not transported in any mode.

![Shielding curve](plots/shielding_curve.png)

---

## 4. MSL/RAD cruise-dose comparison (the headline number)

Model run at the cruise solar modulation W = 47.50, derived from the OULU neutron-monitor mean over the Zeitlin et al. (2013) averaging window, excluding the days of the five SEP events listed by Guo et al. (2015), via the Matthiä relation (cruise φ≈550–800 MV, Guo et al. 2015),
behind ≈16 g/cm² of aluminium (Guo 2015 average depth; mixed materials represented as Al) — no constant fitted to the comparison data.

| quantity | model | measured (RAD) | ratio |
|---|---|---|---|
| absorbed dose [mGy/day] | 0.264 | 0.458 ± 0.032 | **0.58** |
| dose-equivalent [mSv/day] | 1.32 | 1.75 ± 0.3 | **0.75** |
| mean quality ⟨Q⟩ | 5.00 | 3.82 ± 0.25 | **1.31** |

Model dose-equivalent over the W/shielding brackets: **1.21–1.48 mSv/day** — the
measured **1.75 mSv/day** lies OUTSIDE this range.

With propagated input uncertainty the model value reads **H = 1.32 ±
0.27 mSv/day** (±20.5%, 1σ-style; quadrature of GCR-flux
±20% — DLR-model full-spectrum |Rd| vs AMS-02 hydrogen, Norbury et al. 2018,
*Life Sci. Space Res.* 18, 64, Table 1 — and stopping-power ±4% — ICRU-49 compound bound — plus
this run's computed 1.55% PSTAR deviation). The band is **input uncertainty only**:
it deliberately excludes the un-modeled secondary production discussed below, which is a scope
limit, not an input error.

![RAD comparison](plots/rad_comparison.png)

**Honest error discussion.** This is one benchmark comparison: absorbed dose 0.58×, dose equivalent 0.75×. Experimental
validation of the dose is not established. The structure of the disagreement is physically meaningful:

- **Absorbed dose is under-predicted** (ratio 0.58): RAD also records secondary particles
  (charged particles, target fragments and, as a minor part, neutrons) produced in the spacecraft,
  which the primary-only model omits. Secondary charged particles may contribute substantially; their
  share is not established.
- **⟨Q⟩ is over-predicted** (ratio 1.31), in part because without nuclear fragmentation the HZE ions are not
  broken into lower-LET fragments, and no low-Q secondaries dilute the field — both of which
  lower the *real* ⟨Q⟩.
- These partially **cancel** in the dose-equivalent (H = D·⟨Q⟩), giving a closer ratio (0.75).

Measured values: Zeitlin et al., Science 340, 1080 (2013); Guo et al., A&A 577, A58 (2015).

---

## 5. Phase 5 — simplified nuclear fragmentation (optional, post-MVP)

A simplified projectile-fragmentation model (Bradt–Peters charge-changing cross-sections,
single-collision fragment buildup) shows how fragmentation moves the model's ⟨Q⟩
toward RAD — **without** claiming HZETRN-level accuracy.

Iron charge-changing mean free path (calculated; the interaction probability, not the fragments produced):

| shield | Fe λ (g/cm²) | Fe not yet interacted after 16 g/cm² |
|---|---|---|
| Aluminium | 21.8 | 48% |
| Water | 8.4 | 15% |
| Polyethylene | 6.8 | 10% |

At the RAD point (16 g/cm² Al, cruise W), fragmentation **softens ⟨Q⟩ toward the measured 3.82**
(5.00 → 4.60), and the **polyethylene advantage at 20 g/cm² grows from
11.6% to 33.3%**. This is the central output of this mode, not a validated estimate. The cross-section
formula is 1.2–1.85 times too large for hydrogen targets (arXiv:1102.2848, arXiv:0812.0236); correcting that, letting
fragments start where the parent broke up, and keeping the protons, one at a time or together, gives 26–33%
(`research/overnight/scripts/a1_revision_checks.ts`), a sensitivity range and not a bound. Within this model fragmentation widens an advantage that
polyethylene already has; it is not shown to be the main reason in reality.

![Phase 5 quality factor](plots/phase5_quality.png)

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

*Generated by DOSEFIELD `npm run report`.*

# DOSEFIELD — Methods

Everything the model does, where each piece came from, how it compares with the NIST tables and with
one measurement (NASA MSL/RAD), and where it stops. Written to be read by a physicist with the repository open.

Two registers, one document. Sections 1–9 are the **method**: every equation and constant, with
one fully worked numerical example so any single number can be checked by hand, without running
the code. Sections 10–14 are the **ledger**: what is cited versus what is implemented here, the
validation results, the honest comparison with published work, and the limitations. The equations
are transcribed from the implementation files named in each section — if this document and the
code ever disagree, the code and its tests take precedence.

**Every number below is produced by the code at the numeric freeze `0130722` (2026-10-09; the
reproduction is unchanged at tag `paper1-v1.0.1` and was re-checked in the 2026-11 audit)** — `npm run validate:phase1..5`,
`npm run report`, `npm run verify:deployed`, and a per-material recomputation against the NIST PSTAR
tables in `data/pstar/`. Nothing is transcribed from an older report. If a figure here ever
disagrees with what the code prints, rerun and fix the file.

---

## 1. What the model is, and what it is not

A deterministic, one-dimensional model. Galactic-cosmic-ray ions are transported straight-ahead along
each ray through a shield of stated areal density; the dose point sees the same areal density in every
direction (a uniform spherical shell); each ion is slowed continuously; what emerges deposits energy in
a thin water target.

### 1.1 What is modelled

| Effect | Implementation | Module |
|---|---|---|
| Electronic stopping power | Bethe formula with the Sternheimer density-effect correction δ(βγ) | `src/physics/stoppingPower.ts` |
| CSDA range | numerical ∫dE/S(E) in areal density (g/cm²) | `src/physics/range.ts`, `src/physics/ionRange.ts` |
| Heavy ions (Z = 1…28) | effective-charge z_eff²(β) scaling of the proton engine | `src/physics/effectiveCharge.ts`, `src/physics/ionStopping.ts` |
| Radiation quality | ICRP-60 Q(L), three-branch, on LET in water | `src/physics/qualityFactor.ts` |
| GCR spectrum | Matthiä et al. 2013 parametric fit, solar modulation via W ∈ [0, 130] | `data/gcr/matthia2013.ts` |
| Shield transport (uniform spherical shell, along each ray) | CSDA slowing-down, integrated in **residual** energy so the exit-LET spike cancels | `src/dose/shieldedDose.ts` |
| Layered shields | sequential application of the same engine | `src/dose/multiLayerDose.ts` |
| Projectile fragmentation (optional mode) | Bradt–Peters charge-changing cross-section → interaction mean free path → single-collision fragment yield, charge- and mass-conserving for Z ≥ 2; protons removed by nuclear interactions are counted as lost (§7) | `src/physics/fragmentation.ts`, `src/dose/fragmentedDose.ts` |

**The reported quantity is dose equivalent H**, not effective dose E: H = ∫ Φ(E)·S_water(E)·Q(L) dE
with ICRP-60 Q(L) on unrestricted LET in water, scored in a thin water target with no
self-shielding. No tissue weighting factors appear anywhere in this model, so nothing here may be
called "effective".

**H cannot be tested against NASA's 600 mSv career limit.** NASA-STD-3001 sets that limit in effective
dose (Volume 1, Rev. C, 2023, §4.8.2, requirement V1 4030). Three things differ, and the model computes none of them:

| | NASA effective dose | H in this project |
|---|---|---|
| where the dose is taken | in organs, behind the body's own tissue | at a point in water, no body |
| weighting between organs | tissue weighting factors, summed | none |
| quality factor | NASA's own, depends on charge and speed as well as LET; separate for solid cancer and leukaemia | ICRP-60 Q(L), depends on LET only |

RAD's 0.66 ± 0.12 Sv is also a dose equivalent, so the same holds for it. No effective dose is estimated
here: that needs a body phantom, organ doses and the secondary particles that this model leaves out. The
app draws a 600 mSv mark for scale and says next to it that it is not a test of the limit.

### 1.2 What is deliberately not modelled, and why

These are scope decisions, not oversights. Each is stated in the UI at the point of use, in the
generated report, and in §13 below.

| Omitted | Why it is omitted | What it costs (measured, §11.3) |
|---|---|---|
| Secondary **neutrons** | Neutron production and transport require a nuclear-reaction network and a 3-D geometry. That is what HZETRN and OLTARIS exist to do. | Small: 3.8 ± 1.2 µGy/day measured (12–436 MeV); 6 ± 2 µGy/day and 30 ± 10 µSv/day extrapolated to 0.1–1000 MeV — ~1–2% of the total (Köhler et al. 2015). |
| Secondary charged particles and **target fragments** produced in the shield | Same reason: it is the other half of a full nuclear transport code. | Not calculated in this model. It may contribute substantially to the absorbed-dose gap; its share is not quantitatively established — see §11.3. |
| Multi-generation fragmentation cascades | The fragmentation mode is deliberately single-collision, so it has no fitted parameters and stays inspectable. r0 and b are fixed values; their original source could not be traced. | Not separately quantified in this work. |
| Three-dimensional geometry / angular distribution | The model is 1-D by design: straight-ahead transport through one uniform areal density in every direction (a spherical shell). **No result here should be read as a 3-D field calculation.** | RAD sat behind an anisotropic shielding distribution; the 10–20 g/cm² bracket in §11.3 is how that uncertainty is carried. |
| Shell, Barkas (z³) and Bloch (z⁴) corrections to Bethe | Omitting them keeps the stopping-power core small enough to verify by hand — and the cost is measured rather than assumed. | ≤1.55% at 10–1000 MeV, ≤4.09% at 1–1000 MeV (all PSTAR energies, §11.1). It is also why only low-Z shields are offered. |
| Solar particle events (SPE) | A different source with different statistics; mixing it into a GCR result compared with RAD's quiet-time average would spoil the only comparison with a measurement. | Mission totals are snapshots at fixed W. |
| Energy-dependent nuclear cross-sections | Bradt–Peters is geometric and energy-independent. | Not separately quantified in this work. |

---

## 2. Physical constants (`src/physics/constants.ts` — CODATA 2018 / PDG)

| symbol | value | meaning |
|---|---|---|
| K | 0.307075 MeV·mol⁻¹·cm² | Bethe coefficient 4π·N_A·r_e²·m_e·c² |
| m_e·c² | 0.51099895 MeV | electron rest energy |
| m_p·c² | 938.27208816 MeV | proton rest energy |
| u·c² | 931.49410242 MeV | atomic mass unit (per-nucleon kinematics) |
| N_A | 6.02214076 × 10²³ mol⁻¹ | Avogadro constant (exact) |
| c_D | 1.602176634 × 10⁻¹⁰ Gy per MeV/g | dose unit conversion |

Material data (`src/physics/materials.ts`): ⟨Z/A⟩, density, mean excitation energy I, and
Sternheimer density-effect parameters (a, m, x₀, x₁, C̄, δ₀) per material; the source of each
is listed in §10.1; water uses I = 75 eV (the PSTAR/ICRU-49 value). Liquid hydrogen is modeled with δ ≡ 0
and the gas-phase I = 19.2 eV (labeled approximation: with the gas-phase plasma energy the onset is
βγ ≳ 80, inside the top of the integration range, βγ ≲ 108 at 100 GeV/n; using the PDG
liquid-H₂ constants instead changes H₂ dose-equivalent by +0.4% to +0.9%,
`evidence/liquid_constants_sensitivity.md`). ⟨Z/A⟩ agrees with the elemental composition to
≤ 0.006% (`test/materials.test.ts`); this is a real cross-check only for water and polyethylene,
because for aluminium, hydrogen and methane ⟨Z/A⟩ is itself calculated from atomic masses.

## 3. Stopping power (`src/physics/stoppingPower.ts` — Phase 1)

Electronic mass stopping power (PDG Eq. 34.5), in MeV·cm²/g:

    −(1/ρ)dE/dx = K·z²·(Z/A)·(1/β²)·[ ½·ln( 2·m_e c²·β²γ²·T_max / I² ) − β² − δ(βγ)/2 ]

with the full maximum energy transfer

    T_max = 2·m_e c²·β²γ² / (1 + 2γ·(m_e/M) + (m_e/M)²)

and the Sternheimer density effect δ(βγ) in its four-branch form (PDG Eq. 34.7, x = log₁₀ βγ):

    x ≥ x₁              δ = 2·ln10·x − C̄
    x₀ ≤ x < x₁         δ = 2·ln10·x − C̄ + a·(x₁ − x)^m
    x < x₀, conductor   δ = δ₀·10^(2(x − x₀))
    x < x₀, insulator   δ = 0

Of the five shield materials only **aluminium** is a conductor (δ₀ = 0.12, Sternheimer 1984);
water and polyethylene take δ = 0 below x₀, and hydrogen and methane carry δ ≡ 0 throughout
(labeled in `materials.ts`: an approximation whose onset lies near or inside the top of the
integration range, see §2). Conductor status is an explicit per-material flag, not inferred from δ₀: a conductor with
δ₀ ≤ 0, or an insulator with δ₀ ≠ 0, stops the code at module load. For aluminium the conductor
branch lowers dE/dx by 0.012% at 10 MeV, 0.087% at 100 MeV and 0.68% just below x₀ = 0.1708
(βγ = 1.4818, 739 MeV protons); above that it has no effect. `test/physics.test.ts` pins those
values against an independent calculation.

**Labeled omissions:** shell (−C/Z), Barkas (z³), Bloch (z⁴) corrections. Consequence,
measured against NIST PSTAR every CI run at 10 energies per material: ≤ 1.55% error at 10–1000 MeV, ≤ 4.03% at 1–1000 MeV
(≤ 4.09% over all PSTAR energies, §11.1).

CSDA range (`range.ts`): R(T) = ∫₀ᵀ dE / S(E), integrated numerically; checked against
PSTAR proton ranges in Al to < 0.4% (9.975 vs 10.01 g/cm² at 100 MeV, 412.191 vs 412.4 at 1 GeV).

## 4. Heavy ions (`src/physics/effectiveCharge.ts`, `ionStopping.ts` — Phase 2)

Barkas effective charge, scaling the proton engine:

    z_eff = Z·(1 − exp(−125·β·Z^(−2/3)))      S_ion(E/n) = z_eff² · S_proton(E/n)

Per-nucleon kinematics use u·c². **Labeled:** z_eff² scaling omits the same z³/z⁴ orders.

## 5. GCR spectrum (`data/gcr/matthia2013.ts` — Matthiä et al. 2013)

DLR-modified ISO-15390 parametric fit, Z = 1…28, single modulation parameter W
(0 = solar minimum / worst GCR … 130 = strong maximum). Per species (C_i, γ_i, α_i from the
paper, transcribed verbatim from the reference implementation `ssc-maire/CosRayModifiedISO` and
compared with Table 1 of the paper on 2026-12-23: all 28 species identical):

    R₀(W) = 0.37 + 0.0003·W^1.45        Δ(W) = 0.02·W + 4.7
    Φ(R) = C_i · β^α_i / R^γ_i · ( R/(R+R₀) )^Δ

converted rigidity→energy with the (A/Z)·1/β Jacobian and unit factors (the code returns
particles/(cm²·s·sr·(MeV/n))). Validity: E ≥ 10 MeV/n, 0 ≤ W ≤ 200.

According to the paper, C_i, α_i and γ_i are the parameters of ISO 15390. The two constants of Δ
and the monthly values of W were found by minimising the deviation from ACE/CRIS **carbon** fluxes
(68.3–194.4 MeV/n, 1997–2012); the Oulu relation used here (its Eq. 7) is a linear fit to those W.
So a later comparison with ACE/CRIS is not fully independent of the model.

## 6. Dose pipeline (`src/dose/doseModel.ts` — Phase 2)

Isotropic field: Φ = 4π·J. Composite Simpson integration in log-energy (E = 10 MeV/n … 100 GeV/n):

    D = c_D·Σ_Z ∫ 4π·J_Z(E)·S_water(Z,E) dE
    H = c_D·Σ_Z ∫ 4π·J_Z(E)·S_water(Z,E)·Q(LET) dE    LET = S·ρ_water·0.1 [keV/µm]

ICRP-60 quality factor (`qualityFactor.ts`): Q = 1 (L < 10); 0.32·L − 2.2 (10 ≤ L ≤ 100);
300/√L (L > 100 keV/µm).

## 7. Shielded dose and fragmentation (`src/dose/shieldedDose.ts` — Phase 3, `fragmentation.ts` — Phase 5)

Geometry: a uniform spherical shell — every ray from the dose point crosses the same areal
density t. Along one ray the shield is a single layer ("slab" below means only this one-layer
step, not a planar geometry). Transport is in the continuous-slowing-down approximation,
integrated in RESIDUAL-energy space: a particle entering with E_in exits a layer of areal
density t with

    E_out = R⁻¹( R(E_in) − t ),   stops if R(E_in) ≤ t

and the integrand carries the Jacobian dE_in/dE_out = S(E_in)/S(E_out) (chained layer-by-layer
for multi-layer stacks in `multiLayerDose.ts`, innermost→outermost — the order matters for
heterogeneous stacks). Fragmentation: Bradt–Peters charge-changing cross-sections
σ = π·r₀²·(A_p^⅓ + A_t^⅓ − b)², r₀ = 1.35 fm, b = 0.83, giving per-material interaction mean free
paths λ; primary survival exp(−t/λ) with a single-collision, charge-conserving fragment yield.
**Labeled:** no neutrons/target fragments, no multi-generation cascade. λ gives the probability that a nucleus interacts;
what comes out is the assumed yield, not a calculation. Three consequences (the first two stated by the 2026-11 audit,
`AUDIT.md` F1, F2):

(i) **Protons are removed without products — a deliberate choice (author decision, 2026-11).**
Protons (Z = 1) are attenuated by the same exp(−t/λ), with the Bradt–Peters form acting as an
inelastic-removal cross-section, but have no fragment yield. What a proton–nucleus interaction
produces (secondary protons, neutrons, target fragments) is exactly the secondary field this
model does not transport, so the removed protons are counted as lost rather than replaced by an
invented product. Charge is therefore conserved for Z ≥ 2 only. Behind 16 g/cm² Al at W = 47.50
this removes 18.6% of the primary protons (λ = 77.9 g/cm²) and accounts for 50.7% of the drop of
D from 0.264 to 0.221 mGy/day. Keeping the protons instead would give D 0.243, H 1.038 mSv/day,
⟨Q⟩ 4.278, and a polyethylene advantage of 30.4% instead of 33.3% at 20 g/cm²
(`evidence/audit_2026-11/f1_proton_removal.out.txt`). The fragmentation-mode numbers include
this loss by construction.

(ii) Fragments are scored at the parent's exit energy, as if born at the exit face of the
layer. Letting them start where the parent broke up lowers the polyethylene advantage at 20 g/cm² from 33.3% to 30.8%
(`research/overnight/scripts/a1_revision_checks.ts`).

(iii) **The formula is too large for hydrogen targets.** It is 1.2–1.85 times the charge-changing cross sections measured
with N, O, Ne, Mg and Si ions (arXiv:1102.2848, arXiv:0812.0236); for carbon targets the difference is a few percent.
This inflates the hydrogen-rich shields. Correcting it, applying (ii) and keeping the protons, one at a time or together,
gives 26–33% instead of 33.3% (same script, post-hoc). That is a sensitivity range, not an
uncertainty interval or a bound: repeated collisions of fragments are still missing and would probably raise it.

Integration limits, for completeness: the incident spectrum is cut at 10 MeV/n (Matthiä validity)
and 10⁵ MeV/n; the residual-energy integral starts at 1 MeV/n and the range tables at 1 MeV/n.

### 7.1 Spectral decomposition of the dose (`src/ui/spectrum.ts`)

The UI shows the dose resolved in energy, as two curves that are **differential in two different
variables**. This is the whole reason they are drawn as separate panels on separate abscissae:

| Panel | Differential in | Grid | Its integral equals |
|---|---|---|---|
| Incident GCR spectrum | **incident** kinetic energy T — the argument of the Matthiä flux | 10 … 10⁵ MeV/n | `computeFreeSpaceDose` |
| Behind the shield | **residual** energy E_out at the scoring point | 1 … 10⁵ MeV/n | `computeShieldedDose` / `computeMultiLayerDose` |

    dH/dlog₁₀E = ln10 · E · Σ_Z 4π·J_Z(E_in) · (dE_in/dE_out) · S_water(E_out) · Q(LET(E_out))

with dE_in/dE_out ≡ 1 and E_in ≡ E_out for the unshielded panel. Neither curve is a re-projection
of the other. The transformation dΦ/dE_out = dΦ/dE_in·|dE_in/dE_out| that would put them on one
axis exists inside the dose integral above, but it is checked only as part of that integral —
so it is not lifted out and used to overlay one spectrum in the other's coordinates.

Nothing here is new physics: both curves re-evaluate the engines' own integrands on the engines'
own Simpson nodes, which makes the decomposition falsifiable rather than decorative — summing a
plotted curve over its axis must return the dose rate the model reports. `test/spectrum.test.ts`
asserts that identity to floating point on matched nodes, and to < 0.1 % at the coarser density
the charts are drawn at.

## 8. Propagated input uncertainty (`src/validation/uncertainty.ts` — Phase A)

    ε_H = √( ε_φ² + ε_S² + ε_impl² )

ε_φ = 20% — DLR-model full-spectrum |relative difference| vs AMS-02 hydrogen (Norbury et al.
2018, LSSR 18:64, Table 1: 14% <1.5, 5.3% 1.5–4, 22% >4, 2.7% 4–20 GeV/n, 20% full spectrum;
He ≤ 2.8%). The full-spectrum value is used because the dose integral spans the whole incident
spectrum; it is not the largest entry (22%). Z ≥ 3 assumed comparable — stated assumption (§13, item 7). ε_S = 4% — ICRU (1993) as quoted in the NIST STAR documentation ("1 % to 2 % for elements, and 1 % to 4 % for compounds"); the compound upper bound, applied to all materials as a conservative choice (Al and H₂ are elements).
ε_impl = this run's computed max PSTAR deviation (≤ 1.55%), passed as a parameter — never a
stale copy. Total ε_H = 0.20455 (≈ 20.5%). The band is **input uncertainty only**: it excludes un-modeled
secondary production (which may contribute substantially to the documented 0.58× absorbed-dose gap at W = 47.50, by an amount not established, §11.3) and the ICRP-60 Q(L)
convention (definitional).

## 9. Worked example — one number, by hand

**Proton, T = 100 MeV, in water** (Z/A = 0.55509, I = 75 eV, ρ = 1 g/cm³;
Sternheimer x₀ = 0.24). Every intermediate below was printed by the same functions the app
calls (`scratch` run of `electronicMassStoppingPower` and its parts) — check any line with a
calculator:

| step | expression | value |
|---|---|---|
| γ | 1 + 100/938.27208816 | 1.1065789 |
| β² | 1 − 1/γ² | 0.1833514 |
| βγ | √(β²)·γ | 0.4738321 |
| T_max | 2·m_e c²·β²γ²/(1+2γr+r²), r = m_e/m_p | 0.2291794 MeV |
| x = log₁₀ βγ | −0.3244 < x₀ = 0.24 | δ = 0 (insulator branch) |
| ln arg | 2·m_e c²·β²γ²·T_max/I² = 9.3487×10⁶ | ln = 16.0507 |
| L | ½·16.0507 − 0.1834 − 0 | 7.8420 |
| S | 0.307075·0.55509·(1/0.1833514)·7.8420 | **7.290 MeV·cm²/g** |
| PSTAR reference | NIST PSTAR, water, 100 MeV (electronic) | 7.286 MeV·cm²/g |
| deviation | | **+0.06%** |
| LET | 7.290·1.0·0.1 | 0.729 keV/µm |
| Q(LET) | L < 10 keV/µm | 1 (this proton is low-LET) |

The same number is asserted by the data-driven test suite (`test/physics.test.ts`) against the
full pasted PSTAR table, and the ≤ 1.55% bound over all five materials is recomputed on every
push by CI.

---

## 10. Provenance — what is cited, what is implemented here

The distinction that matters at a defence: **none of the physics equations in this project are
original.** They are published results, cited below, transcribed and implemented. What is original
is the assembly, the validation discipline, and the measured statement of where the assembly stops
being trustworthy.

### 10.1 Taken verbatim from a source

| Item | Source | Where it lives |
|---|---|---|
| Bethe stopping-power formula and the Sternheimer density-effect parameterisation | PDG, *Passage of particles through matter*; parameters ultimately R.M. Sternheimer, M.J. Berger, S.M. Seltzer, *At. Data Nucl. Data Tables* **30**, 261 (1984) | `src/physics/stoppingPower.ts`, `densityEffect` block of each material |
| K = 4π·N_A·r_e²·m_e·c² = 0.307075 MeV·mol⁻¹·cm² | PDG | `src/physics/constants.ts` |
| m_e c², m_p c², u·c², N_A | CODATA 2018 | `src/physics/constants.ts` |
| Mean excitation energy I for all five shipped materials; density of aluminium, water and polyethylene | NIST PSTAR composition pages (accessed 2026-06-16; H₂ and CH₄ 2026-06-27) | `src/physics/materials.ts` |
| Density of liquid hydrogen, 0.0708 g/cm³ | PDG, *Atomic and Nuclear Properties of Materials*, liquid hydrogen: 0.07080 g/cm³. NIST PSTAR entry 001 is the gas, 8.3748 × 10⁻⁵ g/cm³ | `src/physics/materials.ts` |
| Density of liquid methane, 0.4226 g/cm³ | SOURCE UNVERIFIED: the origin was not recorded. PDG 2004 lists 0.4224 for the liquid at its boiling point; the NIST entry is the gas. The value does not enter any dose, it only converts g/cm² to centimetres | `src/physics/materials.ts` |
| ⟨Z/A⟩ of the five shipped materials | aluminium, hydrogen, methane: calculated in the code from atomic masses; water 0.55509 and polyethylene 0.57034: equal to the PDG table | `src/physics/materials.ts` |
| Same quantities for the two high-Z **reference** materials (Pb, Ti — not shields) | NIST PSTAR `compos.pl` (accessed 2026-08-31); Sternheimer density-effect sets from the PDG 2023 muon energy-loss tables | `src/physics/materials.ts` |
| Reference stopping powers and CSDA ranges used as the validation target | NIST PSTAR proton tables. The five **shipped** materials were **entered by hand** from NIST's own output by the author personally (author's statement, 24 December 2026). The two high-Z **reference** tables (Pb, Ti) were retrieved on 2026-08-31 by submitting the same NIST material form and reading the returned table. PSTAR publishes no plain-GET URL either way — `ap_table.pl` answers only a POST from that form — so neither route is a bulk download, and every row is traceable to a named material number. | `data/pstar/*.ts` |
| Q(L) three-branch quality function | ICRP Publication 60 (1991), *Annals of the ICRP* 21(1–3) | `src/physics/qualityFactor.ts` |
| GCR differential flux coefficients (28 species, DLR modification of the ISO 15390 model) | D. Matthiä, T. Berger, A.I. Mrigakshi, G. Reitz, *Adv. Space Res.* **51** (2013) 329, doi:10.1016/j.asr.2012.09.022 — coefficients transcribed from the reference implementation `ssc-maire/CosRayModifiedISO`; compared with Table 1 and Eq. 7 of the paper on 2026-12-23, identical | `data/gcr/matthia2013.ts` |
| Effective-charge convention z_eff(Z, β) | W.H. Barkas, *Nuclear Research Emulsions* (1963) | `src/physics/effectiveCharge.ts` |
| Bradt–Peters charge-changing cross-section (r₀ = 1.35 fm, overlap b = 0.83) | Bradt & Peters geometric form; FLAG: the source of the r₀, b pair is not confirmed in Bradt & Peters (1950); two later papers use the same pair but name different originals: arXiv:physics/0611105 cites He & Price, *Z. Phys. A* **348** (1994) 105, and arXiv:1401.4897 cites Chen et al., *Phys. Rev. C* **49** (1994) 3200; neither original has been checked | `src/physics/fragmentation.ts` |
| MSL/RAD cruise measurements used as the comparison target | C. Zeitlin et al., *Science* **340** (2013) 1080, doi:10.1126/science.1235989; J. Guo et al., *A&A* **577** (2015) A58, doi:10.1051/0004-6361/201525680 | `data/rad/zeitlin2013.ts` |
| Cruise neutron component | J. Köhler et al., *Life Sci. Space Res.* **5** (2015) 6, doi:10.1016/j.lssr.2015.03.001 | quoted in §1.2 and §11.3 |
| GCR-model accuracy versus AMS-02 (±20%, full spectrum) | J.W. Norbury, K. Whitman, K. Lee, T.C. Slaba, F.F. Badavi, *Life Sci. Space Res.* **18** (2018) 64, Table 1 | `src/validation/uncertainty.ts` |
| Stopping-power accuracy bound (±4%, compounds) | ICRU Report 49 (1993), as quoted in the NIST STAR documentation | `src/validation/uncertainty.ts` |

### 10.2 Implemented in this work on the basis of those sources

Not new physics — new code, and the numbers it produces.

| Implemented here | Note |
|---|---|
| Numerical CSDA range by integrating 1/S, with range↔energy inversion and per-ion caching | `src/physics/range.ts`, `src/physics/ionRange.ts`; convergence asserted in `test/physics.test.ts` |
| The slab-transport integration **in residual (exit) energy** rather than incident energy | a numerical choice, not a physical one: integrating in incident energy made the slow-exiting-particle LET spike produce visible jitter in the curves |
| Convolution of the GCR spectrum with the stopping engine to absorbed dose, LET spectrum, ⟨Q⟩ and dose-equivalent | `src/dose/doseModel.ts` |
| Sequential multi-layer stack, reducing to the single-layer result in the one-layer limit | `src/dose/multiLayerDose.ts`; agrees to 0.05% in H and 0.13% in D (primaries, Al 20 g/cm², W = 0 — the tissue term uses u·c² for protons, the single-layer engine m_p·c²) and exactly in fragmentation mode; asserted to <0.5% in `test/phase3.test.ts` |
| Single-collision fragment yield n(Z_f) = 2/(Z_p − 1) with A_f = A_p·Z_f/Z_p | conserves charge and mass into charged fragments by construction for Z_p ≥ 2 (asserted in `test/phase5.test.ts`); for protons the yield is empty and removed protons are a loss (§7) |
| Quadrature combination of the three cited uncertainty components | `src/validation/uncertainty.ts` |
| The whole validation harness and the shielding-ranking result | `src/validation/`, `test/` |

### 10.3 Parameter-fitting policy

**No parameter in this project was fitted to any validation target.** Three properties make that
checkable rather than merely asserted:

1. Every constant traces to a source published before the comparison it is used in, except r₀ and b of the
   fragmentation cross-section and the density of liquid methane, whose origin is not established (§10.1). The cruise
   solar modulation W = 47.50 is derived from the Oulu neutron-monitor record (mean over the
   Zeitlin et al. 2013 averaging window, 6 Dec 2011 – 14 Jul 2012, excluding the days of the five
   SEP events listed by Guo et al. 2015) via the Matthiä relation, with the SEP-masked full-cruise
   mean W = 49.88 as a check and the unmasked values (49.50, 51.47) reported alongside — not
   adjusted to improve agreement. (An earlier value,
   W ≈ 30, is not reproduced by its own stated derivation and is kept only as a labelled legacy constant.)
2. There is exactly one code path for each reported number. `computeValidationSummary()`
   (`src/validation/validationSummary.ts`) feeds the in-app panel, the generated report and the
   deployed-build check alike; `npm run verify:deployed` re-derives the UI-path values and compares
   them against a frozen snapshot of the published values typed into that script (7 quantities,
   0.5–6% tolerance, + 2 physics-direction invariants — all PASS this run; it does not read the
   report file), and it runs in CI on every push.
3. Test tolerances are never widened to make a failing check pass. Where the model disagrees with a
   measurement, the disagreement is reported (§11.3), not absorbed.

---

## 11. Validation — results at the numeric freeze (W = 47.50)

These results are of different kinds, and one does not stand for another:

- §11.1 is agreement with reference data: PSTAR is itself a calculated table, and it covers the stopping power only;
- §11.2 is numerical verification: the model is compared with itself;
- §11.3 is an external benchmark: one published measurement from one cruise;
- §11.4 is software verification.

None of them is an experimental validation of the dose, and none is claimed.

### 11.1 Stopping power and range versus NIST PSTAR

`npm run validate:phase1` → **check passes**. Stopping power **50/50** points pass, CSDA range
increment **45/45**.

| | max \|error\|, 10 selected energies, 1–1000 MeV | max \|error\|, 10–1000 MeV |
|---|---|---|
| stopping power | **4.03%** | **1.55%** |
| CSDA range increment ΔR | **3.83%** | **2.26%** |

Per material, recomputed against the tables in `data/pstar/` (10 points each):

| material | I [eV] | ⟨Z/A⟩ [mol/g] | max \|err\| 1–1000 MeV | max \|err\| 10–1000 MeV |
|---|---|---|---|---|
| hydrogen (H₂) | 19.2 | 0.99212 | **0.136%** | **0.028%** |
| methane (CH₄) | 41.7 | 0.62332 | 2.655% | 0.336% |
| polyethylene | 57.4 | 0.57034 | 3.450% | 0.431% |
| water | 75.0 | 0.55509 | 3.475% | 0.673% |
| aluminium | 166.0 | 0.48181 | 4.026% | **1.554%** |

The 10 energies are 1, 2, 5, 10, 20, 50, 100, 250, 500 and 1000 MeV. Over all 66 energies that PSTAR lists from 1 to
1000 MeV the largest deviation is **4.09%**, for aluminium at 1.25 MeV; from 10 to 1000 MeV it stays 1.55%.
`test/pstarFullGrid.test.ts` repeats this for aluminium and hydrogen from the raw NIST pages in `data/nist/pstar/`. Water
(3.48%), polyethylene (3.45%) and methane (2.66%) were checked once, in December 2026, against tables requested from NIST;
those pages are not in the repository.

The ordering is the physics: hydrogen has one electron and therefore a negligible shell correction,
so it is the best-reproduced material; aluminium is the worst of the five for the same reason in
reverse. The residual grows toward low energy, which is exactly the signature of the omitted shell
correction — reported, not fitted away. This is also why **only low-Z materials are offered**
(§13, item 4).

### 11.2 Free-space and shielding results

`npm run validate:phase2` → runs (a report with printed sanity checks; it has no pass/fail gate) /
`phase3` → **PASS**.

Free space, solar minimum (W = 0), primaries only: absorbed dose **0.482 mGy/day** ·
dose-equivalent **2.936 mSv/day** (1.072 Sv/yr) · ⟨Q⟩ **6.086** · integral flux **5.547 /cm²/s** ·
iron alone carries **27%** of the dose-equivalent. Solar maximum (W = 130): **0.757 mSv/day**,
⟨Q⟩ 6.510 — solar-minimum dose is the higher of the two, as it must be.

Shielding, at equal areal density, dose-equivalent increases strictly along
**H₂ < CH₄ < polyethylene < water < aluminium** at *every* thickness tested from 5 to 40 g/cm².
The ranking follows hydrogen content (electrons per gram, ⟨Z/A⟩) and is asserted as a monotonicity
test, not an eyeballed trend. It is a property of the model's central values, not a measurement: with
independent stopping-power errors per material the full order survives in only 82.7–85.5% of draws,
because polyethylene and water swap (П1 falsified, `evidence/daryn/02_ranking_robustness/`). That share is conditional on
the assumed ±4.3% error (about 98–99% at ±2%), has a sampling error of about ±1.2 points and is not the probability that the order is right. Polyethylene — the best solid — beats aluminium by **11.6%** at
20 g/cm²; hydrogen by up to **44.2%** (at 40 g/cm², primaries only). Shielding shows strong diminishing returns:
H(0) = **2.936** → H(40 g/cm²) = **1.170 mSv/day**, only 60% reduction across 40 g/cm², because
slowing primaries raises their LET and therefore Q.

### 11.3 MSL/RAD cruise comparison, and the absorbed-dose gap

`npm run validate:phase4` compares the model with one cruise; experimental validation of the dose is not established. Its exit code only catches
gross errors (a ratio outside 0.5–2.0) and says nothing about accuracy. Model run at W = 47.50 (Oulu neutron-monitor
mean over the Zeitlin et al. 2013 window, SEP days 23–29 Jan, 7–15 Mar, 17 May 2012 excluded) behind ≈16 g/cm² of aluminium (Guo et al. 2015 average
depth; mixed materials represented as Al). Neither value is derived from the measured dose, but the git history does not show that they were
fixed before the first comparison: that comparison already used 16 g/cm², with W ≈ 30, and W = 47.50 replaced it afterwards (§10.3), which
lowered the agreement in dose.

| quantity | model | measured (RAD) | ratio |
|---|---|---|---|
| absorbed dose [mGy/day] | **0.264** | 0.458 ± 0.032 | **0.58** |
| dose-equivalent [mSv/day] | **1.318** | 1.750 ± 0.30 | **0.75** |
| mean quality ⟨Q⟩ | **4.995** | 3.820 ± 0.25 | **1.31** |

Check at the SEP-masked full-cruise W = 49.88: ratios 0.56 (D), 0.74 (H), 1.32 (⟨Q⟩). Unmasked: W = 49.50 → 0.57, 0.74, 1.31;
W = 51.47 → 0.55, 0.73, 1.32. Ratios are given to 2 decimal places, computed from unrounded values.

Model dose-equivalent across the W (47.50–49.88) and shielding (10–20 g/cm²) brackets:
**1.214–1.477 mSv/day** — the measured 1.750 lies *above* it. With propagated input uncertainty the
model value reads **H = 1.32 ± 0.27 mSv/day (±20.5%)**, per §8. A three-bin shielding sensitivity
check (Guo et al. 2015 bins, weights 0.3/0.5/0.2; representative depths 2.5/9/54 g/cm² Al chosen by
the author before the first comparison with MSL/RAD (author's statement, 24 December 2026; the git history cannot confirm it:
it first shows them on 9 October 2026, together with their calculation); heavy bin also at 20 and 80) gives H ratios 0.81–0.88 and D ratios 0.59–0.61
(primaries only): the H gap narrows, the D gap barely moves, and the headline stays the uniform 16 g/cm² shell.

**The 0.58× absorbed-dose ratio is the model's declared limit, and it is left open on purpose.**
Four observations bear on its cause; together they do not establish it quantitatively:

1. **The structure of the disagreement matches the omission.** With no secondary production, the
   model must under-predict D. With no fragmentation to break HZE ions into lower-LET pieces, it
   must over-predict ⟨Q⟩ — and it does (1.31×). The two errors act in opposite directions and
   partially cancel in H = ⟨Q⟩·D, which is why the dose-equivalent ratio (0.75×) is closer to
   unity than the absorbed-dose ratio.
2. **Adding the missing physics moves the right quantity.** `npm run validate:phase5` → **PASS**:
   switching on simplified fragmentation moves ⟨Q⟩ **4.995 → 4.598** toward the measured 3.820,
   while absorbed dose *falls* **0.264 → 0.221**. About half of that drop (50.7%) is the protons
   removed by nuclear interactions, whose products belong to the untransported secondary field
   (§7); the rest is the heavier ions, whose fragments carry the same charge but less z²
   (Σ Z_f²·n_f / Z_p² ≈ 0.65 for Fe). Neither part adds the secondary dose RAD sees, so D cannot
   rise in this model. The prediction and its failure both land where the omission says they
   should.
3. **The measured neutron component cannot close it.** The comparison is against the
   charged-particle-dominated dose in silicon detector B; the neutral component, measured separately
   with other RAD detectors (Köhler et al. 2015: 6 ± 2 µGy/day and 30 ± 10 µSv/day, spectrum
   extrapolated to 0.1–1000 MeV), is largely not part of that quantity — and even if it were, it would
   be ~1–2% of the measured totals and ≈3% of the 0.194 mGy/day absorbed-dose deficit. By exclusion, secondary *charged*
   particles and target fragments may contribute substantially to the gap. This is a falsifiable hypothesis, not a calculated result; it is checked in item 4.
4. **Flight data are consistent with a substantial contribution, but do not fix its size (post-hoc, December 2026).** On
   Artemis I, HZETRN2020, which transports secondaries, predicted the deep-space silicon dose blind to
   within 5% (Slaba et al. 2025). At mean shielding of 11.3 and 49.5 g/cm² the measured dose is 1.29×
   and 1.93× this model's primaries: it rises with shielding while the primaries' dose falls. Applied to
   RAD's shielding, four variants of the estimate give 63–79% of the gap in silicon (model 0.216, RAD 0.332 mGy/day, ratio
   0.65); an older HZETRN slab calculation gives 41–60%. This is a spread of central values, not a confidence interval:
   RAD's ±23 µGy/day alone moves it to 52–98%. Neither the share nor the remainder is therefore quantitatively established. The comparison was
   chosen after the gap was known and is not a pre-registered test
   (`evidence/free_space_check_2026-12/`).

**The silicon-to-water factor.** RAD's absorbed dose in water, 0.458 mGy/day, is its silicon dose multiplied by 1.38 (Guo et
al. 2015, section 2). That is the factor behind every RAD comparison here. The other published values, 1.21 to 1.45, come from
different studies, detectors, radiation fields and conditions: Geant4 1.21, HERA 1.24, LND 1.30, CRaTER 1.33, and 1.45 from
the first published RAD dose. They serve only as a sensitivity check
(`evidence/free_space_check_2026-12/RESULTS.md`, section F). They are not repeated determinations of the RAD factor, so
their spread is neither its uncertainty nor a confidence interval.

**The RTG background.** The silicon dose rate that Zeitlin et al. report for the cruise, 332 ± 23 µGy/day, is given after subtraction of the
background from Curiosity's radioisotope generator (*Science* 340 (2013) 1080–1084, doi:10.1126/science.1235989; the paragraph on the cruise dose rate,
page 85 of the *Science* digital edition; read by the author). That background was about 84 µGy/day (Berger et al. 2020,
doi:10.1051/swsc/2020028, section 2.3.1). It is already out of the 332 and must not be subtracted again.

Fragmentation also widens the polyethylene-versus-aluminium advantage at 20 g/cm² from
**11.6% → 33.3%**. The direction is physically expected for a hydrogen-rich shield; the size is a central output of the
model, not a validated value (§7).

### 11.4 Verification status of this run

```
npm run typecheck   → 0 errors
npm test            → 190/190 pass (9 files) at the numeric freeze; the current count is in README.md
npm run build       → clean
npm run validate:phase1..5 → phases 1, 3, 4, 5 GATE PASS; phase 2 report-only (no gate)
npm run report      → regenerates byte-identical output (no drift)
npm run verify:deployed → PASS, 7 quantities + 2 invariants
```

---

## 12. Where this sits relative to published work

### 12.1 Against the measurement

The only fair benchmark for this model is the published measurement itself, because that is the one
number it was built to be checked against.

| configuration | source | D [mGy/day] | H [mSv/day] |
|---|---|---|---|
| MSL cruise, 16 g/cm² as Al, W = 47.50 (2011–12) | **DOSEFIELD**, 1-D primaries — computed this run | 0.264 | 1.318 |
| MSL cruise, same | measured, MSL/RAD (Zeitlin et al. 2013; Guo et al. 2015) | 0.458 ± 0.032 | 1.750 ± 0.30 |

### 12.2 Against professional transport codes — stated, not benchmarked

**HZETRN, OLTARIS, GEANT4, PHITS, FLUKA and MCNP6 are established professional radiation-transport
codes with full three-dimensional geometry, nuclear-reaction networks and secondary-particle
transport. This project is not one of them, is not a reimplementation of one, and does not claim
comparable capability.** No performance or accuracy benchmark against those codes is presented here,
because this project has no access to them and any such comparison would be fabricated rather than
measured.

What can honestly be quoted is published context for how those codes fare against the *same
instrument*, in a *different* configuration — Mars surface, not cruise — so it is context, not a
benchmark for this model:

| configuration | model | D [mGy/day] | H [mSv/day] | source |
|---|---|---|---|---|
| Mars surface (Gale crater, GCR) | GEANT4 / PHITS / HZETRN-OLTARIS, range over codes | 0.16–0.20 (tissue) | 0.51–0.60 | Matthiä et al. 2016, *JSWSC* **6**, A13 |
| Mars surface, same | measured, MSL/RAD | 0.21 ± 0.04 | 0.64 ± 0.12 | Matthiä et al. 2016 |

On their own benchmark those full 3-D codes land at roughly 0.76–0.95× of the measurement.
Separately, the 2016 MSL/RAD modelling workshop reported that among seven such codes "differences of
factors of two are not uncommon with some differences an order of magnitude" (Hassler & Norbury 2017,
*LSSR* **14**, 1), again on the Martian surface. No published per-code
value for the MSL **cruise** configuration was found, so that row is left as *not available* here
and in the README rather than estimated.

**Placement, in one sentence:** DOSEFIELD is a simplified one-dimensional model whose
stopping power agrees with the NIST PSTAR tables (a calculated reference, not a separate experiment) and whose cruise dose is
compared with one measurement, NASA MSL/RAD, where absorbed dose is 0.58× of the measured value (not an independent validation) — built for education and portfolio use, with its region of validity measured and stated
rather than assumed; it is not a substitute for HZETRN or OLTARIS and should not be used for
mission planning.

---

## 13. Known limitations

1. **Absorbed dose is under-predicted by a factor 0.58** (W = 47.50; 0.56 at the SEP-masked full-cruise W = 49.88) against MSL/RAD. Secondary charged
   particles and target fragments produced in the shield are not transported; they may contribute substantially, but
   neither their share nor the remainder is quantitatively established. Declared scope limit; discussed in §11.3; not closed by any correction factor.
2. **⟨Q⟩ is over-predicted (1.31×)** in primaries mode for the same reason — no fragmentation
   softening of the HZE LET spectrum. The fragmentation mode reduces it to 4.598 but does not
   remove it.
3. **Stopping power carries a few-percent residual** that grows toward low energy — ≤1.55% at
   10–1000 MeV, ≤4.09% at 1–1000 MeV (all PSTAR energies, §11.1) — from the omitted shell, Barkas and Bloch corrections.
4. **Only low-Z shields qualify — now with the numbers behind it.** The NIST PSTAR tables for
   lead and titanium are in the repository (`data/pstar/{lead,titanium}.ts`, matno 082 / 022,
   accessed 2026-08-31), the matching inputs are in `HIGH_Z_REFERENCE` (materials.ts), and
   `test/highZRejection.test.ts` recomputes the comparison on every run. Max deviation of
   electronic stopping power from PSTAR, ≥ 10 MeV, against the 2.5 % tolerance a **shipped**
   material must meet:

   | Material | Z | max dev ≥10 MeV | max dev, 1–1000 MeV (selected energies) | CSDA range 1→1000 MeV | shipped? |
   |---|---:|---:|---:|---:|---|
   | Aluminium | 13 | **1.55 %** @ 10 MeV | +4.03 % @ 1 MeV | −0.05 % | yes |
   | Titanium | 22 | **2.50 %** @ 10 MeV | +4.36 % @ 2 MeV | −0.15 % | no |
   | Lead | 82 | **6.19 %** @ 10 MeV | **−11.85 %** @ 1 MeV | −0.61 % | no |

   The error grows monotonically with Z, which is the expected signature of the omitted shell
   correction — and lead reverses sign at 1 MeV, under-predicting, because the inner-shell
   electrons the approximation stops counting are a much larger share of 82 than of 13.

   **A correction, stated plainly:** the failure percentages quoted historically for these two
   materials (of order tens of percent) are **not what this repository computes**. Lead does fail
   the shipped tolerance decisively, at 2.5× the gate; titanium fails only *marginally* — it lands
   essentially on the 2.5 % line. The rejection of high-Z shielding stands, but "failed by a wide
   margin" was never supportable for titanium and is not claimed anywhere any more.

   The substantive reason to prefer low-Z is separate from this accuracy question. It is
   a property of the model, asserted by a test: dose-equivalent falls monotonically with rising ⟨Z/A⟩, and lead's 0.396 is below
   every shipped material (aluminium 0.482 … hydrogen 0.992). That the trend predicts lead is the
   worst shield per g/cm² is a **prediction, not a validated result** — no lead dose figure is
   computed or quoted anywhere, precisely because its stopping power is 6 % off.
5. **Multi-layer stacks are unvalidated beyond the single-layer limit.** They run the same engine and
   reduce to the single-layer result (to 0.05% in H, 0.13% in D in primaries mode, exactly with
   fragmentation; <0.5% asserted), but no NASA layered cruise
   measurement exists to validate a stack against. Labelled as such in the UI at the point of use.
6. **Organ figures are depth-dose estimates**, not organ doses: dose at 0.007 / 0.3 / 5 g/cm² of
   water behind the stack (NASA/NCRP shallow / eye / deep convention). ICRP-60 tissue weighting
   factors w_T are **not** applied as multipliers — w_T builds effective dose *from* organ doses, and
   using them the other way round would be wrong.
7. **Z ≥ 3 GCR spectra are only partly constrained.** The AMS-02 comparison that sets the ±20%
   flux uncertainty (Norbury et al. 2018) covers H and He. Whitman et al. (2019, LSSR 22:76, Table 2)
   extend it to Li–O: DLR full-spectrum |Rd| is 8.2% (C), 6.5% (O), 4.2% (N), but 32% (Li), 29% (Be),
   16% (B). For Z ≥ 9, which carry ≈76% of the free-space dose-equivalent (W = 0), only limited
   comparisons exist. Matthiä et al. (2013) themselves report mean absolute deviations of 7% for Si and Fe
   from ACE/CRIS (average 1997–2012) and 11% for Fe from HEAO-3-C2 (0.8–3.5 GeV/n, 1979–80). A post-hoc check in this
   repository (`evidence/free_space_check_2026-12/`) covers 19 species from F to Ni, without Co, at
   69–496 MeV/n and W = 47.50, on the 194 days with data in the MSL cruise window. Measured over model,
   weighted by counts, is 0.80–1.10 for 16 of the 19 species (Fe 1.00, Si 0.96), but 1.35 for Mg, 0.69 for P and 0.67 for Na.
   This is not a validation of the heavy-ion spectrum: 70–91% of each species' model flux lies above the
   measured bands, there is one solar condition, and the modulation of the model was itself fitted to ACE/CRIS carbon (§5).
   None of this gives an uncertainty for Z ≥ 9, so applying 20% to all Z ≥ 3 remains a stated assumption.
8. **Geometry is straight-ahead transport through one uniform areal density in every direction (a spherical shell)**, while RAD sat behind an anisotropic
   distribution with most of the solid angle under 10 g/cm². This is carried as the 10–20 g/cm²
   bracket, not as a correction.
9. **The GCR rate is constant over a mission** — no solar-cycle variation and no solar particle
   events. Mission totals are snapshots at a fixed W.
10. **ICRP-60 Q(L) is used rather than ICRP-103 w_R.** A convention choice, made to match how
    MSL/RAD reports dose-equivalent; stated in the UI, not an error.
11. **The five live self-checks shown in the app are physics invariants at fixed probes** that
    depend only on W: thick-shield reduction, W-monotonicity, zero thickness = free space, H₂ < PE < Al, and stopping power within the 2.5 % PSTAR tolerance. The same function
    (`src/ui/selfChecks.ts`) runs in the browser worker and in `test/selfChecks.test.ts`, so CI
    checks what the user sees. They are probes, not a check of the user's own configuration.
    (Before 2026-11 two of the five were arithmetic identities that could not fail; they were
    replaced.)
12. **The primaries-only picture weakens with thickness, and sooner in hydrogen-rich shields.** No primary is
    lost to nuclear collisions, but the model's own mean free paths say how many should have collided.
    Half of the dose-equivalent in primaries mode is carried by such nuclei behind about 20.5 g/cm² of aluminium, 8.5
    of water, 7 of polyethylene, 5 of methane and 2 of hydrogen (W = 47.50;
    `src/validation/applicability.ts`). This is a share, not an error: fragments and secondaries still
    give dose. In the model H always falls with thickness; full transport codes report a minimum behind
    aluminium and a rise beyond it, which the model cannot show. The site prints a notice beyond these
    depths in both modes: the fragmentation mode removes the collided nuclei, but replaces them with a simplified
    yield and transports no secondaries either. No accuracy limit is claimed.

The structured version of this list — every omission with its direction of effect, its magnitude,
and its source — is the *Limitations, structured* table in the repository README, which the in-app
Methods page renders at the end of the page.

---

## 14. Reproducing everything in this document

```
npm ci
npm run typecheck
npm test                    # 190 tests at the numeric freeze, current count in README.md; incl. the PSTAR data-driven suite
npm run validate:phase1     # NIST PSTAR stopping power + CSDA range
npm run validate:phase2     # GCR spectrum → dose → LET → Q(L)
npm run validate:phase3     # shielding transport + material ranking
npm run validate:phase4     # MSL/RAD cruise comparison
npm run validate:phase5     # simplified fragmentation
npm run report              # regenerates report/DOSEFIELD_report.md + plots
npm run verify:deployed     # UI-path values vs report values
```

Everything except `npm run report` runs in CI on every push (`.github/workflows/ci.yml`), including
`verify:deployed` — so a number that drifts between the app and the report fails the build rather
than waiting to be noticed. All numbers on the live site are computed in the browser by the same
TypeScript modules the tests import — there is no second implementation to drift.

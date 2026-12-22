---
title: "DOSEFIELD: A Transparent 1-D Deep-Space Radiation Dose and Shielding Model Validated Against NIST PSTAR and MSL/RAD Without Parameter Fitting"
author: "Zhanbolat Izbanov — RFMSH, Almaty, Kazakhstan"
date: "29 July 2026; revised 22 December 2026"
---

# Abstract

DOSEFIELD is an open, deterministic one-dimensional model of the deep-space galactic
cosmic ray (GCR) radiation environment: a parametric GCR spectrum is transported through a
shield of the same areal density in every direction (a uniform spherical shell), straight-ahead along each ray in the continuous-slowing-down approximation and converted to absorbed dose and
ICRP-60 dose-equivalent in water. Every constant is taken from a cited primary source, and no
parameter is fitted to any validation target. Against NIST PSTAR proton stopping-power tables
the Bethe–Bloch engine agrees to a maximum deviation of **1.55 %** above 10 MeV across five
low-Z materials (**4.03 %** including the 1–10 MeV region, where shell corrections are
omitted). Against the MSL/RAD cruise measurement — evaluated at a solar modulation derived from
the Oulu neutron-monitor record over the measurement's averaging window, excluding the days of the
five SEP events (W = 47.50), and a shield thickness chosen independently of the
measurement — the model returns an absorbed dose of
**0.264 mGy/day** against a measured 0.458 ± 0.032 mGy/day (ratio **0.58×**), a
dose-equivalent of **1.318 mSv/day** against a measured 1.75 ± 0.30 mSv/day (ratio
**0.75×**), and a mean quality factor ⟨Q⟩ of **5.00** against a measured 3.82 ± 0.25 (ratio
**1.31×**). The propagated nominal *input* uncertainty (published accuracy figures combined in quadrature as if each were 1σ) on the dose-equivalent is **20.5 %**
(GCR flux ⊕ stopping-power data ⊕ this run's PSTAR deviation), which does not cover the
absorbed-dose shortfall: that shortfall is mainly model-form error from un-transported secondary
production, and it is reported rather than corrected. The measured quantity is the
charged-particle-dominated dose in a silicon detector; contemporaneous in-cruise neutron
dose (3.8 ± 1.2 µGy/day measured over 12–436 MeV; 6 ± 2 µGy/day extrapolated to 0.1–1000 MeV) is largely not part of it and would account for only ≈3 % of the
model's absorbed-dose deficit even if they were, so the deficit is attributed mainly to secondary
*charged* particles and target fragments. At equal
areal density the model ranks five shield materials strictly by hydrogen content
(H₂ < CH₄ < polyethylene < water < aluminium) at every thickness tested from 5 to 40 g/cm²;
liquid hydrogen reduces dose-equivalent by up to 44.2 % relative to aluminium. Adding
simplified Bradt–Peters projectile fragmentation softens ⟨Q⟩ from 5.00 to 4.60 and widens
polyethylene's advantage over aluminium at 20 g/cm² from 11.6 % to 33.3 %, but does *not*
raise absorbed dose toward the measurement: it falls from 0.264 to 0.221 mGy/day, about half of
that drop being protons removed by nuclear interactions whose products — the secondary field the
model does not transport — are counted as lost. That is the honest signature of a model that
produces no secondary charged particles, target fragments or neutrons.

**Keywords:** space radiation; galactic cosmic rays; radiation shielding; Bethe–Bloch
stopping power; MSL/RAD; dose equivalent; model validation; reproducible physics

---

# 1. Introduction

Crewed deep-space missions are limited as much by ionizing radiation as by propulsion. The
Radiation Assessment Detector (RAD) aboard the Mars Science Laboratory measured the radiation
field inside a real interplanetary spacecraft during its 253-day cruise, and reported a
round-trip GCR dose-equivalent of 0.66 ± 0.12 Sv for the shortest transit achievable with
current propulsion [1]. Numbers of that magnitude make shielding design a first-order
engineering problem, and they make the *credibility* of shielding models a first-order
scientific one.

The reference tools for this problem — HZETRN/OLTARIS, GEANT4/PLANETOCOSMICS, PHITS —
are large, three-dimensional, and effectively closed to independent inspection by a reader
without institutional access. The alternative that this work explores is not a better
transport code but a *fully inspectable* one: a model small enough that every equation,
every constant, and every approximation can be read, re-derived, and re-run in minutes, and
whose disagreements with measurement are published at full size rather than absorbed into
fitted parameters.

DOSEFIELD is that model. It is a deterministic one-dimensional model — a uniform spherical shell, with
transport along each ray in the continuous-slowing-down approximation (CSDA) — implemented in
TypeScript, gated by a 190-test suite in continuous integration (archived version). Its hard scope ceiling is stated up front: it transports primary ions and, in an
optional mode, their projectile fragments. It does not produce secondary neutrons or target
fragments; it is not a reimplementation of HZETRN and is not offered as one.

The project's governing constraint is methodological rather than physical. Three rules were
enforced throughout development:

1. **No parameter is fitted to a validation target.** Every constant comes from a cited
   source. The MSL/RAD comparison conditions (solar modulation and shield thickness) were set
   from published mission descriptions before the comparison was run, and were not adjusted
   afterwards.
2. **Only numbers computed in the present run are reported.** Documentation values are
   treated as "last known," never as evidence.
3. **Disagreements are reported at full size.** The absorbed-dose ratio of 0.58× is a
   headline result of this paper, not a footnote, and no correction factor has been introduced
   to move it.

This paper reports what such a model achieves under those constraints, and — equally — what
it does not.

---

# 2. Methods

All equations below are transcribed from the implementation files named in each subsection.
Where this text and the code disagree, the code and its CI-gated tests are authoritative.

## 2.1 Electronic stopping power and CSDA range

Electronic mass stopping power follows the Bethe equation in the form given by the Particle
Data Group [2, Eq. 34.5]:

$$-\frac{1}{\rho}\frac{dE}{dx} = K z^2 \frac{Z}{A}\frac{1}{\beta^2}\left[\tfrac{1}{2}\ln\frac{2 m_e c^2 \beta^2\gamma^2 W_{\max}}{I^2} - \beta^2 - \frac{\delta(\beta\gamma)}{2}\right]$$

with the full maximum energy transfer
$W_{\max} = 2 m_e c^2 \beta^2\gamma^2 / \left(1 + 2\gamma m_e/M + (m_e/M)^2\right)$
and the density-effect term $\delta(\beta\gamma)$ in Sternheimer's three-branch
parameterisation [3]. Constants ($K = 0.307075$ MeV mol⁻¹ cm², $m_ec^2 = 0.51099895$ MeV,
$m_pc^2 = 938.27208816$ MeV, $u c^2 = 931.49410242$ MeV, $N_A = 6.02214076\times10^{23}$
mol⁻¹) are CODATA 2018 values [4]. Material parameters (⟨Z/A⟩, mean excitation energy $I$,
Sternheimer coefficients) are the PDG/ICRU-49 values; water uses $I = 75$ eV.

Shell ($-C/Z$), Barkas ($z^3$) and Bloch ($z^4$) corrections are **omitted**, and this is the
model's dominant stopping-power approximation. The PDG states that the Bethe equation in this
form is valid for $0.1 < \beta\gamma < 1000$ "with an accuracy of a few percent" [2]; §3.1
reports what that costs against PSTAR.

CSDA range is obtained by numerical integration, $R(T) = \int_0^T dE/S(E)$.

Heavy ions scale the proton engine through the Barkas effective charge [5],
$z_{\text{eff}} = Z\left[1 - \exp(-125\beta Z^{-2/3})\right]$, with
$S_{\text{ion}}(E/n) = z_{\text{eff}}^2 S_{p}(E/n)$ and per-nucleon kinematics. This scaling
inherits the same omitted $z^3$/$z^4$ orders.

## 2.2 GCR spectrum

The incident field uses the DLR-modified ISO-15390 parametric fit of Matthiä et al. [6] for
$Z = 1\ldots28$, driven by the single modulation parameter $W$ (0 = solar minimum, 130 =
strong solar maximum):

$$R_0(W) = 0.37 + 0.0003\,W^{1.45}, \quad \Delta(W) = 0.02\,W + 4.7, \quad
\Phi(R) = C_i\,\frac{\beta^{\alpha_i}}{R^{\gamma_i}}\left(\frac{R}{R+R_0}\right)^{\Delta}$$

Per-species coefficients $C_i, \gamma_i, \alpha_i$ were transcribed verbatim from the
reference implementation; none was adjusted. Rigidity is converted to energy with the
$(A/Z)(1/\beta)$ Jacobian.

The field is treated as isotropic, $\Phi = 4\pi J$, and integrated by composite Simpson
quadrature in log-energy from 10 MeV/n to 100 GeV/n:

$$D = c\sum_Z \int 4\pi J_Z(E)\,S_{\mathrm{water}}(Z,E)\,dE, \qquad
H = c\sum_Z \int 4\pi J_Z(E)\,S_{\mathrm{water}}(Z,E)\,Q(L)\,dE$$

with $c = 1.602176634\times10^{-10}$ Gy per MeV/g, $L = S\rho_{\mathrm{water}}\times 0.1$
keV/µm, and the ICRP-60 quality factor [7]: $Q = 1$ for $L < 10$; $Q = 0.32L - 2.2$ for
$10 \le L \le 100$; $Q = 300/\sqrt{L}$ for $L > 100$ keV/µm. ICRP-60 rather than ICRP-103
$w_R$ is used deliberately, to match the quantity RAD reports.

## 2.3 Shielding transport and fragmentation

The shield has the same areal density $t$ in every direction: the dose point sits at the centre
of a uniform spherical shell, and the isotropic field is transported straight-ahead along each
ray, so every ray crosses one layer of areal density $t$ ("slab" below means only this one-layer
step). Transport is performed in residual-energy space. A particle entering the layer with
energy $E_{\mathrm{in}}$ exits with

$$E_{\mathrm{out}} = R^{-1}\!\left(R(E_{\mathrm{in}}) - t\right), \qquad
\text{stopping if } R(E_{\mathrm{in}}) \le t$$

and the integrand carries the Jacobian $dE_{\mathrm{in}}/dE_{\mathrm{out}} =
S(E_{\mathrm{in}})/S(E_{\mathrm{out}})$. Multi-layer stacks chain this layer by layer from
the innermost outward; that path is exercised in this paper only at the single-layer limit,
where it is verified to reduce to the validated single-layer result.

An optional fragmentation mode adds charge-changing nuclear interactions using the
Bradt–Peters geometric cross-section [8]:

$$\sigma_{cc} = \pi r_0^2\left(A_p^{1/3} + A_t^{1/3} - b\right)^2, \quad r_0 = 1.35\ \text{fm},\ b = 0.83$$

giving a mean free path $1/\lambda = \sum_e (w_e N_A/A_e)\,\sigma(A_p, A_e)$ in g/cm², primary
survival $\exp(-t/\lambda)$, and a single-collision fragment yield distributed flat over
$Z_f = 1\ldots Z_p-1$, charge- and mass-conserving for $Z_p \ge 2$. Protons are attenuated by
the same survival factor but have no fragment yield: what a proton–nucleus interaction produces
(secondary protons, neutrons, target fragments) is exactly the field this model does not
transport, so the removed protons are counted as lost rather than replaced by an invented
product. The cross-section is energy-independent
(a fair approximation above ~200 MeV/n) and the cascade is single-generation. **Neutrons and
target fragments are not produced.** This is the deliberate boundary of the model and the
direct cause of the result in §3.2.

---

# 3. Results

All figures in this section are those of the numeric freeze `0130722` (9 October 2026; the
reproduction is unchanged at the archived tag `paper1-v1.0.1`): `npm run typecheck` clean,
`npm test` → **190/190 passing** across 9 test files, `npm run report` regenerated.
Validation numbers come from the single shared entry point `computeValidationSummary()`,
which also feeds the live user interface and the report generator; there is no second
implementation that could drift.

## 3.1 Stopping-power validation against NIST PSTAR

Model electronic stopping power was compared point-by-point against NIST PSTAR proton tables
[9] for five low-Z materials, 10 tabulated energies each from 1 to 1000 MeV.

| Material | max deviation, ≥10 MeV | max deviation, 1–1000 MeV |
|---|---|---|
| Aluminium | **1.55 %** | 4.03 % |
| Water | 0.67 % | 3.48 % |
| Polyethylene | 0.43 % | 3.45 % |
| Methane | 0.34 % | 2.66 % |
| Liquid hydrogen | **0.03 %** | 0.14 % |
| **All materials** | **1.55 %** | **4.03 %** |

The residual is structured, not random: it is largest at 1 MeV and for the highest-$Z$
material, which is exactly the signature of the omitted shell correction. Hydrogen — one
electron, negligible shell correction — is reproduced to 0.03 %. The 1–10 MeV region is
reported rather than excluded; it is below the model's 10 MeV/n integration floor and does
not enter the dose results.

High-$Z$ shield materials are **not offered**. Their PSTAR reference tables (lead, titanium) are
kept in the repository and the comparison is recomputed on every test run: the maximum
stopping-power deviation above 10 MeV is **6.19 %** for lead ($Z = 82$) and **2.50 %** for titanium
($Z = 22$), against 1.55 % for aluminium and the 2.5 % tolerance a shipped material must meet —
lead fails decisively, titanium only marginally. The deviation grows with $Z$, as expected from
the omitted shell correction. (Figures "of tens of percent" quoted in earlier project documents
are not what the code computes and are withdrawn.) No dose figure is computed for either
material; only low-$Z$ materials are offered by the model.

## 3.2 MSL/RAD cruise validation

The comparison conditions were fixed from the mission literature, not from the measurement
outcome: solar modulation $W = 47.50$, derived from the mean Oulu neutron-monitor count rate over
the averaging window of the measurement (6 December 2011 – 14 July 2012 [1]), excluding the days
of the five SEP events (23–29 January, 7–15 March and 17 May 2012 [10]), via the Matthiä
relation $W = -0.093\,N + 638.7$ ($N$ in counts/min), with the SEP-masked full-cruise mean
($W = 49.88$) as a check (unmasked: $W = 49.50$ and $51.47$, ratios 0.57×/0.74× and 0.55×/0.73×); the reported cruise modulation potential was Φ ≈ 550–800 MV [10]. Shielding: 16 g/cm² of
aluminium (the average depth seen by RAD in mixed spacecraft materials, represented here as
aluminium; most of the solid angle was below 10 g/cm², with a broad tail to ~100 g/cm² [10]).
No constant was fitted to the validation data. (An earlier version of this comparison used
$W = 30$, which is not reproduced by its own stated derivation.)

| Quantity | Model | Measured (MSL/RAD) | Ratio |
|---|---|---|---|
| Absorbed dose in water [mGy/day] | 0.264 | 0.458 ± 0.032 [10] | **0.58×** |
| Dose-equivalent [mSv/day] | 1.318 | 1.75 ± 0.30 [10] | **0.75×** |
| Mean quality factor ⟨Q⟩ | 5.00 | 3.82 ± 0.25 [1] | **1.31×** |

Varying the two independently-set conditions across their brackets
($W \in \{47.50, 49.88\}$ × $t \in \{10, 16, 20\}$ g/cm²) gives a model
dose-equivalent range of **1.21–1.48 mSv/day**, which lies below the measured 1.75 mSv/day, and
an absorbed-dose range of **0.251–0.277 mGy/day**, which does not reach the measured
0.458 mGy/day at any point in the bracket.

The structure of the disagreement is diagnostic:

**Absorbed dose is under-predicted by 0.194 mGy/day (42.4 % of the measured value).** RAD's
silicon detector recorded the charged-particle-dominated field inside the spacecraft, including
charged secondaries generated in the structure; the model transports primaries only.

**The deficit is not neutrons.** The neutral component of the same cruise was measured
separately, with other RAD detectors: 3.8 ± 1.2 µGy/day absorbed from the measured 12–436 MeV
spectrum, and 6 ± 2 µGy/day absorbed and 30 ± 10 µSv/day dose-equivalent when the spectrum is
extrapolated over 0.1–1000 MeV [11]. It is largely not part of the silicon-detector dose used
here, and even if it were, the extrapolated values would be 1.31 % of the absorbed dose
and 1.71 % of the dose-equivalent (0.83 % of the absorbed dose for the measured 3.8 µGy/day) — and only **≈3 % of the model's 0.194 mGy/day deficit**. The missing dose is therefore attributed mainly to
secondary *charged* particles and target fragments produced in the shielding, not to
neutrons. (This corrects a loose statement carried in earlier project documentation, which
described the missing dose as being carried largely by neutrons.)

**Flight data support this attribution, but not for the whole deficit.** This check was made after the
deficit was known; it is not a pre-registered test. During Artemis I, HZETRN2020, which transports
secondaries, predicted the deep-space absorbed dose in silicon blind to within 5 % of the measurements
[14]. Run for the same dates (W = 52.01), the present model gives 0.215 mGy/day of primaries behind a mean
11.3 g/cm² and 0.174 behind 49.5 g/cm², against measured 0.276 and 0.336: the measured dose rises with
shielding while the primaries' dose falls. RAD also measures in silicon, where its rate is
0.332 ± 0.023 mGy/day [10] and the model gives 0.216, a ratio of 0.65; the lower 0.58× in water also contains the
silicon-to-water conversion. Applying the Artemis-I ratios of measured or HZETRN dose to primaries at RAD's shielding
gives 0.289–0.308 mGy/day, or 63–79 % of the silicon deficit. An earlier HZETRN slab calculation [15],
read from a published plot, gives a lower share, 41–60 %. The remainder is unexplained; candidates are the
shielding distribution, the input spectrum and RAD's calibration.

**⟨Q⟩ is over-predicted by 1.31×.** Without nuclear fragmentation, heavy ions are not broken
into lower-LET fragments and no low-$Q$ secondaries dilute the field; both effects lower the
true ⟨Q⟩.

**The two errors partially cancel.** Since $H = \langle Q\rangle D$, an under-predicted $D$
multiplied by an over-predicted $\langle Q\rangle$ yields a dose-equivalent ratio (0.75×)
closer to unity than either factor. This cancellation is a property of the physics, not a design goal — and it is
the reason the dose-equivalent agreement should not be over-read.

**Shielding uncertainty does not rescue the absorbed dose.** Holding the cruise modulation
fixed ($W = 47.50$) and sweeping the shield across the plausible 10–20 g/cm² bracket, the model spans
0.277–0.257 mGy/day absorbed and 1.477–1.234 mSv/day dose-equivalent; the absorbed-dose
deficit survives at every thickness, and thinning the shield closes only a small fraction of
it. A three-bin sensitivity check that weights the RAD shielding distribution [10] (fractions
0.3/0.5/0.2 at 2.5/9/54 g/cm² of aluminium — stated in [10] for trajectories within RAD's field
of view and applied here to the full solid angle, an assumption; depths fixed before the calculation; heavy bin also
at 20 and 80 g/cm²) raises the dose-equivalent ratio to 0.81–0.88× but the absorbed-dose ratio
only to 0.59–0.61×. This is what one expects if the missing physics is particle *production*
rather than shield geometry.

Enabling the fragmentation mode at the same point moves the model as predicted and no
further: ⟨Q⟩ falls from 5.00 to **4.60** (measured 3.82), while absorbed dose falls from
0.264 to **0.221 mGy/day** — moving *away* from the measurement. About half of that drop
(50.7 %) is protons removed by nuclear interactions, whose products are counted as lost (§2.3);
the rest is heavier ions breaking into fragments that carry the same charge but less z²
($\sum Z_f^2 n_f / Z_p^2 \approx 0.65$ for iron). Neither part produces the secondary dose that
would replace what is removed. Keeping the protons instead would give D = 0.243 mGy/day,
⟨Q⟩ = 4.28 and a polyethylene advantage of 30.4 % at 20 g/cm²; the protons-removed choice is
reported, not tuned. A model fitted to RAD would not behave this way.

For context, and not as a benchmark for this model: on the *Martian surface* configuration —
a different geometry, not directly comparable — full 3-D transport codes (GEANT4, PHITS,
HZETRN/OLTARIS) predict 0.16–0.20 mGy/day tissue dose and 0.51–0.60 mSv/day dose-equivalent
against RAD-measured values of 0.21 ± 0.04 mGy/day and 0.64 ± 0.12 mSv/day [12] — i.e.
0.76–0.95× and 0.80–0.94× on their own benchmark. No verified published per-code value for
the *cruise* configuration was located, and none is estimated here to fill the gap.

## 3.3 Material ranking

At equal areal density and solar minimum, dose-equivalent increases strictly along
**H₂ < CH₄ < polyethylene < water < aluminium** at every thickness tested (5, 10, 20, 30,
40 g/cm²). The ordering is exactly the ordering by hydrogen content (⟨Z/A⟩): more electrons
per gram means more energy lost per g/cm². This monotonicity is asserted as a test, not
observed once.

| Areal density [g/cm²] | H₂ | CH₄ | PE | Water | Al | H₂ vs Al | PE vs Al |
|---|---|---|---|---|---|---|---|
| 5 | 1.788 | 2.072 | 2.134 | 2.164 | 2.282 | 21.7 % | 6.5 % |
| 10 | 1.401 | 1.715 | 1.785 | 1.820 | 1.957 | 28.4 % | 8.8 % |
| 20 | 1.007 | 1.320 | 1.393 | 1.429 | 1.576 | 36.1 % | 11.6 % |
| 30 | 0.792 | 1.087 | 1.159 | 1.193 | 1.339 | 40.9 % | 13.5 % |
| 40 | 0.653 | 0.927 | 0.996 | 1.029 | 1.170 | **44.2 %** | 14.9 % |

*(dose-equivalent, mSv/day, solar minimum W = 0, primaries only)*

The primaries-only figures understate the real advantage of hydrogen-rich shielding, because
they omit the second mechanism by which such materials help: they destroy heavy primaries
faster per unit mass. The computed Bradt–Peters iron charge-changing mean free paths are
21.8 g/cm² in aluminium, 8.4 in water, 6.8 in polyethylene, 5.1 in methane and 1.8 in liquid
hydrogen; behind 16 g/cm², 48.0 % of incident iron survives in aluminium against 9.5 % in
polyethylene. Turning fragmentation on accordingly widens polyethylene's advantage over
aluminium at 20 g/cm² from **11.6 % to 33.3 %**.

This licenses one specific claim and no more: within this model, fragmentation approximately
triples polyethylene's computed shielding advantage over aluminium at 20 g/cm². It does not
license the claim that fragmentation is the dominant reason hydrogen-rich shielding wins in
reality, because the secondary field that a real shield produces is not modelled here.

---

# 4. Propagated uncertainty and self-validation

## 4.1 Input uncertainty

The nominal relative input uncertainty of the computed dose-equivalent (each published accuracy
figure below is a mean absolute difference or an accuracy range, treated here as if it were 1σ) is propagated in quadrature
from the two dominant inputs plus the implementation's own measured deviation:

$$\varepsilon_H = \sqrt{\varepsilon_\phi^2 + \varepsilon_S^2 + \varepsilon_{\text{impl}}^2}$$

- **$\varepsilon_\phi = 20\ \%$** — GCR flux. The full-spectrum absolute relative difference between
  the DLR model and AMS-02 hydrogen data (Norbury et al. [13], Table 1: 14 % below 1.5 GeV/n, 5.3 % at
  1.5–4 GeV/n, 22 % above 4 GeV/n, 2.7 % at 4–20 GeV/n, 20 % full spectrum; helium ≤ 2.8 % in every
  range). The full-spectrum value is used because the dose integral spans the whole incident
  spectrum; it is not the largest entry (22 %). It is applied to all species. Species with
  $Z \ge 3$ are *not* constrained by that comparison and are **assumed** comparable; this is a
  stated assumption, not a measurement.
- **$\varepsilon_S = 4\ \%$** — stopping-power data. ICRU Report 49's stated accuracy in the
  high-energy region as quoted by NIST: "1 % to 2 % for elements, and 1 % to 4 % for
  compounds" [9]. The compound upper bound is taken and applied to all materials as a
  conservative choice (aluminium and hydrogen are elements).
- **$\varepsilon_{\text{impl}} = 1.55\ \%$** — this run's computed maximum PSTAR deviation
  above 10 MeV (§3.1), passed in at runtime rather than hardcoded.

Total: **20.46 %**, giving $H = 1.32 \pm 0.27$ mSv/day at the RAD point. The band is
flux-dominated; halving the implementation error would change it by less than 0.1 percentage
points.

**What this band is not.** It is an *input* uncertainty. It deliberately excludes (a) the
model-form error mainly responsible for the 0.58× absorbed-dose ratio — un-transported secondary
production is a scope limit, not an input error, and folding it into an error bar would
disguise it; and (b) the ICRP-60 $Q(L)$ relation, which is a regulatory convention with no
measurement uncertainty to propagate. The 20.5 % band therefore does **not** cover the
absorbed-dose gap, and is not offered as if it did.

## 4.2 Self-validation

Because there is no reference implementation to check against, correctness is enforced by
internal invariants, each of which is a genuine property of the physics rather than a target:

- **190 automated tests** (9 files, archived version) run on every push in CI, including a data-driven
  suite that regenerates the PSTAR comparison for every material and energy point, so adding
  a material automatically creates its own pass/fail cases.
- **Integrator convergence:** doubling node density changes the dose-equivalent by < 0.5 %
  and the range integral by < 0.1 %.
- **Reduction identities:** zero shield thickness reproduces the free-space result to < 1 %;
  a single-layer multi-layer stack reproduces the validated single-layer result to < 0.5 %;
  the fragmentation path at $t = 0$ reproduces the primaries-only free-space result.
- **Round-trip inversion:** range↔energy inversion round-trips within tolerance.
- **Physics invariants checked live in the running application:** thick shielding reduces
  dose-equivalent; dose decreases monotonically with increasing solar modulation
  ($W = 0 \to 130$); zero shield thickness reproduces the free-space result; material ordering
  H₂ < PE < Al holds; stopping power stays within the 2.5 % PSTAR tolerance. The same function
  runs in the continuous-integration test suite.
- **Directional assertions on the RAD comparison itself:** the test suite asserts that
  absorbed dose is *under*-predicted and ⟨Q⟩ is *over*-predicted. These would fail if the
  model were ever adjusted to close the gap — the discipline is enforced by the tests, not
  only by intent.

One invariant was deliberately weakened during development, and the weakening is instructive:
"shielding never increases dose" is **false**, because a thin shield slows primaries and
raises their LET and hence $Q$. The check states the true property — *thick* shielding
reduces dose-equivalent — rather than the convenient one.

---

# 5. Limitations

Every omission, the direction of its effect, and its magnitude. A row either cites a source or
states that the magnitude is not quantified in this work; no row carries a number it cannot
trace.

| Omission / approximation | Direction of effect | Magnitude | Source |
|---|---|---|---|
| Secondary charged particles and target fragments not transported | absorbed dose **under**-predicted | 0.264 vs 0.458 mGy/day = 0.58× (computed, §3.2) | this work vs Guo et al. 2015 [10] |
| Secondary neutrons not produced | dose **under**-predicted | small: 3.8 ± 1.2 µGy/day measured (12–436 MeV); 6 ± 2 µGy/day and 30 ± 10 µSv/day extrapolated to 0.1–1000 MeV ≈ 1.3 % / 1.7 % of totals; ≈2–3 % of the deficit | Köhler et al. 2015 [11] |
| Protons removed by nuclear interactions without products (fragmentation mode) | absorbed dose **under**-predicted in that mode | 50.7 % of the drop 0.264 → 0.221 mGy/day at the RAD point; keeping the protons: D 0.243 mGy/day, ⟨Q⟩ 4.28, polyethylene advantage 30.4 % instead of 33.3 % (computed) | this work (author decision: products are the untransported field) |
| No fragmentation softening of the HZE LET spectrum (primaries mode) | ⟨Q⟩ **over**-predicted | 5.00 vs 3.82 = 1.31× (computed); fragmentation mode moves it to 4.60 | this work vs Zeitlin et al. 2013 [1] |
| Shell, Barkas ($z^3$), Bloch ($z^4$) corrections omitted | stopping-power error grows toward low energy | ≤ 1.55 % above 10 MeV; ≤ 4.03 % over 1–1000 MeV (computed each CI run, §3.1) | NIST PSTAR [9]; PDG states "a few percent" for this form [2] |
| High-$Z$ shields excluded | not applicable — not offered | max stopping-power deviation ≥ 10 MeV: 6.19 % lead, 2.50 % titanium vs 1.55 % aluminium and a 2.5 % gate (recomputed every test run, `test/highZRejection.test.ts`); no dose figure computed | this work vs NIST PSTAR [9] |
| Heavy-ion stopping via $z_{\text{eff}}^2$ scaling | few-percent level at low energy/nucleon | **not quantified in this work** (subsumed in the RAD comparison) | Barkas 1963 convention [5] |
| Straight-ahead 1-D: one uniform areal density in every direction (spherical shell) | RAD sat behind an anisotropic distribution (most solid angle < 10 g/cm², tail to ~100) | at cruise modulation (W = 47.50), H over the 10–20 g/cm² bracket: 1.477–1.234 mSv/day, D: 0.277–0.257 mGy/day; three-bin check: H 0.81–0.88×, D 0.59–0.61×; the absorbed-dose deficit survives (computed) | Guo et al. 2015 shielding model [10] |
| GCR spectra for $Z \ge 3$ not constrained by the AMS comparison | sign unknown | assumed comparable to hydrogen (±20 %) — **stated assumption, not a measurement** | Norbury et al. 2018 covers H, He only [13] |
| Energy-independent fragmentation cross-section; single-generation cascade | under-fragmentation at low energy/nucleon | **not quantified in this work** | Bradt & Peters 1950 geometric form [8] |
| Constant GCR rate over a mission (no solar-cycle variation, no solar particle events) | mission totals are fixed-$W$ snapshots | direction known; magnitude scenario-dependent — **not quantified in this work** | — |
| Thin-target point dose in water (no body self-shielding) | headline dose has no phantom | depth-dose estimates at 0.007 / 0.3 / 5 g/cm² water are computed separately; full phantom out of scope | NASA/NCRP shallow–eye–deep convention |
| ICRP-60 $Q(L)$ rather than ICRP-103 $w_R$ | convention choice, not an error | not applicable — definitional; chosen to match RAD's $Q$-based reporting | ICRP-60 [7]; Zeitlin et al. 2013 [1] |
| Multi-layer stacks beyond the single-layer limit | **unvalidated** — no layered flight measurement to test against | reduces to the validated single layer at the limit (< 0.5 %, tested; 0.05 % in H and 0.13 % in D in primaries mode, exact with fragmentation) | this work |
| No range straggling, lateral scatter, or 3-D geometry | CSDA smooths the Bragg region | **not quantified in this work** | — |

---

# 6. Conclusion

A one-dimensional, primaries-only CSDA model, built entirely from cited constants and fitted
to nothing, reproduces NIST PSTAR proton stopping power to 1.55 % above 10 MeV across five
low-$Z$ materials and lands at 0.58× the measured absorbed dose, 0.75× the measured
dose-equivalent, and 1.31× the measured mean quality factor of the MSL/RAD Mars-cruise
measurement, under conditions set independently of that measurement (W = 47.50 from the
SEP-masked Oulu neutron-monitor record). The propagated input uncertainty is 20.5 %, and it explicitly does not cover the absorbed-dose shortfall.

The value of the result is in the structure of its error, not its size. Absorbed dose is
under-predicted and ⟨Q⟩ is over-predicted, in the directions and roughly the magnitudes that
the omitted physics demands; the two partially cancel in the dose-equivalent; and enabling
simplified fragmentation moves ⟨Q⟩ toward the measurement while moving absorbed dose further
away — which is what a model that produces no secondary particles must do (here a nuclear
interaction can only remove dose), and what a model fitted to the measurement would not. An independent in-cruise neutron measurement rules out neutrons as the
main carrier of the missing dose, and Artemis-I flight data indicate that secondary *charged* particles and
target fragments account for most of it, though not all. That identifies the physics to add first.

Closing most of the absorbed-dose gap requires full secondary-particle transport — HZETRN/OLTARIS
territory, deliberately outside this scope. The gap is therefore reported at full size and
left open. The claim made here is narrow and, it is argued, more useful than a larger one: a
model whose every approximation is labelled and whose disagreements are published unadjusted
can be audited by a reader in an afternoon, and its 0.58× is more informative than an
unaudited agreement of 1.00×.

**Code and data availability.** The complete source, the transcribed reference data tables, the
test suite and the continuous-integration configuration are public under the MIT Licence at
<https://github.com/izbanovj3-prog/DOSEFIELD>; the interactive dosimeter runs at
<https://izbanovj3-prog.github.io/DOSEFIELD/>. The results reported in this paper correspond to
the numeric freeze `0130722` (9 October 2026), archived unchanged as tag `paper1-v1.0.1`
(Zenodo, doi:10.5281/zenodo.23433384). The full result set is regenerated by
`npm ci && npm run typecheck && npm test && npm run report`, and every number in this paper by
`npx tsx scripts/reproduce_paper1.ts`, except the post-hoc Artemis-I comparison in §3.2, which comes from
`npx tsx evidence/free_space_check_2026-12/free_space_check.ts`; every validation figure derives
from the single shared entry point `computeValidationSummary()`, which also drives the
interactive tool, so the paper, the generated report and the application cannot diverge.

---

# References

[1] C. Zeitlin, D. M. Hassler, F. A. Cucinotta, et al., "Measurements of Energetic Particle
Radiation in Transit to Mars on the Mars Science Laboratory," *Science* **340** (6136),
1080–1084 (2013). doi:10.1126/science.1235989

[2] S. Navas et al. (Particle Data Group), "Review of Particle Physics," *Phys. Rev. D*
**110**, 030001 (2024) — §34, "Passage of Particles Through Matter," Eq. (34.5) and Eq.
(34.7).

[3] R. M. Sternheimer, M. J. Berger and S. M. Seltzer, "Density Effect for the Ionization
Loss of Charged Particles in Various Substances," *Atomic Data and Nuclear Data Tables*
**30**, 261 (1984).

[4] E. Tiesinga, P. J. Mohr, D. B. Newell and B. N. Taylor, "CODATA recommended values of the
fundamental physical constants: 2018," *Rev. Mod. Phys.* **93**, 025010 (2021).
doi:10.1103/RevModPhys.93.025010

[5] W. H. Barkas, *Nuclear Research Emulsions, Vol. 1: Techniques and Theory*, Academic
Press, New York (1963).

[6] D. Matthiä, T. Berger, A. I. Mrigakshi and G. Reitz, "A ready-to-use galactic cosmic ray
model," *Advances in Space Research* **51** (3), 329–338 (2013).
doi:10.1016/j.asr.2012.09.022

[7] ICRP, "1990 Recommendations of the International Commission on Radiological Protection,"
ICRP Publication 60, *Annals of the ICRP* **21** (1–3), Pergamon Press (1991).

[8] H. L. Bradt and B. Peters, "The Heavy Nuclei of the Primary Cosmic Radiation," *Physical
Review* **77**, 54 (1950). doi:10.1103/PhysRev.77.54

[9] *PSTAR: Stopping-Power and Range Tables for Protons*, NIST Physical Measurement
Laboratory, https://physics.nist.gov/PhysRefData/Star (accessed 16 June 2026). PSTAR
reproduces the values of ICRU Report 49, *Stopping Powers and Ranges for Protons and Alpha
Particles* (1993); NIST states the accuracy of collision stopping powers in the high-energy
region as "1 % to 2 % for elements, and 1 % to 4 % for compounds".

[10] J. Guo, C. Zeitlin, R. F. Wimmer-Schweingruber, et al., "Variations of dose rate observed
by MSL/RAD in transit to Mars," *Astronomy & Astrophysics* **577**, A58 (2015).
doi:10.1051/0004-6361/201525680

[11] J. Köhler, C. Zeitlin, B. Ehresmann, et al., "Measurements of the neutron spectrum in
transit to Mars on the Mars Science Laboratory," *Life Sciences in Space Research* **5**,
6–12 (2015). doi:10.1016/j.lssr.2015.03.001

[12] D. Matthiä, B. Ehresmann, H. Lohf, J. Köhler, C. Zeitlin, et al., "The Martian surface
radiation environment — a comparison of models and MSL/RAD measurements," *Journal of Space
Weather and Space Climate* **6**, A13 (2016). doi:10.1051/swsc/2016008

[13] J. W. Norbury, K. Whitman, K. Lee, T. C. Slaba and F. F. Badavi, "Comparison of space
radiation GCR models to recent AMS data," *Life Sciences in Space Research* **18**, 64–71
(2018).

[14] T. C. Slaba, S. Rahmanian, S. George, D. Laramore, J. W. Norbury, C. M. Werneth and C. Zeitlin,
"Validated space radiation exposure predictions from earth to mars during Artemis-I," *npj Microgravity*
**11**, 6 (2025). doi:10.1038/s41526-025-00459-y

[15] J. H. Adams Jr., Z. W. Lin, A. F. Nasser, S. Randeniya, R. K. Tripathi, J. W. Watts and P. Yepes,
"Comparison of Space Radiation Calculations from Deterministic and Monte Carlo Transport Codes," COSPAR
Scientific Assembly, Session F22, Bremen (2010). NTRS 20100033275.

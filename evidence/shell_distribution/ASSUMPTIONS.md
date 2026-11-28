# Solid-angle shielding distribution — what can be verified, and the family fixed BEFORE the run

Audit step (a). Written and committed before any number of this study was computed.

## Physics (no new approximation)

In the straight-ahead CSDA model an isotropic field reaches the dose point along independent rays,
each contributing 1/(4π) of what a uniform shell of that ray's areal density would give. So for a
distribution p(t) of areal density over the full solid angle,

    D = ∫ p(t)·D_shell(t) dt,     H = ∫ p(t)·H_shell(t) dt,     ⟨Q⟩ = H / D,

where D_shell, H_shell are `computeShieldedDose('aluminum', t, W)` (and `computeFragmentedDose` in
fragmentation mode). The headline (uniform 16 g/cm²) is the special case p = δ(t − 16).

## Data: what the sources say, verified

Searched 2026-11-28; only statements that were read are used.

- **Guo et al. 2015, A&A 577, A58**, arXiv:1503.06631, read from the HTML version
  (https://arxiv.org/html/1503.06631v1).
  - §2, about the full solid angle: "most of the solid angle was lightly shielded with a column
    density smaller than 10 g/cm2, while the rest was broadly distributed over a range of depths up
    to about 100 g/cm2". The distribution comes from "a simplified shielding model of the
    spacecraft developed at JPL", cited to Zeitlin et al. 2013.
  - §3, about trajectories "within the field of view of RAD": about 30% "from above" were lightly
    shielded (≪ 5 g cm⁻²), "the 50% fraction from below" saw 8–10 g cm⁻², and "the remaining 20%"
    ≥ 20 g cm⁻², "giving an average depth of roughly 16 g cm⁻²".
- **Not available or not verified:**
  - Zeitlin et al. 2013 (Science 340, 1080) and its supplement: the publisher refused automated
    access (HTTP 403), so not read.
  - EGU2013-12596 (Hassler et al.) and EGU2013-5859 (Zeitlin et al.) were read: neither gives a
    shielding distribution. EGU2013-12596 says only that the average shielding of MSL "is similar
    to that of the International Space Station".
  - No numerical 4π distribution (table or curve) was found in any readable source.

**Consequence:** the real distribution cannot be used. What can be done is to compute the range of
D and H over every distribution consistent with the two verified statements. That is a sensitivity
bound, not a geometry model of MSL, and it must be reported as such.

## The family (fixed now)

Reading of Guo §2 over the full 4π, two components:

- a **light** fraction f of the solid angle, uniform in t on [t_L, 10] g/cm²;
- the **heavy** rest (1 − f), uniform in t on [10, 100] g/cm².

Grid of members:

- f ∈ {0.5, 0.6, 0.7, 0.8, 0.9} ("most of the solid angle": f > 0.5, so 0.5 is the edge case);
- t_L ∈ {1, 5} g/cm² (the floor of "lightly shielded" is not stated; 1 and 5 bracket it, and 5
  echoes the "≪ 5 g cm⁻²" of §3).

That gives 10 members, each in both primaries and fragmentation modes, at the headline W = 47.4953.

Also reported, unchanged: the existing three-bin check of `scripts/reproduce_paper1.ts` (the §3
trajectory fractions applied over 4π, depths 2.5 / 9 / 54, heavy bin also 20 and 80), labelled
"field-of-view fractions applied to 4π (assumption)".

Flagged, not used to select anything: each member's mean depth, f·(t_L + 10)/2 + (1 − f)·55,
next to the "roughly 16" average of §3. That average is stated for field-of-view trajectories,
not for 4π, so it is a comparison, not a constraint.

## Numerics

D_shell(t) and H_shell(t) are evaluated on t = 0, 0.5, …, 100 g/cm² (201 engine calls per mode).
The uniform components are integrated over that grid with composite Simpson on 0.5 g/cm² steps.
Acceptance check: a member with all weight at one grid point reproduces the engine at that point
exactly. A Simpson-versus-trapezoid comparison on the same grid is reported as the quadrature error.

## Not done here

No comparison with RAD is used to choose f, t_L, or the component shapes; the ratios to the
measurement are outputs only. W and stopping-power uncertainties belong to the Monte-Carlo study
(step (c)), not to this one.

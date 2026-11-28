# Monte-Carlo input uncertainty — assumptions fixed BEFORE the first run

Written and committed before any Monte-Carlo number was computed, so that no distribution can
be chosen after seeing the result. If a distribution is changed later, the change goes in a new
commit together with the reason, and the results of this version are kept.

## Question

How wide is the dose-equivalent H (and absorbed dose D, ⟨Q⟩) at the MSL/RAD comparison point
when the inputs are sampled instead of combined in quadrature? Which input dominates?

The comparison point is the shipped headline configuration: primaries only, aluminium shell,
16 g/cm², W = 47.4953 (`computeRadComparison`).

## What this analysis does NOT do

- It does not change the reported ±20.5% band (`src/validation/uncertainty.ts`), the UI, the
  report or any headline number. It is an extra analysis. Replacing the band is an author decision.
- It does not include model-form error: the untransported secondary field (the 0.58× D gap),
  fragmentation (fragmentation mode is not sampled here), or the geometry (that is step (a)).
- It does not assign an uncertainty to ICRP-60 Q(L), which is a convention.
- It does not compare with RAD while choosing anything. The ratio to the measurement is reported
  only as an output.

## Inputs and distributions

All factors are multiplicative and centred on 1. "N(1, σ)" means a normal factor, clipped at 0.
The published numbers are mean absolute relative differences or stated accuracy ranges, not
standard deviations. **Treating each as a 1σ is an assumption**, the same one the existing
quadrature band makes, so the two are comparable.

| # | input | how it enters | distribution | source of the width |
|---|---|---|---|---|
| 1 | GCR flux, per species group | dose is linear in each species' flux (primaries mode), so H = Σ_Z f_Z·H_Z from one engine call | N(1, σ_Z) per group: H 20%; He 2.8%; Li 32%; Be 29%; B 16%; C 8.2%; N 4.2%; O 6.5%; Z ≥ 9 20% | H, He: Norbury et al. 2018 (LSSR 18, 64), Table 1 (DLR vs AMS-02; H full spectrum, He ≤ 2.8%). Li–O: Whitman et al. 2019 (LSSR 22, 76), Table 2, as transcribed in `uncertainty.ts`. Z ≥ 9: no comparison exists; 20% is an **assumption** (as in `uncertainty.ts`). |
| 2 | stopping power in tissue (water) | multiplies S_water at the scoring point (new opt-in factor, default 1) | N(1, σ_w), σ_w = √(4%² + ε_impl²) | ICRU-49 via NIST STAR (compounds 1–4%; upper bound taken) ⊕ this run's max PSTAR deviation ≥ 10 MeV, ε_impl = `computeNistStoppingSummary().maxSolidPct` |
| 3 | stopping power in the shield (Al) | scaling S_shield by k is exactly the same as scaling the areal density by k (R_k = R/k; the Jacobian ratio is unchanged), so it enters as t → k·t | N(1, σ_s), σ_s = √(4%² + ε_impl²) | 4% is the compound bound applied to an element (conservative, as in `uncertainty.ts`; elements are 1–2%) |
| 4 | solar modulation W | engine argument | uniform on [47.4953, 51.4701] | the four W values derived from the Oulu record for different averaging windows (SEP-masked / unmasked, Zeitlin window / full cruise; `data/gcr/matthia2013.ts`). The monthly series is not in the repository, so the month-to-month spread is not used. |
| 5 | shield areal density | engine argument | triangular(10, 16, 20) g/cm² | Guo et al. 2015 average ≈ 16 g/cm² and the 10–20 g/cm² bracket already used in `radComparison.ts` |

Not sampled: Bradt–Peters r₀ and b (fragmentation mode is not part of this analysis, and their
source is unconfirmed, so no honest width exists); the Matthiä W relation itself (no published
uncertainty found).

## Correlation

The correlation of the flux error between species is not known. Two scenarios, both reported, no
preferred one:

- **(A) fully correlated:** one standard-normal draw z, f_Z = 1 + σ_Z·z for every group;
- **(B) independent:** one draw per group.

Inputs 2–5 are independent of each other and of the flux.

## Sampling and reporting

- Pseudo-random generator: mulberry32, seed 20261128, fixed and printed. Same seed → same numbers.
- N = 4000 joint samples per scenario; the same physics samples (inputs 2–5) are reused for A
  and B, which differ only in the flux factors.
- Reported: mean, median, standard deviation and 2.5 / 16 / 84 / 97.5 percentiles of H, D and ⟨Q⟩;
  the relative 1σ-equivalent half-width (p84 − p16)/(2·median); the ratio H/1.75 and D/0.458 as
  outputs.
- Contribution of each input: one-at-a-time runs (only that input sampled, N = 4000 each), share
  = variance of that run / sum of the one-at-a-time variances; plus the joint variance, to show
  how far the sum is from additive.
- Comparison with the existing quadrature value ε_H = 0.2046.

## Checks that must pass before the numbers are used

1. With every width set to 0 the sampler returns the deterministic headline exactly.
2. The new tissue-stopping factor defaults to 1, and the reproduction JSON stays identical field
   by field (apart from provenance).
3. With S_water × k, D scales by exactly k.
4. Scaling the shield's stopping power by k gives the same range table as R/k.
5. With only a common 20% flux factor, σ_H/H = 0.20 within the sampling error.

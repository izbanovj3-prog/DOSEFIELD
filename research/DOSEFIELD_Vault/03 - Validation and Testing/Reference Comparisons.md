---
type: evidence
status: current
topic: comparisons
source_type: repository
last_reviewed: 2026-12-23
tags: [dosefield/validation]
---

# Reference Comparisons

| Reference | What it is | Result | What it supports | What it does not |
|---|---|---|---|---|
| [[NIST PSTAR]] | calculated tables, same mean excitation energies | ≤ 1.55 % (≥ 10 MeV), ≤ 4.03 % (1–1000 MeV) | the proton stopping power agrees with PSTAR within these limits | the dose; heavy ions; an experiment |
| [[NASA RAD]], cruise | measurement | D 0.58, H 0.75, ⟨Q⟩ 1.31 | the size of what is missing | independent validation |
| Artemis I (post hoc) | measurement, silicon | measured / model 1.29 to 1.93, growing with shielding | direction: secondaries are missing | an exact share |
| Geant4 with the same GCR model (post hoc) | calculation, silicon; an error of the common spectrum would not show | 1.61 and 1.97 times this model | same | a direct factor for RAD: that shield was probably thicker |
| AMS-02, ACE/CRIS (post hoc) | spectrum measurements; ACE/CRIS is **not fully independent**, see below | protons 0.81–0.98 of the model, helium 0.94–1.07; heavier nuclei: see below | in this check the spectrum does not explain the D gap | energies outside the instruments; other solar conditions |

**Why RAD is not an independent validation.** It is one measurement at one shield and one period. The result was known when H0 was written, H is close to 1 partly because low D and
high ⟨Q⟩ cancel, and the comparison needs a silicon-to-water factor that is not settled.

## Two measured quantities, not three

Guo et al. 2015 (§2.4) obtain RAD's dose equivalent by multiplying: H = ⟨Q⟩ × D = 3.82 × 0.458 = 1.75 mSv/day. In the model ⟨Q⟩ is defined as H/D. So the H ratio is
the product of the other two, 0.576 × 1.308 = 0.753, and the three ratios hold **two** pieces of information. Both come from one instrument on one flight. "D ratio < H ratio"
also follows by arithmetic once the ⟨Q⟩ ratio is above 1.

**Derived observation, not a project result** (vault, 23 December 2026). Guo et al. apply the silicon-to-water factor before multiplying, so another factor changes RAD's H too. With ⟨Q⟩ held at 3.82:

| Factor | 1.45 | 1.38 (used) | 1.33 | 1.30 | 1.24 | 1.22 | 1.21 |
|---|---|---|---|---|---|---|---|
| D ratio | 0.55 | 0.58 | 0.60 | 0.61 | 0.64 | 0.65 | 0.66 |
| H ratio | 0.72 | 0.75 | 0.78 | 0.80 | 0.84 | 0.85 | 0.86 |

The method of the paper supports the form of this scaling: when RAD's team lowered the factor, D and H both fell and ⟨Q⟩ stayed 3.82. `UNVERIFIED`: that ⟨Q⟩ would not change with the other factors.
The project's result stays 0.75, for factor 1.38.

## Heavy ions against ACE/CRIS

The free-space check compared 19 of the 20 species with Z ≥ 9 (F to Fe, and Ni) with ACE/CRIS, at 69–496 MeV/n depending on the species, in the cruise window without solar event days
(205 days; CRIS has data for 194 of them), W = 47.50. Cobalt was skipped by the script (fewer than 200 counts). B, C, N and O were compared too; Li and Be were not.

| Measured / model | Seven energy bands | Weighted by counts |
|---|---|---|
| Fe | 0.94–1.04 | 1.00 |
| Si | 0.89–1.00 | 0.96 |
| Mg | 1.24–1.51, model too low | 1.35 |
| Na | 0.60–0.77, model too high | 0.67 |
| P | 0.62–0.77, model too high | 0.69 |
| the other 14 | 0.71–1.22 | 0.80–1.10 |

- **Not fully independent.** The modulation of the model was fitted to ACE/CRIS **carbon** spectra of 1997–2012 (Matthiä et al. 2013), so the same instrument is on both sides.
  The 2012 window lies inside or next to those years. The species above carbon were not fitted, they follow the abundances of ISO 15390.
- **What the authors of the model report:** mean deviation 7 % for silicon and iron against ACE/CRIS, 11 % for iron against HEAO-3-C2, at the energies of those instruments. These are deviations from
  data, not an uncertainty for all species and energies.
- **Not a validation of the heavy-ion spectrum. It is post hoc, covers one solar condition, and most of the flux of these nuclei lies above the range of the instrument.
- For the dose, the check keeps each ratio constant at all energies. That is an extrapolation. Rescaled this way (with AMS-02 for H and He), D behind 16 g/cm² falls from 0.264 to 0.250 and H from 1.32 to 1.29.
- The check gives no uncertainty for Z ≥ 9. The 20 % used for the flux is still an assumption, and Mg, Na and P differ by more than that.

## History: a RAD check that was removed

Until October 2026 `test/phase4.test.ts` also required RAD's H (1.75) to lie **inside** the model's range over W and shielding (10–20 g/cm²).

| | Range of W | Model's H, mSv/day | 1.75 inside? |
|---|---|---|---|
| Old | 20–45, could not be reproduced from its stated derivation | 1.253–1.775 | yes |
| Corrected | 47.50–49.88, from the Oulu record | 1.214–1.477 | **no** |
| Monthly extremes of the cruise | 35.49–71.94 | 1.041–1.609 | no |

- **The check failed after W was corrected, and was removed after that failure.** It became a printed line with regression pins; it was not widened. The width of the W range changed as well as its position.
- Commit `899ee1d`, 9 October 2026; the comment in the test gives 27 September 2026.
- The regression pins only guard the code. They say nothing about agreement with RAD. The factor-of-2 checks on D and H were not changed.
- The removal is not evidence for the model. RAD's H is above everything in this range.

Sources: `test/phase4.test.ts`, the message of `899ee1d`, [freeze.md](../../../evidence/freeze.md). The test comment names a file `bracket_sensitivity.json` that is not in the repository. The old and
the monthly ranges were compared here with `bracketSens` in the [frozen numbers](../../../evidence/paper1_results_0130722.json); the corrected range is pinned in the test and given in METHODS §11.3.

## The gap in absorbed dose, 0.194 mGy/day

| Part (upper estimates, plain sum) | mGy/day |
|---|---|
| Neutrons | 0.006 |
| Input uncertainty | 0.063 |
| Geometry | 0.019 |
| Remainder | 0.107 = **55 %** for factor 1.38; 37–60 % for 1.21–1.45 |

- That secondary particles fill the remainder is an **inference by exclusion**; their dose is not calculated.
- H depends on geometry (ratio 0.70–0.90 over the thickness family); the D gap stays (0.55–0.62).

## Two estimates of the share of secondaries

Both are the project's own post-hoc estimates for the gap **in silicon**, 332 − 216 = 116 µGy/day. They are not shares of the 0.194 mGy/day above.

| | Artemis I | Older slab calculation |
|---|---|---|
| Result | 63, 69, 73, 79 % | 41 %; 60 % if W = 0 |
| Based on | flight measurements and HZETRN2020 for the same flight, 2022 | HZETRN, 1995 version, aluminium slab, cosmic rays of 1977 |
| How | ratio to this model at two sites, interpolated to RAD's mean (16) or median (9 g/cm²) thickness | growth of dose from 0 to 16 g/cm², divided by the same quantity in this model |
| Spread means | measured or calculated; mean or median | W 42.0 (the 1977 value) or W = 0 (sensitivity check) |
| Weak points | linear interpolation; shields are not only aluminium | read from a plot by eye, ± 3 %; its free-space dose is 19.6 cGy/yr against 11.8 here, cause unknown |
| Source | Slaba et al. 2025, Tables 1 and 3 | NASA slides, COSPAR 2010, slide 9 |

**Do not merge them** into "41–79 %" or call either one an uncertainty interval: they are different calculations. For the Artemis estimate, RAD's error alone already gives 52–98 %.
Quote both, because the older one is less favourable to the explanation by secondaries.

Originals: [deficit budget](../../../evidence/daryn/06_deficit_budget/RESULTS.md), [free-space check](../../../evidence/free_space_check_2026-12/RESULTS.md),
[thickness family](../../../evidence/shell_distribution/RESULTS.md), [METHODS.md](../../../METHODS.md) §11–§12.
Related: [[Known Limitations]], [[Claims Register]], [[Open Scientific Questions]], [[Source Registry]].

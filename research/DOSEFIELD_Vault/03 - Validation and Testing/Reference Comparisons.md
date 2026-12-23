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
| [[NIST PSTAR]] | calculated tables, same mean excitation energies | ≤ 1.55 % (≥ 10 MeV), ≤ 4.03 % (1–1000 MeV) | the stopping-power code is right | the dose is right |
| [[NASA RAD]], cruise | measurement | D 0.58, H 0.75, ⟨Q⟩ 1.31 | the size of what is missing | independent validation |
| Artemis I (post hoc) | measurement, silicon | measured / model 1.29 to 1.93, growing with shielding | direction: secondaries are missing | an exact share |
| Geant4 with the same GCR model (post hoc) | calculation, silicon | 1.61 and 1.97 times this model | same | a direct factor for RAD: that shield was probably thicker |
| AMS-02, ACE/CRIS (post hoc) | spectrum measurements | protons 0.81–0.98 of the model, helium 0.94–1.07 | the spectrum is not too low | Z above the measured range |

**Why RAD is not an independent validation.** It is one measurement at one shield and one period. The result was known when H0 was written, H is close to 1 partly because low D and
high ⟨Q⟩ cancel, and the comparison needs a silicon-to-water factor that is not settled.

## The gap in absorbed dose, 0.194 mGy/day

| Part (upper estimates, plain sum) | mGy/day |
|---|---|
| Neutrons | 0.006 |
| Input uncertainty | 0.063 |
| Geometry | 0.019 |
| Remainder | 0.107 = **55 %** for factor 1.38; 37–60 % for 1.21–1.45 |

- That secondary particles fill the remainder is an **inference by exclusion**; their dose is not calculated.
- Artemis I scaled to RAD attributes 63–79 % of the silicon gap to secondaries. These are four central estimates, not an interval; RAD's own error alone gives 52–98 %.
- H depends on geometry (ratio 0.70–0.90 over the thickness family); the D gap stays (0.55–0.62).

Originals: [deficit budget](../../../evidence/daryn/06_deficit_budget/RESULTS.md), [free-space check](../../../evidence/free_space_check_2026-12/RESULTS.md),
[thickness family](../../../evidence/shell_distribution/RESULTS.md), [METHODS.md](../../../METHODS.md) §11–§12.

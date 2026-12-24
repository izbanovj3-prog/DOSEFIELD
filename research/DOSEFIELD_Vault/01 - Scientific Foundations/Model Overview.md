---
type: concept
status: current
topic: model
source_type: repository
last_reviewed: 2026-12-23
tags: [dosefield/foundations]
---

# Model Overview

**What it calculates.** The dose from galactic cosmic rays (GCR) in deep space behind a shield: absorbed dose D (mGy/day), dose equivalent H
(mSv/day) and mean quality factor ⟨Q⟩, at a point in water. It does **not** calculate effective dose. See [[Radiation Quantities and Units]].

**What it is.** A one-dimensional deterministic model. The shield is a uniform spherical shell: every direction crosses the same areal
density. Particles go straight ahead and lose energy continuously.

## Chain of the calculation

| Step | Code | Method |
|---|---|---|
| GCR spectrum, 28 species | `data/gcr/matthia2013.ts` | parametric fit with one solar parameter W |
| Stopping power | `src/physics/stoppingPower.ts` | Bethe formula with density effect |
| Heavy ions | `src/physics/effectiveCharge.ts`, `ionStopping.ts` | effective charge |
| Slowing in the shield | `src/physics/range.ts`, `src/dose/shieldedDose.ts`, `multiLayerDose.ts` | CSDA range |
| Dose and quality factor | `src/dose/doseModel.ts`, `src/physics/qualityFactor.ts` | ICRP-60 Q(L) |
| Optional fragmentation mode | `src/physics/fragmentation.ts`, `src/dose/fragmentedDose.ts` | Bradt–Peters, one collision |

Two modes: **primaries** (default, no nuclear collisions) and **fragmentation** (simplified). Say which one a number comes from.

## Headline result (freeze `0130722`, primaries, W = 47.50, 16 g/cm² Al)

| | Model | MSL/RAD | Ratio |
|---|---|---|---|
| D, mGy/day | 0.264 | 0.458 ± 0.032 | 0.58 |
| H, mSv/day | 1.318 | 1.75 ± 0.30 | 0.75 |
| ⟨Q⟩ | 4.995 | 3.82 ± 0.25 | 1.31 |

This is one comparison, not an independent validation: [[Reference Comparisons]].

## Related

- Equations: [[Physics and Equations]] · values: [[Parameter Registry]] · simplifications: [[Model Assumptions]]
- Original: [METHODS.md](../../../METHODS.md) §1, §6, §7; [frozen numbers](../../../evidence/paper1_results_0130722.json)

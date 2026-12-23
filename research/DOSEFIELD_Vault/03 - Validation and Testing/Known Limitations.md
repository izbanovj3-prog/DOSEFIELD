---
type: concept
status: current
topic: limitations
source_type: repository
last_reviewed: 2026-12-23
tags: [dosefield/validation]
---

# Known Limitations

Short list by consequence. The full list has 12 items: [METHODS.md](../../../METHODS.md) §13; table with sizes and sources: [README.md](../../../README.md), "Limitations, structured".

| Limitation | Effect | Size |
|---|---|---|
| Secondary charged particles and target fragments are missing | D too low | ratio 0.58 to RAD |
| No break-up of heavy ions in primaries mode | ⟨Q⟩ too high | 4.995 against 3.82; 4.598 with fragmentation |
| Neutrons are missing | D too low | 6 ± 2 µGy/day extrapolated, about 3 % of the gap |
| The primaries picture weakens with thickness | direction of the H error unknown | half of H comes from nuclei that should have collided at Al 20.5, water 8.5, PE 7, CH₄ 5, H₂ 2 g/cm²; at RAD's 16 g/cm² Al already about 43 % |
| H always falls with thickness | a minimum behind aluminium, reported by full transport codes, cannot appear | not quantified here; `UNVERIFIED` until the author checks the source |
| Even shell in all directions | H uncertain | ratio 0.70–0.90 over the thickness family |
| Shell, z³ and z⁴ corrections are missing | stopping power off at low energy | ≤ 1.55 % at ≥ 10 MeV, ≤ 4.03 % at 1–1000 MeV |
| Flux for Z ≥ 9 has no comparison | unknown sign | ≈ 76 % of H at W = 0 |
| Cross sections too large on hydrogen | hydrogen-rich shields look better in fragmentation mode | formula 1.2–1.85 times measurements |
| Constant GCR, no solar particle events | mission totals are snapshots | not quantified |
| Layered shields | only the single-layer limit is compared with data | no measurement |
| Effective dose is not calculated | no statement about health limits | see [[Radiation Quantities and Units]] |

The ±20.5 % band covers **inputs only**. It does not cover missing physics.

Related: [[Model Assumptions]], [[Open Scientific Questions]].

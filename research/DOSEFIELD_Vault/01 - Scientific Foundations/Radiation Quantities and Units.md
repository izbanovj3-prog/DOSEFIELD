---
type: concept
status: current
topic: units
source_type: repository
last_reviewed: 2026-12-23
tags: [dosefield/foundations]
---

# Radiation Quantities and Units

Three different quantities. Two of them share a unit, which is why they get mixed up.

| Quantity | Unit | Meaning | In DOSEFIELD |
|---|---|---|---|
| Absorbed dose D | gray (Gy) | energy per mass | yes |
| Dose equivalent H | sievert (Sv) | D weighted by the quality factor Q(L), at a point | yes, ICRP-60 Q(L), in water |
| Effective dose E | sievert (Sv) | organ doses weighted over a whole body | **never calculated** |

**Rules**

1. Name the quantity, not only the unit.
2. Do not compare H with a limit set in effective dose. NASA's career limit of 600 mSv (NASA-STD-3001 Vol. 1 Rev. C, [V1 4030], p. 39) is
   effective dose. In this project 600 mSv is only a mark for scale. There is no conversion factor, and inventing one is not allowed.
3. The match between the model's H of 1.318 mSv/day and NASA's 1.3 mSv/day ([V1 4033], p. 44) is a coincidence: the quantities differ.
4. The estimate 0.66 ± 0.12 Sv for a round trip (Zeitlin et al. 2013) is dose equivalent.
5. The organ panel on the site gives doses at a depth in water, not organ doses. Its limits are in mGy-Eq, and RBE is not modelled.
6. State the medium. RAD measures in **silicon**; 0.458 mGy/day is 332 ± 23 µGy/day × 1.38, converted to water. See [[NASA RAD]].

Other units: energy MeV or MeV/n; stopping power MeV·cm²/g; LET keV/µm; areal density g/cm²; 1 MeV/g = 1.602176634 × 10⁻¹⁰ Gy.

`UNVERIFIED`: that RAD's published ⟨Q⟩ uses the ICRP-60 Q(L). The project assumes it. Guo et al. 2015 do not name the definition, and Zeitlin et al.
2013 was read only as an abstract by the AI.

Original: [A1 closure report](../../overnight/A1_FINAL_CLOSURE_REPORT.md) §1. Related: [[Claims Register]], [[Model Overview]].

---
type: concept
status: current
topic: assumptions
source_type: repository
last_reviewed: 2026-12-23
tags: [dosefield/foundations]
---

# Model Assumptions

Each line is a **choice**, not a measured fact. Effects and sizes: [[Known Limitations]].

| # | Assumption | Basis | Status |
|---|---|---|---|
| 1 | Same areal density in every direction (spherical shell) | simplification; RAD's real shielding is uneven (Guo et al. 2015) | tested by a family of thickness distributions |
| 2 | Particles go straight, energy loss is continuous (CSDA) | standard simplification | stated |
| 3 | Primaries mode: no nucleus is lost in collisions | simplification | known to weaken with thickness |
| 4 | Secondary neutrons and target fragments are not transported | scope limit | main declared gap |
| 5 | Shell, z³ and z⁴ corrections are left out | labelled omission | size measured against PSTAR |
| 6 | z_eff² scaling for heavy ions | Barkas 1963, book not consulted | size not measured separately |
| 7 | Mixed spacecraft materials are treated as 16 g/cm² of aluminium | Guo et al. 2015; range 10–20 | stated |
| 8 | Shield δ ≡ 0 for H₂ and CH₄; gas value of I for liquid H₂ | labelled approximation | liquid constants change H by +0.4 to +0.9 % |
| 9 | Fragmentation mode: flat yield 2/(Z_p − 1), one collision, fragments scored at the parent's exit energy | project choice | sensitivity 26–33 % instead of 33.3 % |
| 10 | Fragmentation mode: protons are removed and leave no products | **author decision, November 2026** | see [[Decision Log]] |
| 11 | Flux uncertainty of 20 % holds for all Z ≥ 3 | measured only for H and He, partly Li–O | `UNVERIFIED` for Z ≥ 9 (≈ 76 % of H at W = 0) |
| 12 | Constant GCR rate during a mission, no solar particle events | simplification | stated |
| 13 | ICRP-60 Q(L) | convention chosen to match RAD's reporting | the match itself is `UNVERIFIED` |
| 14 | RAD field-of-view weights 0.3/0.5/0.2 used for the full sphere (three-bin check only) | stretched from Guo et al. 2015 | open: `AUDIT.md`, question 13 |

**No parameter is fitted to RAD or PSTAR** (METHODS §10.3). r₀ and b of the fragmentation mode are still parameters, and their origin is not confirmed.

Originals: [METHODS.md](../../../METHODS.md) §1.2, §7, §13; [liquid constants](../../../evidence/liquid_constants_sensitivity.md);
[geometry audit](../../../evidence/geometry_audit.md); [AUDIT.md](../../../AUDIT.md).

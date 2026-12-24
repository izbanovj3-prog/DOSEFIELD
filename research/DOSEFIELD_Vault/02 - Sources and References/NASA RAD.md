---
type: source
status: author-decision-required
topic: msl-rad
source_type: primary
last_reviewed: 2026-12-23
tags: [dosefield/sources]
---

# NASA RAD

The Radiation Assessment Detector on the way to Mars (26 Nov 2011 – 6 Aug 2012). It is the **only** integral measurement the model has been compared with in water.

| Quantity | Value used | Origin | Kind of value |
|---|---|---|---|
| Dose in silicon | 332 ± 23 µGy/day | Guo et al. 2015, §2 | source-derived |
| D in water | 0.458 ± 0.032 mGy/day | same; silicon × 1.38 | source-derived |
| H | 1.75 ± 0.30 mSv/day | Guo et al. 2015, §2.4: **calculated** as ⟨Q⟩ × D | source-derived, not a separate measurement |
| ⟨Q⟩ | 3.82 ± 0.25 | Zeitlin et al. 2013, quoted by Guo et al. | source-derived, secondary |
| Average shielding | 16 g/cm² (10–20) | Guo et al. 2015, §3 | source-derived; aluminium in all directions is a project choice |
| Round trip | 0.66 ± 0.12 Sv **dose equivalent** | Zeitlin et al. 2013, abstract | source-derived |

The first paper (Zeitlin et al. 2013) gave 0.481 ± 0.080 mGy/day and 1.84 ± 0.33 mSv/day. Guo et al. re-evaluated them. Both are kept in the code comments.

## Silicon to water

The factor decides how large the gap looks. The model is 0.58 of RAD in water, but **0.65 in silicon**.

| Factor | 1.45 | 1.38 | 1.33 | 1.30 | 1.24 | 1.22 | 1.21 |
|---|---|---|---|---|---|---|---|
| Origin | derived, 0.481/0.332 | Guo et al. (used) | Schwadron et al. | Zhang et al. | George et al. | this model | Matthiä & Berger |
| Unexplained share of the gap | 60 % | 55 % | 51 % | 48 % | 41 % | 38 % | 37 % |

Which factor is right is not settled. `AUTHOR DECISION REQUIRED`: check the five published factors against the papers. See [[Author Decisions Required]], item 7.

The factor changes RAD's H as well as D, because H is ⟨Q⟩ × D: [[Reference Comparisons]].

## Limits of this source

- RAD measured primaries **and** secondaries behind uneven shielding. The model has only primaries behind an even shell.
- The spacecraft moved from 1 to about 1.5 AU. Guo et al. (§2) take a gradient of 4.5 % per AU and call their correction small, within 2 %. `UNVERIFIED`: whether 332 µGy/day already includes it.
- `UNVERIFIED`: which Q definition RAD's ⟨Q⟩ uses. Guo et al. do not name it.
- This is one comparison. It is not an independent validation: [[Reference Comparisons]]. A stricter check against RAD failed in 2026 and was removed; its history is there.

Data file: [zeitlin2013.ts](../../../data/rad/zeitlin2013.ts) (the name is historical). Evidence:
[free-space check](../../../evidence/free_space_check_2026-12/RESULTS.md), [closure report](../../overnight/A1_FINAL_CLOSURE_REPORT.md) §2.

---
type: concept
status: current
topic: validation
source_type: repository
last_reviewed: 2026-12-23
tags: [dosefield/validation]
---

# Validation Overview

Three words with three meanings. Do not swap them.

| Word | Question | In this project |
|---|---|---|
| **Verification** | Is the code doing what the equations say? | unit tests, invariants, hand-checked values, reproduction of the frozen numbers |
| **Benchmarking** | Does it agree with an accepted reference calculation? | stopping power and range against [[NIST PSTAR]] |
| **Validation** | Does it agree with independent measurements over the range where it is used? | **not achieved** |

What exists instead of validation: one comparison with [[NASA RAD]] (D 0.58, H 0.75, ⟨Q⟩ 1.31) and one post-hoc comparison with Artemis I. The project accepts H within a factor of 2;
that is a loose check, not proof of accuracy. The same limits apply to D. The three RAD ratios hold two pieces of information, because H = ⟨Q⟩ × D.
A stricter check, RAD's H inside the model's range, **failed after W was corrected and was removed**. Details: [[Reference Comparisons]].

**Passing tests do not validate the model.** They show that texts, code and frozen numbers agree.

## Predictions registered before the result

| | Prediction | Verdict | Preregistration commit |
|---|---|---|---|
| H0 | D ratio < H ratio < 1 < ⟨Q⟩ ratio | confirmed, but **post hoc**: not a prediction | — |
| П1 | material order survives in ≥ 95 % of draws | **falsified**: 82.7–85.5 % | `651e99b` |
| П2 | input errors and geometry cannot reach the measured D | confirmed: highest D 0.424 and 0.283, against 0.458 | `761f28d` |
| П3 | the same pattern on a second measurement | **no data** | `f576706` |
| 01, 05 | PSTAR statistics; repeatability | met | `4fb66fc`, `ab2d0ee` |
| 04 | Sobol indices | not refuted, but ΣSᵢ = 1.0 ± 0.1 was **not met** for independent flux (0.725) | `033cb59` |
| 06 | remainder of the D gap > 50 % | met at 55.0 %, for factor 1.38 | `8a0f526` |
| 07 | site curve in under 1 s | **refuted**: 1042 ms | `87c0a99` |

Originals: [hypotheses.md](../../../evidence/daryn/hypotheses.md), [SUMMARY.md](../../../evidence/daryn/SUMMARY.md), [prereg/](../../../prereg/). The verdicts may not be edited by hand.

Next: [[Reference Comparisons]], [[Test Evidence]], [[Claims Register]], [[Known Limitations]].

---
type: registry
status: open
topic: open-questions
source_type: repository
last_reviewed: 2026-12-23
tags: [dosefield/decisions, dosefield/open]
---

# Open Scientific Questions

**Who checked which source:** [register with statuses](../../OPEN_SCIENTIFIC_QUESTIONS_REGISTER.md). This note lists the questions about the model.

Everything that could be done without new data or an author decision was done on 23 December 2026: [completion report](../../FINAL_PROJECT_COMPLETION_REPORT.md).

| # | Question | Status | Where |
|---|---|---|---|
| Q1 | Where do r₀ = 1.35 fm and b = 0.83 come from? | `UNVERIFIED`; two sources disagree | [closure report](../../overnight/A1_FINAL_CLOSURE_REPORT.md) §2 |
| Q2 | Does the pattern appear on a second measurement (П3)? | `READY FOR REAL DATA — EXPERIMENT NOT YET EXECUTED`; blind check: `npm run validate:preflight` | [A3](../../overnight/A3_LIULIN_MO_VALIDATION.md), [addendum draft](../../overnight/A3_ADDENDUM_1_DRAFT.md), [P3 status](../../../evidence/daryn/P3_status.md), [prereg/08](../../../prereg/08_second_measurement.md) |
| Q3 | Which silicon-to-water factor is right? | open, 1.21–1.45 | [[NASA RAD]] |
| Q4 | How much dose do the secondaries give? | not calculated; needs a transport code. Two post-hoc estimates disagree, 63–79 % and 41–60 % of the silicon gap | [free-space check](../../../evidence/free_space_check_2026-12/RESULTS.md) |
| Q5 | Which Q definition does RAD report? | `UNVERIFIED` | closure report §1 |
| Q6 | How uncertain is the flux at Z ≥ 9? | ratios exist at 69–496 MeV/n for one solar condition; no uncertainty follows from them, and they are not fully independent | [[Reference Comparisons]] |
| Q7 | Iron on hydrogen: formula 914 mb, derived 623–859 mb | provisional; Webber et al. 1990 has direct values, only its abstract was read | closure report §2 |
| Q8 | How does the missing dose follow solar activity (П4)? | `BLOCKED — AUTHOR REVISION REQUIRED`: draft 3, **not preregistered**. Step 0 may not use the ACE/CRIS spectra the model was fitted to | [A4](../../overnight/A4_P4_PREREGISTRATION.md) |
| Q9 | Where does the model stop being usable? | `BLOCKED — TWO INDEPENDENT DIGITIZERS REQUIRED`: half-depths exist; the map script and a digitisation tool are ready; the map waits for a reference read by two people, who have not been found | [A2](../../overnight/A2_APPLICABILITY_THRESHOLD.md), [A5](../../overnight/A5_APPLICABILITY_MAP.md), [instruction](../../overnight/A5_INSTRUCTION_RU.md) |
| Q10 | Which range of W is honest: two averages (47.50–49.88) or monthly values (35.5–71.9)? | open | [AUDIT.md](../../../AUDIT.md), question 11 |
| Q11 | May field-of-view weights be used for the full sphere? | open | `AUDIT.md`, question 13 |

A2–A5 were written by the AI and **not independently reviewed**. The author approved the editorial changes on 23 December 2026; that does not confirm the physics.

> [!danger] П3 is blind
> Do not open, quote or guess the Liulin-MO dose, dose equivalent or ⟨Q⟩, or figures 5–6 of reference [3] of the research audit. The author has accepted the six rules as a preliminary
> basis and has not seen the values; first the author commits an addendum to `prereg/`. Only the author enters the data.

---
type: audit
status: author-decision-required
topic: a1
source_type: repository
last_reviewed: 2026-12-23
tags: [dosefield/audits]
---

# A1 Final Resolution

A1 brought the project's texts in line with its evidence. Summary of [A1_FINAL_RESOLUTION_REPORT.md](../../overnight/A1_FINAL_RESOLUTION_REPORT.md) and its continuation,
[A1_FINAL_CLOSURE_REPORT.md](../../overnight/A1_FINAL_CLOSURE_REPORT.md). Where they differ, the closure report is newer.

**Verdict: READY FOR MERGE AFTER AUTHOR DECISIONS.** It covers A1 only, not A2–A5. The same AI tool wrote A1, reviewed it and corrected it: this is not a check by an independent person.

## 1. Documentation corrections: completed

- "Validated against MSL/RAD" → "compared with", outside published files.
- 55 % of the D gap now always stands with its factor 1.38 and the range 37–60 %.
- 63–79 % is called four central estimates, with 52–98 % beside it.
- 33.3 % and 44.2 % carry their thickness, mode and W.
- 600 mSv is described as effective dose and used only as a mark for scale; two site sentences were reworded.
- Hassler & Norbury 2017 is quoted for the surface of Mars, not for the cruise.
- Commit counts are no longer used as a measure of authorship.

No physics, data, frozen number, verdict or test threshold changed.

## 2. Scientific questions: not resolved

- Origin of r₀ and b: `UNVERIFIED`.
- Iron on hydrogen, 623–859 mb: provisional.
- Which silicon-to-water factor applies.
- Dose of secondary particles: never calculated.
- Zeitlin et al. 2013 and Köhler et al. 2015 were read by the AI only as abstracts.

Full list: [[Open Scientific Questions]].

## 3. Author decisions: open

Items 1–8: [[Author Decisions Required]]. Before a merge: 1–4, 6, and in item 7 the five factors and the NASA limit.

## 4. Independent validation: missing

- One integral measurement (RAD); the second (П3) has no data.
- No person has confirmed the values taken from papers.
- No independent person has reviewed A1. A2–A5 have had no independent review of any kind.

## Outdated in the first report

Section 6 there says that `JUDGE_PREP.md` compares H with the 600 mSv limit; that was wrong. It also gives "804 passed"; the number is now 805 (one test was added later).

Chain: [reconciliation](../../overnight/A1_DOCUMENTATION_RECONCILIATION.md) → [revision](../../overnight/A1_REVISION_REPORT.md) → resolution → closure. The review
of A1 (commit `58c51e6`) is only on the local branch `review/independent-a1-audit`.

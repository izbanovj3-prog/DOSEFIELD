---
type: registry
status: author-decision-required
topic: author-decisions
source_type: repository
last_reviewed: 2026-12-23
tags: [dosefield/decisions, dosefield/author]
---

# Author Decisions Required

**Index only.** The questions, reasons and affected files are in [AUTHOR_DECISIONS_REQUIRED.md](../../../AUTHOR_DECISIONS_REQUIRED.md). Short answer form in Russian: [AUTHOR_INPUT_REQUIRED.md](../../../AUTHOR_INPUT_REQUIRED.md). Answer there; then update this table and
[[Decision Log]]. Claude must not answer, assume or fill in any of these.

| Item | Question | Before merge? | State |
|---|---|---|---|
| 1 | How many authors, and who did what? | yes | `AUTHOR DECISION REQUIRED` |
| 2 | Which grade and school year? Does "Built independently" stay? | yes | `AUTHOR DECISION REQUIRED` |
| 3 | What did the supervisor do? | yes | `AUTHOR DECISION REQUIRED` |
| 4 | What did the author do and what did the AI do (`AI_USAGE_LOG.md` §1–§3)? | yes | `AUTHOR DECISION REQUIRED` |
| 5 | Revise the SSRN title and text? | no | `AUTHOR DECISION REQUIRED` |
| 6 | Approve the public texts for a merge and a deploy? The branch itself was pushed with the author's approval on 23 December 2026 | yes | `AUTHOR DECISION REQUIRED` |
| 7 | Do the numbers match the papers? | yes: five factors and the NASA limit | `AUTHOR DECISION REQUIRED` |
| 8 | Which Daryn draft is the base? | no, but before submission | `AUTHOR DECISION REQUIRED` |
| 9 | Reword two site sentences | — | decided and done, 23 December 2026 |
| 10 | A2–A5: merge with A1? Rules for П3 and П4? Who reads the figure for A5? | the first part | `AUTHOR DECISION REQUIRED` |

## Open decisions recorded elsewhere

| Question | Where |
|---|---|
| Six open points of П3, before the data are read | [addendum draft](../../overnight/A3_ADDENDUM_1_DRAFT.md) |
| Approve, change or drop the П4 draft | [A4](../../overnight/A4_P4_PREREGISTRATION.md) |
| May the outdated comment in the frozen file `data/gcr/matthia2013.ts` be corrected? | [[Parameter Registry]] |
| Species-resolved flux uncertainty? | `src/validation/uncertainty.ts`, header |
| Fragments born along the depth; one tissue stopping power for all engines; liquid constants for H₂ and CH₄. **Each changes numbers** | [AUDIT.md](../../../AUDIT.md), questions 2–4 |

## Conflicts found while building this vault

| Conflict | Files |
|---|---|
| Contest section: "Астрономия" or section 3 "Физика. Инженерные науки" | `CONTEXT.md` against `rknp/passport_skeleton.md` |

**Closed on 23 December 2026** (commit `640e4a9` and the completion pass): the test count in the README; "no comparison exists for Z ≥ 9"; the source of the hydrogen density.

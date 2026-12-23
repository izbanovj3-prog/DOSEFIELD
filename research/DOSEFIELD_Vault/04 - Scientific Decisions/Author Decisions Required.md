---
type: registry
status: author-decision-required
topic: author-decisions
source_type: repository
last_reviewed: 2026-12-23
tags: [dosefield/decisions, dosefield/author]
---

# Author Decisions Required

**Index only.** The questions, reasons and affected files are in [AUTHOR_DECISIONS_REQUIRED.md](../../../AUTHOR_DECISIONS_REQUIRED.md). Answer there; then update this table and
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

## Open decisions recorded elsewhere

| Question | Where |
|---|---|
| Do A2–A5 go in together with A1? | [closure report](../../overnight/A1_FINAL_CLOSURE_REPORT.md) §8 |
| Six open points of П3, before the data are read | [A3](../../overnight/A3_LIULIN_MO_VALIDATION.md) |
| Approve, change or drop the П4 draft | [A4](../../overnight/A4_P4_PREREGISTRATION.md) |
| Species-resolved flux uncertainty? | `src/validation/uncertainty.ts`, header |
| Fragments born along the depth; one tissue stopping power for all engines; liquid constants for H₂ and CH₄. **Each changes numbers** | [AUDIT.md](../../../AUDIT.md), questions 2–4 |

## Conflicts found while building this vault

| Conflict | Files |
|---|---|
| Contest section: "Астрономия" or section 3 "Физика. Инженерные науки" | `CONTEXT.md` against `rknp/passport_skeleton.md` |
| Test count 806 in the README, 807 in the suite | `README.md`; see [[Test Evidence]] |
| "No comparison exists for Z ≥ 9" against the ACE/CRIS comparison in the free-space check | `METHODS.md` §13 item 7, `METHODS.ru.md`, `README.md` (GCR uncertainty), `src/validation/uncertainty.ts` header; see [[Reference Comparisons]] |
| Density of liquid hydrogen credited to NIST; the record supports PDG | `METHODS.md` §10.1, `src/physics/materials.ts` header; see [[Parameter Registry]] |

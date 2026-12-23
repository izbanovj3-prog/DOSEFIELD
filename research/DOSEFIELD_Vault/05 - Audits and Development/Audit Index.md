---
type: registry
status: current
topic: audits
source_type: repository
last_reviewed: 2026-12-23
tags: [dosefield/audits]
---

# Audit Index

## Audits and reviews

| Date | What | Result | State |
|---|---|---|---|
| 2026-10 | Freeze and code gate: [freeze](../../../evidence/freeze.md), [gate](../../../evidence/CODE_GATE.md), [geometry](../../../evidence/geometry_audit.md) | numbers frozen at `0130722` | historical |
| 2026-11 | [AUDIT.md](../../../AUDIT.md): physics, documents, tests | 47 findings; no number changed; 13 questions to the author | some questions open |
| 2026-12-05 | Contest readiness, 67.5/100 | later self-score: 70 now, 80 after the draft is transferred ([self-score](../../../rknp/daryn_selfscore.md)) | the original is outside the repository |
| 2026-12-23 | [Research audit](../../overnight/reference/DOSEFIELD_audit_ru.md) (reference copy) | source of tasks A1–A5; its Geant4 values were read off a figure by an AI, `UNVERIFIED` | historical |
| 2026-12-23 | A1 texts | [[A1 Final Resolution]] | waits for the author |
| 2026-12-23 | [A2](../../overnight/A2_APPLICABILITY_THRESHOLD.md) thickness notice | done; two errors fixed in the completion pass | not independently reviewed |
| 2026-12-23 | [A3](../../overnight/A3_LIULIN_MO_VALIDATION.md) П3 readiness | ready for real data, not run | not independently reviewed |
| 2026-12-23 | [A4](../../overnight/A4_P4_PREREGISTRATION.md) П4 | proposal, draft 3, not preregistered | not independently reviewed |
| 2026-12-23 | [A5](../../overnight/A5_APPLICABILITY_MAP.md) error map | map script and digitisation tool, no map | not independently reviewed |
| 2026-12-23 | [Finalization pass](../../overnight/FINALIZATION_REPORT.md) and [completion pass](../../FINAL_PROJECT_COMPLETION_REPORT.md) | A1–A5 finished as far as data and decisions allow | done by an AI, waits for the author |

Overview of A1–A5: [OVERNIGHT_REPORT.md](../../overnight/OVERNIGHT_REPORT.md). Some of its text is older than the A1 closure report; for A1 use the closure report.
The November audit, the research audit and A1–A5 were made by AI tools. Who wrote the contest audit is not recorded in the repository. A new audit note: [[Audit Template]].

## Development history

Only the turning points; the full history is in [CHANGELOG.md](../../../CHANGELOG.md) and [PLAN.md](../../../PLAN.md).

| Date | Event |
|---|---|
| 2026-06-17 | first public commit `bc3326c` |
| 2026-07-18 | v2.3; git history rewritten that day (`AI_USAGE_LOG.md`) |
| 2026-10-09 | numeric freeze `0130722` |
| 2026-10-17 | `paper1-v1.0.1`, Zenodo doi:10.5281/zenodo.23433384 |
| 2026-11-28 | audit merged (PR 3) |
| 2026-12-05 / 06 | preregistered analyses, new design, two languages (PR 4–6) |
| 2026-12-22 | PR 11 merged; PR 12 opened with the free-space check |
| 2026-12-23 | A1–A5, the vault, the finalization and completion passes; the last two are not pushed |

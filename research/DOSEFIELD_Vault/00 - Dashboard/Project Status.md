---
type: status
status: current
topic: project-status
source_type: repository
last_reviewed: 2026-12-23
tags: [dosefield/dashboard]
---

# Project Status

**Snapshot, 23 December 2026, UTC.** It gets old quickly. Refresh with `git status -sb`, `git log -1` and the pull request page.

| | |
|---|---|
| Main working branch | `research/overnight-audit-improvements`, contains the vault since `c22e707` |
| Pushed: `docs/obsidian-vault` | yes, at `c22e707`. It holds all 28 commits made after `954351d`: 24 earlier ones and 4 for the vault |
| Pushed: `research/overnight-audit-improvements` | yes, with the author's approval each time; the vault corrections after the integration test (`99644d7`) are included. For anything newer, see `git status -sb` |
| Local only | the finalization and completion passes, all commits after `c5035b9`, **not pushed**; pushing needs the author's approval |
| `main` | `24f3d62` (PR 11 merged) |
| Open pull requests | PR 12 (free-space check, `3c8d752`) and PR 10 (Daryn draft, `a7e6d1c`) |
| This vault | on the working branch and on `docs/obsidian-vault` (pushed, `c22e707`); **not on `main`** |
| Local review branch | `review/independent-a1-audit`, `58c51e6` |

| Part | Status |
|---|---|
| Physics and code | frozen at `0130722`, published as `paper1-v1.0.1` |
| Checks | all pass locally after the completion pass; CI on GitHub last seen passing at `d0407d3`, not run on the local commits: [[Test Evidence]] |
| A1, texts and sources | COMPLETED — AUTHOR APPROVAL REQUIRED |
| A2, thickness notice | COMPLETED — AUTHOR APPROVAL REQUIRED |
| A3, П3 | READY FOR REAL DATA; not run |
| A4, П4 | BLOCKED — AUTHOR DECISION REQUIRED; not preregistered |
| A5, error map | BLOCKED — REAL DATA REQUIRED; tools ready, no map |
| Review by a person | none yet, for any of A1–A5 |
| Public site and README | new wording is on the pushed branch; `main` and the live site keep the old wording until a merge and a deploy |
| Daryn paper | draft with empty author fields |

Full report: [FINAL_PROJECT_COMPLETION_REPORT.md](../../FINAL_PROJECT_COMPLETION_REPORT.md).

Order suggested in the [overnight report](../../overnight/OVERNIGHT_REPORT.md): PR 12, then this branch, then PR 10, which has real conflicts in the draft. Merging is the author's decision.

Next: [[Finalization Checklist]].

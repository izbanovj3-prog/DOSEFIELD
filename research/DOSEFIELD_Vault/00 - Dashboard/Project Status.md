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
| Pushed: `research/overnight-audit-improvements` | yes, up to `d0407d3`, on 23 December 2026, with the author's approval. The vault corrections made after the integration test are a later local commit, not pushed |
| `main` | `24f3d62` (PR 11 merged) |
| Open pull requests | PR 12 (free-space check, `3c8d752`) and PR 10 (Daryn draft, `a7e6d1c`) |
| This vault | on the working branch and on `docs/obsidian-vault` (pushed, `c22e707`); **not on `main`** |
| Local review branch | `review/independent-a1-audit`, `58c51e6` |

| Part | Status |
|---|---|
| Physics and code | frozen at `0130722`, published as `paper1-v1.0.1` |
| Checks | all pass at `80076c3`; CI on GitHub passed at `d0407d3`; later commits changed only the vault: [[Test Evidence]] |
| Public texts, A1 | READY FOR MERGE AFTER AUTHOR DECISIONS |
| A2–A5 | on the same branch, not independently reviewed |
| Public site and README | new wording is on the pushed branch; `main` and the live site keep the old wording until a merge and a deploy |
| П3 | waiting for data from the author |
| Daryn paper | draft with empty author fields |

Order suggested in the [overnight report](../../overnight/OVERNIGHT_REPORT.md): PR 12, then this branch, then PR 10, which has real conflicts in the draft. Merging is the author's decision.

Next: [[Finalization Checklist]].

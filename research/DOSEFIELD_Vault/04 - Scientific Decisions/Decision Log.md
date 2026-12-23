---
type: log
status: current
topic: decisions
source_type: author-entered
last_reviewed: 2026-12-23
tags: [dosefield/decisions]
---

# Decision Log

Decisions **already taken**, with the place where each is recorded. New ones are added only after the author decides; use [[Scientific Decision Template]]. Open ones:
[[Author Decisions Required]].

| Date | Decision | Recorded in |
|---|---|---|
| 2026-08-27 | The rewritten git history stays; the fact is disclosed | `AI_USAGE_LOG.md` §4 |
| 2026-09-27 | Days of the five solar events are left out of the W average | `data/gcr/matthia2013.ts` |
| 2026-10-09 | The check "RAD's H lies inside the model's range" was removed **after it failed** with the corrected W; it was not widened | commit `899ee1d`, `test/phase4.test.ts`, `evidence/freeze.md`; see [[Reference Comparisons]] |
| 2026-10-14 | W = 47.50 replaces W ≈ 30; flux uncertainty 14 % → 20 % (release date) | `CHANGELOG.md`, v1.0.0 |
| 2026-11 | Fragmentation mode: removed protons count as lost | `METHODS.md` §7, `AUDIT.md` Ф1 |
| 2026-12-05 | П1, prediction 07 and the missed part of 04 stay as failed; no new analysis | `CONTEXT.md` |
| 2026-12-05 | П3: W only from the Oulu record and event days only from the source | `CONTEXT.md`, `prereg/08` |
| 2026-12-06 | Site in Russian and English; numbers are not reformatted | `CONTEXT.md`, `ARCHITECTURE.md` §10 |
| 2026-12-23 | Two English site sentences about 600 mSv reworded | `AUTHOR_DECISIONS_REQUIRED.md` item 9 |

Standing rules, not single decisions: frozen headline numbers, no fitting, preregistration, literature data entered by a person. See [CONTEXT.md](../../../CONTEXT.md),
"Жёсткие ограничения".

The author's own reasons for the physics choices are **not recorded yet**: `AI_USAGE_LOG.md` §2 is empty. `AUTHOR DECISION REQUIRED`, item 4.

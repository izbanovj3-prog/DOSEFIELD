---
type: guide
status: unverified
topic: gsd
source_type: repository
last_reviewed: 2026-12-23
tags: [dosefield/development]
---

# GSD Workflow

> [!warning] GSD was not found
> On 23 December 2026 there was no GSD in this repository (any branch or its history), no `.planning/` folder, and no GSD skill or command in the Claude Code environment used here. It
> may be installed on the author's own computer: `UNVERIFIED`. This note describes the split of roles, not a working installation. Nothing was installed or configured.

## Who keeps what

| | GSD | This vault |
|---|---|---|
| Holds | phases, plans, tasks, progress | assumptions, sources, claims, validation status, decisions |
| Lifetime | until the phase is finished | permanent |
| Question it answers | What do we do next? | What do we know, and how well? |

The vault keeps **no task lists**. [[Finalization Checklist]] holds milestones only.

## One phase, step by step

1. **Before planning.** Read [[DOSEFIELD Home]], then [[Known Limitations]], [[Claims Register]] and [[Author Decisions Required]] for the topic. Copy the constraints of
   [CONTEXT.md](../../../CONTEXT.md) into the plan.
2. **Plan and execute in GSD.** If a step needs an author decision, stop and ask. Do not plan around it.
3. **Verify** with the commands in [[Test Evidence]].
4. **After approval**, update only the notes whose facts changed, and set `last_reviewed`.
5. **Link, do not copy.** Add the plan or report to [[Audit Index]] with a relative link.

GSD usually keeps its files in `.planning/` (`UNVERIFIED` here). From a note in this folder such a link would be `../../../.planning/<file>.md`. Add it only when the file exists.

## Planning documents that already exist

- [PLAN.md](../../../PLAN.md): history of finished stages.
- [CONTEXT.md](../../../CONTEXT.md): constraints, decisions, acceptance criteria. It wins over any plan and over this vault.
- [ARCHITECTURE.md](../../../ARCHITECTURE.md): contracts between parts of the code.

If GSD is set up later, its project files should link to these instead of repeating them. That setup needs the author's approval.

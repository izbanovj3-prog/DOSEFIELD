---
type: dashboard
status: current
topic: home
source_type: repository
last_reviewed: 2026-12-23
tags: [dosefield/dashboard]
---

# DOSEFIELD Home

**Purpose.** DOSEFIELD is an open one-dimensional model of the galactic cosmic ray dose behind a shield. It asks how much of the dose primary ions alone explain, and shows openly where that stops.

> [!important] Not finished
> The documentation is organised. The project is not complete: author decisions are open, there is no independent validation, and nothing here has been checked by a person yet.

**Snapshot, 23 December 2026.** Branch `research/overnight-audit-improvements`. Details and how to refresh: [[Project Status]].

## Start here

| Question | Note |
|---|---|
| What does the model calculate? | [[Model Overview]], [[Physics and Equations]] |
| Gy, Sv, which dose? | [[Radiation Quantities and Units]] |
| What is assumed? | [[Model Assumptions]] |
| Where does a value come from? | [[Parameter Registry]], [[Source Registry]], [[NASA RAD]], [[NIST PSTAR]], [[Bibliography Status]] |
| What may I claim? | [[Claims Register]] |
| What was tested, and what is not validated? | [[Validation Overview]], [[Test Evidence]], [[Reference Comparisons]] |
| What is wrong or missing in the model? | [[Known Limitations]], [[Open Scientific Questions]] |
| What must the author decide? | [[Author Decisions Required]]; taken: [[Decision Log]] |
| Audits and process | [[Audit Index]], [[A1 Final Resolution]], [[GSD Workflow]] |
| New note? | copy a template: [[Source Template]], [[Scientific Decision Template]], [[Experiment Template]], [[Audit Template]] |
| Competition and papers | [[Daryn Requirements]], [[Paper Status]] |
| What is left before submission? | [[Finalization Checklist]] |

## The three things to know

1. The model gives 0.58 of RAD's absorbed dose and 0.75 of its dose equivalent. The main cause is probably the missing secondary particles; their dose is not calculated.
2. П1 is falsified (the order of materials is not robust), П2 is confirmed, П3 is ready but has no data.
3. Nine author decisions are open; seven of them block a merge, items 7 and 10 only in part. Short form: [AUTHOR_INPUT_REQUIRED.md](../../../AUTHOR_INPUT_REQUIRED.md).

## Labels

- `UNVERIFIED`: no source or person has confirmed it yet.
- `AUTHOR DECISION REQUIRED`: Claude must leave it open.
- Search `tag:#dosefield/author` or `tag:#dosefield/open`; in YAML, `status` is `current`, `open`, `unverified` or `author-decision-required`.

## Links

`[[Note]]` opens inside this vault. Links that start with `../../../` or `../../overnight/` point to the original files of the repository. They work on GitHub and in a code
editor, and in Obsidian only if the whole repository is opened as the vault.

## Which text wins

Source code, frozen results and primary sources win over this vault. Then [CONTEXT.md](../../../CONTEXT.md) for rules, [METHODS.md](../../../METHODS.md) for the method,
[AUTHOR_DECISIONS_REQUIRED.md](../../../AUTHOR_DECISIONS_REQUIRED.md) for decisions. If a note disagrees, the note is wrong: correct it.

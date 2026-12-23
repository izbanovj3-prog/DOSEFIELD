# DOSEFIELD vault report

23 December 2026. Written by the AI assistant (Claude, Claude Code), which also wrote the vault. No person has checked the notes yet.
The vault organises what the repository already says. It adds no evidence and does not make the project finished or validated.

## 1. What was created

- `research/DOSEFIELD_Vault/`: 25 notes, 4 templates and a small `.gitignore` for personal Obsidian settings.
- A section «База знаний (Obsidian)» in `CLAUDE.md` (12 lines) and entry 0.12 in `AI_USAGE_LOG.md`.
- This report.

Changes from the suggested structure:

| Change | Why |
|---|---|
| Added *Parameter Registry* and *Claims Register* | parameter records and supported or uncertain claims need one place each |
| *Development History* is a section of *Audit Index* | the full history is already in `CHANGELOG.md` and `PLAN.md` |
| *Submission Checklist* is a section of *Finalization Checklist* | two lists would repeat each other |
| *Author Decisions Required* is only an index | the root file `AUTHOR_DECISIONS_REQUIRED.md` stays the place for answers |

## 2. Existing documents used

`CONTEXT.md`, `METHODS.md`, `README.md`, `AUDIT.md`, `PLAN.md`, `CHANGELOG.md`, `JOSS_READINESS.md`, `AI_USAGE_LOG.md`, `AUTHOR_DECISIONS_REQUIRED.md`; `evidence/` (freeze, geometry,
liquid constants, helium, reference check, thickness family, Monte Carlo, free-space check, `daryn/`); `prereg/`; `research/overnight/` (A1–A5 and the overnight report); `rknp/` (self-score,
passport); the Daryn and JOSS drafts; the source, data and test files named in the notes. None of them was overwritten; only `CLAUDE.md` and `AI_USAGE_LOG.md` were extended.

No paper was opened for this task.

## 3. What remains unverified

- Origin of r₀ = 1.35 fm and b = 0.83.
- W = 47.50 cannot be reproduced here: the Oulu record is missing, and the relation is known only through another code.
- Which Q definition RAD reports; the Barkas and ICRP-60 constants against the printed books.
- The flux at Z ≥ 9.
- That secondary particles fill the dose gap: an inference, not a calculation.
- All values from papers, until a person checks them.
- The official Daryn rules: not in the repository. The note has a placeholder.
- GSD: not present in the repository or in this environment.

**Conflicts found, left as they are:** the README says 806 tests, the suite has 807; the contest section is "Астрономия" in `CONTEXT.md` and section 3 "Физика. Инженерные науки" in
`rknp/passport_skeleton.md`.

## 4. Author decisions still open

Items 1–8 of [AUTHOR_DECISIONS_REQUIRED.md](../AUTHOR_DECISIONS_REQUIRED.md): authors, grade, supervisor, AI log §1–§3, SSRN, approval of public texts and push, values against the
papers, base Daryn draft. Also: whether A2–A5 go in with A1, the six points of П3, the П4 draft, a species-resolved uncertainty, `AUDIT.md` questions 2–4, the contest section. None was decided here.

## 5. How to open the vault in Obsidian

1. Get the branch `docs/obsidian-vault` onto your computer. It is not pushed yet.
2. In Obsidian choose "Open folder as vault" and select `research/DOSEFIELD_Vault`.
3. Start with `00 - Dashboard/DOSEFIELD Home.md`.
4. For the templates turn on the core plugin "Templates" and set its folder to `Templates`.

Links between notes work there. Links to the original files leave the vault folder, so open those in an editor or on GitHub. If you prefer to click them in Obsidian, open the
whole repository as the vault; it will then also index `node_modules` if that folder exists, and `.obsidian/` in the root is not ignored by git.

No community plugin is needed. *Bases*, a core plugin, could later show the notes as a table by `status`; it is not used, because search and tags are enough for 25 notes.

## 6. How Claude Code and GSD should use it

- **Claude Code:** reads the relevant notes before a scientific or text change, updates them after an approved one, and leaves `UNVERIFIED` and `AUTHOR DECISION REQUIRED` in place. Code, evidence and
  primary sources win over a note.
- **GSD:** plans and tracks the work; the vault keeps the knowledge. `GSD Workflow.md` has the steps. Its description of GSD's own files is general knowledge and was not tested.

## 7. QA results

| Check | Result |
|---|---|
| Links between notes and to repository files | 102 wikilinks and 87 file links; all targets exist (one more `[[Note]]` is an example in code) |
| File paths, commits, DOIs and arXiv numbers quoted in notes | all exist in the repository |
| Decimal numbers | all 238 occur in the repository at `80076c3`. This shows that none was invented, not that each stands in the right context; the context was read by the AI only |
| Metadata | same six fields in all 29 files |
| Empty or unlinked notes | none |
| Author fields `[АВТОР ПИШЕТ САМ]` | unchanged; the notes only mention them |
| Type check, phases 1–5, `prereg:check`, `verify:deployed`, `vite build` | pass |
| Tests | 805 passed, 2 skipped, 0 failed: same as before |
| Frozen numbers | 4358 fields, 3 differences, all in `provenance` |
| GSD | no GSD file exists, so none was changed; its function could not be tested |
| Obsidian | the application is not available here, so the vault was not opened in it |

The project checks ran on commit `1969447`; only this report was added afterwards.

## 8. Files changed

Work was done on the new local branch `docs/obsidian-vault`, made from `80076c3` in a separate worktree. The branch `research/overnight-audit-improvements` was not switched or changed.
Nothing was pushed, merged or published, and no file was deleted.

Changed: `CLAUDE.md`, `AI_USAGE_LOG.md`. Added: this report and, in `research/DOSEFIELD_Vault/`:

- `.gitignore`
- `00 - Dashboard/DOSEFIELD Home.md`
- `00 - Dashboard/Finalization Checklist.md`
- `00 - Dashboard/Project Status.md`
- `01 - Scientific Foundations/Model Assumptions.md`
- `01 - Scientific Foundations/Model Overview.md`
- `01 - Scientific Foundations/Parameter Registry.md`
- `01 - Scientific Foundations/Physics and Equations.md`
- `01 - Scientific Foundations/Radiation Quantities and Units.md`
- `02 - Sources and References/Bibliography Status.md`
- `02 - Sources and References/NASA RAD.md`
- `02 - Sources and References/NIST PSTAR.md`
- `02 - Sources and References/Source Registry.md`
- `03 - Validation and Testing/Claims Register.md`
- `03 - Validation and Testing/Known Limitations.md`
- `03 - Validation and Testing/Reference Comparisons.md`
- `03 - Validation and Testing/Test Evidence.md`
- `03 - Validation and Testing/Validation Overview.md`
- `04 - Scientific Decisions/Author Decisions Required.md`
- `04 - Scientific Decisions/Decision Log.md`
- `04 - Scientific Decisions/Open Scientific Questions.md`
- `05 - Audits and Development/A1 Final Resolution.md`
- `05 - Audits and Development/Audit Index.md`
- `05 - Audits and Development/GSD Workflow.md`
- `06 - Competition and Publication/Daryn Requirements.md`
- `06 - Competition and Publication/Paper Status.md`
- `Templates/Audit Template.md`
- `Templates/Experiment Template.md`
- `Templates/Scientific Decision Template.md`
- `Templates/Source Template.md`

# A1 — Documentation reconciliation

Scope: the seven contradictions in §2.6 of the audit (`reference/DOSEFIELD_audit_ru.md`) and the
over-strong statements in its §2.5. Baseline: `3c8d752`. No physics, data file, frozen number, test
threshold or preregistration was changed.

> **Correction, 23 December 2026.** An independent review (`review/independent-a1-audit`, `58c51e6`) found errors in this note. The text
> below is kept as written; what changed and why is in [`A1_REVISION_REPORT.md`](A1_REVISION_REPORT.md). In short:
> - "Resolved" was too strong for items 2, 2.5a, 2.5b, 2.5c and "new": several places had been missed.
> - 0.458 mGy/day is from Guo et al. 2015, not Zeitlin et al. 2013 (whose value is 0.481).
> - The 55.0 % budget is a plain sum, so "in one fixed order" does not matter; it is conditional on the silicon-to-water factor 1.38.
> - 63–79 % is a spread of four central values, not an interval.
> - The commit counts (118 and 98) are correct but do not describe who did the work.

**Status:** items 1, 2, 4, 5, 6 are resolved in the files that may be edited. Items 3 and 7 need a human
decision. Frozen and submitted materials were not touched; proposed wording for them is in the last section.

## How the numbers were checked

Recomputed on this branch with `computeShieldedDose`, `computeFragmentedDose` and `interactionMFP`:

| Quantity | Configuration | Value | Source for the reference side |
|---|---|---|---|
| D, H, ⟨Q⟩ primaries | Al 16 g/cm², W = 47.50 | 0.2638 mGy/day, 1.3177 mSv/day, 4.995 | frozen `paper1_results_0130722.json` |
| D, H, ⟨Q⟩ fragmentation | same | 0.2211 mGy/day, 1.0167 mSv/day, 4.598 | same |
| RAD deficit in D | 0.458 − 0.264 | 0.194 mGy/day | Zeitlin 2013 values already in the code |
| Neutron share of that deficit | 3.8 and 6 µGy/day | 2.0 % and 3.1 % | Köhler 2015, as cited in README and SSRN |
| Fe mean free path | Al / water / PE | 21.8 / 8.4 / 6.8 g/cm² | `src/physics/fragmentation.ts` |
| Fe interacted at 20 g/cm² | Al / PE | 60.0 % / 94.7 % | 1 − exp(−t/λ) |
| PE advantage in H | 20 g/cm², W = 0, primaries / fragmentation | 11.6 % / 33.3 % | frozen |
| Water above PE in H | 5–40 g/cm², W = 0 | 1.41–3.27 % (1.4–3.3 %) | this check |
| Full order survives | independent stopping-power errors | 82.7–85.5 % of draws | `evidence/daryn/02_ranking_robustness` |
| Secondaries' share of the RAD gap | Artemis I / older slab | 63–79 % / 41–60 % | `evidence/free_space_check_2026-12/RESULTS.md` §E |
| Unexplained rest after other causes | H1–H4 budget | 55.0 % | `evidence/daryn/06_deficit_budget` |

## Corrections made

| # | Old | New | Files | Reason |
|---|---|---|---|---|
| 1 | "secondary NEUTRONS and target fragments … carry much of the RAD dose"; "chargeless secondaries that raise the absorbed dose" | secondary *charged* particles and target fragments; neutrons are only ~2–3 % of the gap | `runPhase5.ts`, `runPhase4.ts`, `passport_skeleton.md` | contradicts Köhler 2015 as used in README, METHODS and SSRN |
| 1a | "robust, parameter-free results" | the *directions* are the result; sizes depend on Bradt–Peters constants of unconfirmed source | `runPhase5.ts` | METHODS §10.1 says the source is unconfirmed |
| 2 | PE's extra advantage comes from "lower nuclear fragmentation (fewer/lighter secondaries)" | PE breaks heavy ions *faster* per g/cm² | `runPhase3.ts`, `generateReport.ts`, `report/DOSEFIELD_report.md` | λ(Fe) is 6.8 in PE and 21.8 g/cm² in Al |
| 4 | only "remaining 55.0 %" | adds 63–79 % and 41–60 %, and says they answer a different question | `JUDGE_PREP.md`, `jury_defense_sheet.md` | the other texts give all three |
| 5 | 226 tests | count at freeze (190) kept; current count only in README | `METHODS.md`, `METHODS.ru.md`, `passport_skeleton.md`, `speech_prep.md` | one place to update |
| 6 | 1.0.1 and v2.3 without explanation | one paragraph | `README.md` | they count different things |
| 2.5a | "validated against … NASA MSL/RAD"; "independently validated at two levels" | agrees with PSTAR; *compared* with RAD, with the ratios stated | `README.md`, `METHODS.md`, `METHODS.ru.md` | D is 0.58× and outside the error |
| 2.5b | order "exactly by hydrogen content (validated)", "confirmed" | model property; "hydrogen-rich beats aluminium" is robust, PE vs water is not | `generateReport.ts`, `METHODS*.md`, `JUDGE_PREP.md`, `passport_skeleton.md`, `speech_prep.md`, `demo_stand_plan.md`, `jury_defense_sheet.md`, site label `index.val.ranking` (ru/en) | П1 is falsified |
| 2.5c | "up to 44.2 %" without thickness | "at 40 g/cm²" added | `JUDGE_PREP.md`, `jury_defense_sheet.md`, `speech_prep.md` | that thickness is where the model's H is least reliable (see A2) |
| new | "all commits have one author", "no `Co-Authored-By` trailers" | 216 commits at `3c8d752`: 118 by the author's accounts, 98 by `Claude`, all 98 with a trailer | `jury_defense_sheet.md` | was true on 28 Nov, false now; a jury can check it in a minute |

The 55.0 % and 63–79 % figures do not contradict each other. The first is what remains after upper bounds
for other causes are added in one fixed order. The second is a direct, post-hoc estimate of the
secondaries scaled from another flight. Neither is a preregistered confirmation.

**A slip of mine, found in the final review.** In `31e28af` I changed the existing "1.4–3.3 %" (PE vs water) in the jury sheet to
"1.4–3.2 %". Both are the same gap: water is 3.27 % above PE, PE is 3.16 % below water. The original matched
`evidence/daryn/SUMMARY.md` and the paper, so it was restored in a later commit.

## Needs a human decision

- **Authorship and grade (item 3).** README: one author, Grade 10. `CONTEXT.md` and the stand layout: two
  authors, plus a supervisor on the stand. Self-assessment row 2: the submitted work says 11th grade.
  Only the author knows which is right. I left every version as it was. PR #10 already puts a "fill in"
  placeholder in the README.
- **PR #10 and PR #12 (item 7).** A trial merge shows real conflicts in
  `paper/DOSEFIELD_Daryn_v_next.md` (one block) and in the `.docx` (binary). Suggested order: merge #12
  first, then merge `main` into #10, resolve the one text block by hand and rebuild the `.docx` from the
  `.md`. This branch contains #12 and adds edits to `README.md` and `rknp/speech_prep.md`, which #10 also edits.

## Proposed corrections for frozen or submitted materials (not applied)

| Material | Place | Now | Proposed |
|---|---|---|---|
| SSRN paper and abstract | title | "Validated Against NIST PSTAR and MSL/RAD" | "Validated Against NIST PSTAR and Compared With MSL/RAD" |
| SSRN paper | l. 31, §3.3 l. 308–311 | "ranks … strictly by hydrogen content", "exactly the ordering" | "in the model's central values the order follows hydrogen content; hydrogen-rich materials beat aluminium robustly, but PE and water swap within the stopping-power uncertainty (82.7–85.5 % of draws keep the full order)" |
| SSRN paper | l. 33 and table | "up to 44.2 %" | add "at 40 g/cm², primaries only" |
| SSRN paper | l. 57 | "effectively closed to independent inspection" | "require installation, access requests or substantial set-up" (Geant4 is open source) |
| Daryn draft | "Порядок материалов защиты" | «ровно в порядке содержания водорода» | «в порядке содержания водорода по центральным значениям модели; полиэтилен и вода при учёте неточности меняются местами (П1, раздел 6)» |
| Daryn draft | l. 59 | «фактически закрыты для независимой проверки» | «требуют установки, запроса доступа и подготовки» |
| Daryn draft | l. 241 | «до 44,2 % при 40 г/см²» | add «в модели только первичных частиц» |
| Daryn draft, SSRN | "no published cruise value located" | as stated | re-check against the cruise and Artemis I comparisons cited as [8], [9] in the audit; the author must open the papers first |

Whether to post a revised SSRN version is the author's decision.

## Checks

`typecheck`, `vitest` (778 passed, 2 skipped), phases 1–5, `verify:deployed`, `prereg:check`, `vite build`:
all pass. `reproduce_paper1` against the frozen file: 0 non-provenance differences. The EN site label is
pinned by `en.frozen.json`; its copy was changed in the same commit, as that test's header requires.

`check_numbers_ru.py paper/DOSEFIELD_Daryn_v_next.docx` exits 0: 443 matched, 2 matched up to sign, 19 near
misses, 7 not found. I went through all 26. None is a wrong model number: 87.6 %, 83.6 %, 0.339 and 8000
come from `evidence/uq_mc/` (the script does not index it); 82.7 % is a minimum over thickness from П1;
the rest are literature values, an equation number, test counts, grid sizes and a ratio (61.7 % = 0.2826/0.458).

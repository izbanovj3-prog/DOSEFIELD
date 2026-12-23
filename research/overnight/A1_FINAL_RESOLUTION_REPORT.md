# A1 final resolution report

23 December 2026. Written by the AI assistant (Claude, Claude Code). The same tool wrote A1, reviewed it and made these corrections, so this is
not a check by an independent person. Passing checks show that the texts agree with the code and the frozen numbers. They do not
validate the model.

> **Note added later the same day.** `A1_FINAL_CLOSURE_REPORT.md` continues this report. Two corrections to the text below: section 6 says that
> `JUDGE_PREP.md` compares H with NASA's 600 mSv limit, which is wrong (the README, the site and `rknp/` did); and Hassler & Norbury 2017, marked "N" in
> section 4, has now been read in full and does concern the Martian surface.

**Verdict on A1: READY FOR HUMAN REVIEW.** All corrections that needed no author decision are made. Merging must wait for the author
(section 11).

## 1. Branch and baseline

- Branch `research/overnight-audit-improvements`; `origin` has it at `954351d`. Nothing from the last two correction passes has been pushed.
- Baseline of the whole overnight work: `3c8d752`. Start of this pass: `544a4ce`, clean tree, with the six commits of the first correction pass present.
- The independent review is untouched: `58c51e6` on the local branch `review/independent-a1-audit`.
- **The branch is wider than A1.** It also carries A2–A5: applicability messages on the site, validation helpers, tests and draft preregistrations.
  Those were not independently reviewed, and this verdict does not cover them.

## 2. Files changed

Classes: **A** authorised text or source; **G** generated from an edited source; **F** frozen or protected; **S** submitted or published; **D** waits for the author.

| Topic | Files changed in this pass | Class |
|---|---|---|
| Checks | `research/overnight/scripts/a1_revision_checks.ts`; its `.out.txt` | A; G |
| Evidence note | `evidence/free_space_check_2026-12/RESULTS.md` | A |
| Figures | `src/report/standFigures.ts`; `figures/stand/` and `figures/stand_print/` (Fig. 8, Fig. 10, indexes) | A; G |
| Stand | `scripts/stand_layout.ts`, `rknp/stand_layout_135x125.md`, `rknp/demo_stand_plan.md`; stand PDF and preview | A, D; G |
| Main texts | `README.md`, `METHODS.md`, `METHODS.ru.md`, `JUDGE_PREP.md` | A, D |
| Report | `src/report/generateReport.ts`; `report/DOSEFIELD_report.md` | A; G |
| Site | `src/ui/i18n/en.ts`, `ru.ts`; `test/i18n/fixtures/en.frozen.json` | A |
| Defence | `rknp/jury_defense_sheet.md`, `passport_skeleton.md`, `speech_prep.md` | A |
| Daryn draft (unsubmitted) | `paper/DOSEFIELD_Daryn_v_next.md`, `paper/daryn_insert_ru.md`; the `.docx` | A, D; G |
| Records | `AI_USAGE_LOG.md`, `AUTHOR_DECISIONS_REQUIRED.md`, `SSRN_PROPOSED_CORRECTIONS.md`, `A1_REVISION_REPORT.md` (dated note), this file | A, D |

**Changed test fixture.** `en.frozen.json` pins the English site strings. Three strings changed on purpose (fragmentation footnote, RAD context, ranking
reference), so their three pinned copies changed too. No test logic, threshold or number was touched.

Class F and class S files: none changed since `3c8d752` (section 8).

## 3. Every issue and its status

| Issue | Status | What was done |
|---|---|---|
| C1 polyethylene "lower fragmentation" | Resolved | README separates interaction, fragments, secondaries and dose |
| C2 "Validated against … MSL/RAD" | Resolved | Fixed in the generator; the report now says "benchmarked" for PSTAR and "only compared" for RAD |
| C3 commit counts as authorship | Resolved | No count is used; the four-way distinction stays |
| C4 factor missing from the 55 % text | Resolved, **and corrected again** | My first pass missed two factors, 1.24 and 1.21. Every place now says 37–60 % for factors 1.21–1.45 |
| M1 63–79 % read as an interval | Resolved | "Four central estimates"; 52–98 % beside it, now also in the draft |
| M2 "fragmentation is why" | Resolved | Claim limited to the model |
| M3 33.3 % as a fact | Resolved | "Central model result"; 26–33 % is called a sensitivity range |
| M4 "indistinguishable" | Resolved | "Not resolved at the 95 % level" |
| M5 "independent supports", "proves" | Resolved | Last cases removed from the stand plan, passport and README |
| M6 site note on П1 | Resolved | Also says "primaries only" |
| M7 literature values against the papers | Done by the AI; **the author must confirm** | Section 4 |
| m1 real advantages of polyethylene | Resolved | README cites Norman et al. for neutron attenuation and smaller target fragmentation |
| m2 neutrons "2–3 %" | Resolved in README and the stand plan | "Equal in size to"; 1–6 % with the measurement error on the stand plan. The jury sheet still says 2–3 % beside the ± values |
| m3 44.2 % conditions | Resolved | Banner, speech and draft too |
| m4 source of 0.458 | Resolved | Guo et al. 2015. The draft already cited it correctly |
| m5 sampling error of 82.7–85.5 % | Resolved | About ±1.2 points, in README and METHODS |
| m6 source of r₀ and b | **Open** | Two later papers name two different originals; neither could be opened. Marked as unconfirmed in METHODS and on the site |
| Fig. 8 drawing | Resolved | The factor and the 37–60 % range are drawn inside the figure, computed from the frozen budget. Fig. 10 names the factor in row 06 |
| Stand banner 44.2 % | Resolved | "at 40 g/cm²: model calculation, primaries only, W = 0" |
| SSRN title and wording | Proposal only | `SSRN_PROPOSED_CORRECTIONS.md` |
| Daryn draft | Resolved | The four listed changes plus related lines (abstract, conclusion, prediction 06). All author plates are identical |
| Conflict with pull request 10 | Documented, not merged | `AUTHOR_DECISIONS_REQUIRED.md`, item 8 |
| Empty AI log §1–§3 | Prepared | Questions stand beside each field; no answer was filled in |
| One or two authors, grade, supervisor | Author decision | `AUTHOR_DECISIONS_REQUIRED.md`, items 1–3 |

**New finding.** `paper/paper.md` (JOSS draft) states that the author made all physics choices and reviewed every AI output. The AI log does
not support this yet, because §1–§3 are empty. I did not edit that file (item 4 of the decisions).

**What is left of the searched phrases**

| Phrase | Where it remains | Why |
|---|---|---|
| 55 % | README, `JUDGE_PREP.md`, jury sheet, evidence note, draft, insert, Fig. 8, Fig. 10, tests | Each states 1.38 or D = 0.458, or refers to a passage that does |
| 55 % without a factor | `evidence/daryn/` (06 and the summary), the A1 note, reference copy of the audit | Frozen results and history; not edited |
| 28 % | Evidence note; `site_walkthrough.md:188` | The first explains why 28 % is wrong; the second is another quantity (hydrogen at 10 g/cm²) |
| 44.2 % | README, METHODS, report, `rknp/`, draft, banner | With "40 g/cm²" |
| "Validated Against", "exactly the ordering" | SSRN files; the draft's bibliography | Published; the bibliography must quote the real title |
| "validated against NIST PSTAR" | `CONTRIBUTING.md`, `src/physics/materials.ts`, `runPhase1.ts` | A comparison with PSTAR did take place; the physics folder is protected |
| "parameter-free" | `src/physics/fragmentation.ts:62` (comment) | Protected folder. Misleading, because r₀ and b are parameters. Proposed: "no fitted parameters" |
| "mainly charged secondaries" | Site text pinned by a number-format test | A sentence above it now says that this is an inference |

## 4. Claims checked against the original papers

V = verified from the original source; S = secondary source only; R = reproduced from project code; P = provisional; N = not verified.

| Claim | Class | Where |
|---|---|---|
| RAD in silicon 332 ± 23 µGy/day; × 1.38 = 458 ± 32 µGy/day in water | V | Guo et al. 2015, arXiv:1503.06631, §2, PDF p. 2 |
| RAD's earlier water value 481 µGy/day | S | Guo et al. 2015, §2, note 2. Zeitlin et al. 2013: abstract only |
| Factor 1.45 | R | 0.481 / 0.332; not printed in a paper I opened |
| Factor 1.33 (2.33 / 1.75, with δ-ray escape) | V | Schwadron et al. 2012, doi:10.1029/2011JE003978, App. B, eq. B1, PDF p. 11 |
| Factor 1.30 | V | Zhang et al. 2020, doi:10.1126/sciadv.aaz1334, Introduction. They take it from their ref. 18 |
| Factor 1.24, ± 5 % | V | George et al. 2024, doi:10.1038/s41586-024-07927-7, Methods, PDF p. 7 |
| Factor 1.21 (calculated, charged particles, lunar surface) | V | Matthiä & Berger 2024, doi:10.1029/2024SW004095, notes of Table 3, PDF p. 12 |
| Factor 1.22 | R | Ratio of stopping powers in this model, without δ-ray escape |
| ⟨Q⟩ = 3.82 ± 0.25 | S | Quoted in Guo et al. 2015, who credit Zeitlin et al. 2013 |
| Artemis I doses in silicon, 0.276–0.336 mGy/day measured, 0.287–0.345 HZETRN | V | Slaba et al. 2025, doi:10.1038/s41526-025-00459-y, Table 3 |
| Artemis I shielding, median 8.9–40.5, mean 11.3–49.5 g/cm² | V | same, Table 1 |
| Neutrons 3.8 ± 1.2 µGy/day (12–436 MeV); 6 ± 2 (0.1–1000 MeV) | V, abstract only | Köhler et al. 2015, doi:10.1016/j.lssr.2015.03.001. The dose medium is not stated there |
| Fe cross sections at 1 GeV/n: CH₂ 1105 ± 60, Al 1870 ± 131 mb | V | arXiv:0812.0236, Table 1, p. 2 |
| Si on hydrogen 483 ± 76 mb | V | arXiv:0812.0236, Table 2, p. 3 |
| N, O, Ne, Mg on hydrogen, 224–328 mb | V | arXiv:1102.2848, Table IV, p. 10 |
| Fe on hydrogen, 623–859 mb | P | Derived here from CH₂ data and the formula for carbon |
| Iron mean free paths 6.8 (PE) and 21.8 (Al) g/cm² | R | Measured, from the CH₂ and Al data above: 7.0–8.2 and 22.3–24.0 |
| r₀ = 1.35 fm, b = 0.83 | S, **original not verified** | arXiv:physics/0611105, p. 4, cites He & Price 1994; arXiv:1401.4897, p. 8, cites Chen et al. 1994 |
| Better neutron attenuation and smaller target fragmentation in polyethylene | V | Norman et al., NTRS 20170005580, §I |
| "Factors of two are not uncommon" (Hassler & Norbury 2017) | N | Not opened. A note in pull request 10 says that it concerns the Martian surface |
| PSTAR values of the five materials typed in by the author | N | Claim in `AI_USAGE_LOG.md` §1.3; git cannot show it |

The two candidate originals exist, but only their records could be read:

- He & Price, *Z. Phys. A* 348 (1994) 105–109, doi:10.1007/bf01289597, "Nuclear and electromagnetic fragmentation of 2.25-TeV ¹⁹⁷Au nuclei" (Crossref record).
- Chen et al., *Phys. Rev. C* 49 (1994) 3200, doi:10.1103/PhysRevC.49.3200, neon to nickel on liquid hydrogen (OSTI abstract). The abstract says that the
  parameters of such models depend on energy; the constants used here do not.

## 5. Numbers reproduced

**PSTAR and RAD.** Largest deviation 1.55 % (protons, ≥ 10 MeV, five materials). D 0.264 / 0.458 mGy/day = 0.58; H 1.318 / 1.75 mSv/day = 0.75
(W = 47.50, 16 g/cm² aluminium).

**Deficit budget** (mGy/day in water). Gap 0.1942; neutrons 0.0060, inputs 0.0626, geometry 0.0188; remainder 0.1068. It is a plain sum. Water
stopping power and thickness each enter two terms, so the terms overlap in part and are meant as upper estimates.

| Factor | 1.45 | 1.38 | 1.33 | 1.30 | 1.24 | 1.22 | 1.21 |
|---|---|---|---|---|---|---|---|
| Remainder, % of its own gap | 60 | **55** | 51 | 48 | 41 | 38 | 37 |

It is under half below a factor of about 1.32. The verdict of prediction 06 stands as registered, for D = 0.458. Subtracting 27 % from 55 % to get 28 % mixes two denominators.

**Artemis I estimate.** 63, 69, 73, 79 % of the silicon gap (332 against 216 µGy/day). RAD's ±23 alone gives 52–98 %. The two lower-thickness cases (63 and 73 %)
use a thinner median shield but the gap at 16 g/cm². Errors of Artemis I and of the interpolation are not included.

**Polyethylene advantage** in H over aluminium at 20 g/cm², W = 0, same spectrum and geometry: engine 33.31 %, separate integration 33.31 %. The variant with fragments born along
the depth gives 30.84 % on both grids. Corrections give 25.9–33.3 %. The unphysical limit in which fragments that collide again vanish gives 58.6 %. This is a sensitivity range, not a confidence interval.

**Ranking.** Registered model: 1000 draws, seed 20261205, independent normal error of 4.29 % per material, W uniform in 0–130. It keeps the order in 82.7–85.5 % of draws; 100 000 new
draws give 81.1–84.9 %. At ±2 % it is 97.8–98.9 %. The normal, independent error is an assumption: real stopping-power errors are partly shared between materials. Water reached aluminium in 33 of
2 million draws and polyethylene in none. П1 stays falsified.

Script and output: `research/overnight/scripts/a1_revision_checks.ts`, `.out.txt` (about 20 s).

## 6. What stays uncertain

- The dose of the secondary particles is not calculated. That they fill the gap remains an inference.
- The remainder of the budget depends on the factor. The factors come from different detectors and radiation fields, so the literature does not single one out.
- The source of r₀ and b, and the cross section of iron on hydrogen.
- Not opened: Zeitlin et al. 2013 and Köhler et al. 2015 (full text), He & Price 1994, Chen et al. 1994, Hassler & Norbury 2017.
- README and `JUDGE_PREP.md` compare the dose-equivalent H with NASA's 600 mSv limit, which is set for effective dose. I left this as it was.

## 7. Decisions for the author

Eight items in `AUTHOR_DECISIONS_REQUIRED.md`: number of authors; grade; supervisor; AI log §1–§3; SSRN; approval of the public texts; values to check against the
papers; which version of the Daryn draft is the base.

## 8. Protected materials

`git diff 3c8d752` is empty for `src/physics`, `src/dose`, `data`, `prereg`, `evidence/daryn`, `evidence/paper1_results_0130722.json`, the three SSRN files and
`paper/DOSEFIELD_NSRI_Manuscript.docx`. No Google document was opened. Nothing was pushed, merged, deployed or published. No commit was rewritten.

## 9. Checks

Run on `61450a4`, clean tree. Only this report was added afterwards.

| Check | Result |
|---|---|
| `npm run typecheck` | pass |
| Tests, two halves in parallel | 804 passed, 2 skipped, 0 failed; same as the baseline |
| `reproduce_paper1.ts` against the frozen file | 4358 fields, 3 differences, all in `provenance` |
| Phases 1–5, `prereg:check`, `verify:deployed`, `npx vite build` | pass |
| `check_numbers_ru.py` on the DOCX | 459 matched, 2 up to sign, 29 near misses, 7 not found. The 10 extra near misses are the factors and shares added here; the seven are the same as before |
| DOCX | 35 pages, 10 figures, 8 author plates, DRAFT header; page with Fig. 8 inspected |
| Site | Changed strings shown correctly in English (1280 px) and Russian (390 px); no page errors |

The figures were drawn with fallback fonts (Liberation) in this container. Only Figs. 8 and 10 changed. The four PNG plots of the report
differ here only through fonts, so the committed ones were kept.

## 10. Commits of this pass (local)

| Commit | Content |
|---|---|
| `9f1645f` | factors 1.24 and 1.21; count of aluminium reversals; evidence note |
| `6dcd5f3` | Fig. 8, Fig. 10, stand banner |
| `f5829c6` | README, METHODS, `JUDGE_PREP.md`, report |
| `50c9f8c` | site strings |
| `bf59528` | `rknp/` texts |
| `38276d1` | Daryn draft, insert, DOCX |
| `61450a4` | author decisions, SSRN proposal, AI log |
| the next commit | this report |

First correction pass: `ea41d5d`, `8b81584`, `a90c61a`, `d9d22bb`, `2524c93`, `544a4ce`.

## 11. Verdict

**READY FOR HUMAN REVIEW.** Before a merge the author should:

1. answer items 1–4 and 6 of `AUTHOR_DECISIONS_REQUIRED.md`, and check the factors in item 7;
2. decide whether A2–A5, which share this branch and were not independently reviewed, go in together with A1.

Items 5 and 8 and the search for the original of r₀ and b can follow later, as long as the "unconfirmed" labels stay.

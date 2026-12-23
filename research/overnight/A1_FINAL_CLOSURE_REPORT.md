# A1 final closure report

23 December 2026. Written by the AI assistant (Claude, Claude Code), the same tool that wrote and reviewed A1. This is not a check by an
independent person. Passing checks show that texts, code and frozen numbers agree; they do not validate the model.

**Verdict: READY FOR MERGE AFTER AUTHOR DECISIONS** (section 8).

> **Note added after the report.** The author approved rewording the two English site sentences (decision 9). It is done, in a separate commit, with the
> numbers unchanged. The statements below about these two sentences, "nine items" and "test logic unchanged" describe the state before that: `test/ui/formatCalls.test.ts`
> now reads a list of approved rewordings and has one more test, so the suite has 805 passing tests instead of 804.

**Starting state.** Branch `research/overnight-audit-improvements`, HEAD `a0fb10f`, clean tree, 15 commits ahead of `origin`, as the previous
report said. The independent review `58c51e6` is present and unchanged.

## 1. Dose equivalent and NASA's 600 mSv limit

**Conclusion: the comparison is not directly valid.** The project's H cannot show whether a mission is above or below the limit.

**What the limit is.** NASA-STD-3001, Volume 1, Revision C (approved 15 September 2023), §4.8.2, requirement [V1 4030], page 39 of 86. Opened in this pass:

> An individual crewmember's total career effective radiation dose due to spaceflight radiation exposure shall be less than 600 mSv. This limit is
> universal for all ages and sexes.

The note below it says that this "NASA effective dose" is calculated with "the NASA Q (based on the NASA cancer model of 2012 …)" and "35-year-old female
model parameters (tissue weighting factors, phantom etc.)".

**What the project computes.**

| | NASA limit | H in this project | RAD, cruise |
|---|---|---|---|
| Quantity | effective dose | dose equivalent | dose equivalent |
| Place | organs inside a phantom | a point in water, no body | the detector |
| Organ weighting | yes | none | none |
| Quality factor | NASA Q | ICRP-60 Q(L) | the project assumes ICRP-60 Q(L); Guo et al. 2015 do not name the definition, and Zeitlin et al. 2013 was not opened |
| Secondary particles | included in principle | not transported | measured |
| Unit | mSv | mSv | mSv |

Code: `src/physics/qualityFactor.ts`, `src/dose/shieldedDose.ts:86-90`. The unit is the same, which is why the mistake is easy to make. The form of the NASA Q (it depends on
charge and speed, with separate values for solid cancer and leukaemia) is printed in Huo 2026, doi:10.1038/s41598-026-54174-z, eqs. 2–4.

**Which quantity each part of the project reports**

| Where | Quantity |
|---|---|
| D 0.264 mGy/day, ratio 0.58, deficit budget, Artemis I estimate | absorbed dose |
| H 1.318 mSv/day, ratio 0.75, ranking of materials, 33.3 % and 44.2 %, mission total on the site | dose equivalent |
| Skin, lens and BFO panel on the site | absorbed dose and dose equivalent at a depth in water; bars set absorbed mGy beside limits in mGy-Eq, labelled "RBE not modeled" |
| Effective dose | **nowhere** |

The panel's 30-day limits (250, 1000, 1500 mGy-Eq) match Table 4.8-1, page 40 of the same standard.

**Effective dose was not calculated.** It needs a phantom, organ doses, the NASA Q and the secondary particles. The model has none of them, so any conversion factor would be invented.

**Two traps to avoid.**

- Zeitlin's 0.66 ± 0.12 Sv is also dose equivalent. Moreover, its error range includes 0.60, so "exceeds" would not follow even for equal quantities.
- Requirement [V1 4033], page 44, gives 1.3 mSv/day for vehicles in free space. It is again NASA effective dose. The model's H of 1.318 is close to it by coincidence only.

**Correction made.** No number was swapped for another. The texts now say that the quantities differ and that 600 mSv is a mark for scale. No physics change is needed.

**What remains.** Two English site sentences still contain "past NASA's 600 mSv career limit" and "Exceeds NASA career limit by 17%". The project's test pins them, so a qualifier
now follows each directly. Rewording them is decision 9. The public site and the public README keep the old wording until the author approves a push and a deploy.

## 2. Sources

Status: **ORIGINAL** = the passage was read in the paper; **ABSTRACT** = only the abstract; **SECONDARY** = another paper's statement; **DERIVED** = calculated, not printed.
"Now" = opened or re-read in this pass; "earlier" = opened in the previous pass and not reopened.

| Item | Status | Exact place, value, units | Assumption or remark |
|---|---|---|---|
| NASA career limit | ORIGINAL, now | NASA-STD-3001 Vol. 1 Rev. C, p. 39, [V1 4030]: 600 mSv effective dose | |
| r₀ = 1.35 fm, b = 0.83 | SECONDARY, now | arXiv:physics/0611105, p. 4, eq. 3 (credits He & Price); arXiv:1401.4897, p. 8 (credits another reference, Chen et al.) | the two disagree on the origin. **Unconfirmed** |
| The same formula, other fits | ORIGINAL, now | Zeitlin & La Tessa 2016, doi:10.3389/fonc.2016.00065, pp. 4, 10–11 | see below |
| He & Price 1994 | not accessible | doi:10.1007/bf01289597, record only | it concerns gold nuclei. **Not checked** |
| Chen et al. 1994 | ABSTRACT, now | doi:10.1103/PhysRevC.49.3200 (OSTI 7238775): ²²Ne to ⁵⁸Ni on liquid hydrogen, 400–900 MeV/nucleon | says the parameters "display a clear energy dependence"; the project's constants do not. No iron value in the abstract |
| Iron on hydrogen, 623–859 mb | DERIVED | from CH₂ 1105 ± 60 mb per target (arXiv:0812.0236, p. 2) and a formula for carbon | **Provisional.** Directly measured values exist in Webber et al. 1990, doi:10.1103/PhysRevC.41.520 (ten energies for ⁵⁶Fe), abstract only |
| Zeitlin et al. 2013 | ABSTRACT, earlier | doi:10.1126/science.1235989: 0.66 ± 0.12 Sv dose equivalent, shortest round trip | 0.481 mGy/day and ⟨Q⟩ 3.82 ± 0.25 come through Guo et al. 2015 |
| Köhler et al. 2015 | ABSTRACT, earlier | doi:10.1016/j.lssr.2015.03.001: 3.8 ± 1.2 µGy/day and 19 ± 5 µSv/day (12–436 MeV); 6 ± 2 and 30 ± 10 (0.1–1000 MeV) | the abstract does not name the dose medium |
| Hassler & Norbury 2017 | ORIGINAL, earlier in this pass | author version, NTRS 20190025870; doi:10.1016/j.lssr.2017.06.004: "Differences of factors of two are not uncommon with some differences an order of magnitude" | data from the **surface of Mars**, 15 November 2015 – 15 January 2016 |
| Factor 1.38 | ORIGINAL (Guo), now | Guo et al. 2015, arXiv:1503.06631, §2, p. 2; used again on p. 5 | Guo credits Zeitlin et al. 2013 |
| Factor 1.45 | DERIVED | 0.481 / 0.332 | not printed in any opened paper |
| Factor 1.33 | ORIGINAL, earlier | Schwadron et al. 2012, doi:10.1029/2011JE003978, eq. B1, PDF p. 11: 2.33 / 1.75 | includes δ-ray escape |
| Factor 1.30 | ORIGINAL (as used), earlier | Zhang et al. 2020, doi:10.1126/sciadv.aaz1334, Introduction | taken there from their ref. 18, not opened |
| Factor 1.24, ± 5 % | ORIGINAL, earlier | George et al. 2024, doi:10.1038/s41586-024-07927-7, Methods, PDF p. 7 | |
| Factor 1.21 | ORIGINAL, earlier | Matthiä & Berger 2024, doi:10.1029/2024SW004095, notes of Table 3, PDF p. 12 | calculated, charged particles, lunar surface |
| Factor 1.22 | DERIVED | stopping-power ratio in this model | no δ-ray escape |

The factors are dimensionless: dose in water divided by dose in silicon. Abstracts and records were found partly through PubMed.

**What the 2016 review adds on r₀ and b.** It fits a slightly different overlap formula to measured data and finds equally good pairs at r₀ = 1.25–1.30 fm with an overlap term of 0.2–0.4. For
light targets the best pair is 1.235 fm and 0.16. An older emulsion fit in the simple form gave r₀ = 1.36 ± 0.02 fm, but "a highly variable value of b". So 1.35 fm is a normal value,
while one fixed b is an approximation. The review also says that constant cross sections do not hold well for hydrogen.

For scale, iron on hydrogen: the project's formula gives 914 mb; the review's formula with its nominal values (1.26 fm, 0.2) gives 649 mb; the derived range is 623–859 mb. The model may therefore
overstate how often iron breaks up on hydrogen. That is a reason to call the fragmentation-mode result (33.3 %) a model result with a sensitivity range. **The parameters were not changed.**

## 3. Claims that stay provisional

1. Origin of r₀ = 1.35 fm and b = 0.83. Marked in `METHODS.md` and on the site.
2. Iron on hydrogen, 623–859 mb.
3. The remainder of 37–60 % in the deficit budget: it depends on which silicon-to-water factor is right.
4. That secondary particles fill the rest of the gap: an inference, not a calculation.
5. Everything known from Zeitlin 2013 and Köhler 2015 through abstracts or other papers.
6. That every value above agrees with its paper: a person has not confirmed this yet.

## 4. Files corrected

| Files | Change |
|---|---|
| `src/ui/i18n/en.ts`, `ru.ts`, `src/ui/main.ts`, `index.html` | headline, career bar, timeline chart and text report say that the limit is in effective dose |
| `test/i18n/fixtures/en.frozen.json` | pinned copy of the English strings, changed with them as the project's rule requires. No test logic or number changed |
| `README.md` | headline "exceeds NASA's limit" replaced; workshop paragraph no longer excuses the cruise gap |
| `METHODS.md`, `METHODS.ru.md` | table of the three differences; source of the limit; "Martian surface" |
| `JUDGE_PREP.md`, `rknp/jury_defense_sheet.md` | the workshop is no longer used as an excuse; new question on 600 mSv |
| `rknp/speech_prep.md`, `passport_skeleton.md`, `site_walkthrough.md` | "one trip already exceeds the limit" removed; new site strings quoted |
| `paper/DOSEFIELD_Daryn_v_next.md`, `.docx` | the workshop concerned the surface of Mars; title of [4] filled in. It never compared the dose with 600 mSv |
| `AUTHOR_DECISIONS_REQUIRED.md`, `AI_USAGE_LOG.md`, `A1_FINAL_RESOLUTION_REPORT.md` | checklist; entry 0.11; dated note |

**Consistency search, English and Russian.** RAD "validation", 55 %, 33.3 %, 63–79 %, 44.2 %, authorship, fragmentation and ranking statements: every remaining use states its
conditions. Old wording remains only in the published SSRN files, in `evidence/daryn/` (including old screenshots and a port check that quote the former site strings) and in the
reference copy of the audit. These are history and were not edited.

## 5. Decisions the author still has to make

`AUTHOR_DECISIONS_REQUIRED.md`, nine items with a checklist: authors; grade; supervisor; AI log §1–§3; SSRN; approval of public texts; check of numbers against papers; base version of the
Daryn draft; two English site sentences. No placeholder was filled in.

## 6. Checks

Run on `8a2a238`, clean tree. Only this report was added afterwards.

| Check | Result | Against the A1 baseline |
|---|---|---|
| `npm run typecheck` | pass | same |
| Full test suite, two halves in parallel | 804 passed, 2 skipped, 0 failed | same |
| `reproduce_paper1.ts` against the frozen file | 4358 fields, 3 differences, all in `provenance` | same |
| Phases 1–5 | pass | same |
| `prereg:check` | 8 preregistrations in order, 0 addenda | same |
| `verify:deployed` | pass. It recomputes the site's numbers locally; it does not open the public site | same |
| `npx vite build` | pass | same |
| `check_numbers_ru.py` on the DOCX | 459 matched, 2 up to sign, 29 near, 7 not found | same |
| DOCX | 35 pages; author placeholders identical to `3c8d752` | same |
| Site in a browser | English 1280 px, Russian 390 and 1280 px: new strings shown, no page errors | new check |

## 7. Protected materials

`git diff 3c8d752` is empty for `src/physics`, `src/dose`, `data`, `prereg`, `evidence/daryn`, `evidence/paper1_results_0130722.json`, `DOSEFIELD_SSRN_Paper.md`,
`DOSEFIELD_SSRN_Paper.pdf`, `DOSEFIELD_SSRN_abstract.txt` and `paper/DOSEFIELD_NSRI_Manuscript.docx`. Verdicts, thresholds and test logic are unchanged. No Google document was opened. Nothing was
merged, pushed, deployed or published. No commit was rewritten. One setting outside the repository changed with the author's approval: this cloud environment may now open `www.nasa.gov`.

## 8. Verdict

**READY FOR MERGE AFTER AUTHOR DECISIONS.** No known A1 correction is left that the assistant could make alone. Before a merge:

1. answer items 1–4 and 6, and check the five published factors and the NASA limit in item 7;
2. decide whether A2–A5 go in as well. They share this branch, were not independently reviewed, and this verdict does not cover them.

Items 5, 8 and 9 can follow later.

---

# A3 READINESS

A3 tests prediction П3 against the Liulin-MO instrument on the flight to Mars. **It was not started.** No Liulin-MO value was looked up, entered or simulated in this pass.

**Ready**

- Preregistration `prereg/08_second_measurement.md`, commit `f576706`, unchanged, no addenda. Prediction: D_model / D_meas within [0.50; 0.70] **and** ⟨Q⟩_model / ⟨Q⟩_meas > 1.
- Code from the record to the verdict (`validate:benchmark`, `prereg:check`, `hypotheses`), tried earlier on invented data in a separate copy.
- Record template `data/benchmarks/TEMPLATE.ts`, monitor instructions `data/monitors/README.md`, and a draft addendum in `A3_LIULIN_MO_VALIDATION.md`.

**Missing source data**

1. Full text of Semkova et al. 2018, *Icarus* 303, 53–66.
2. Oulu neutron monitor record for exactly the measurement window.

**Format and metadata.** Only the author enters these.

| File | Needed |
|---|---|
| `data/benchmarks/tgo_liulin_2016.ts` | one object each for D (mGy/day), H (mSv/day) and Q, with `value` and `sigma`; `medium` as the paper states it |
| | `period` start and end in UTC, cruise only; `sepDays` only if the paper names them |
| | `shielding`: central value in g/cm² aluminium equivalent, material, quoted wording with the page |
| | `source`: citation, DOI, page, table or figure, `table` or `digitized` with its error |
| | `status`: `draft`, then `checked-by-author` after a second reading |
| `data/monitors/OULU_<start>_<end>.csv` | unedited 5-minute record with `Timestamp` (UTC) and `CorrectedCountRate[cts/min]`, covering at least 90 % of the days |

**To fix before П3 is run**

1. Decide the six open points: which "central" shielding value; the verdict if only ⟨Q⟩ can be tested; the role of the measurement error; which detector or period; the same solar-event days for dose and for W;
   the definition of ⟨Q⟩. The shielding choice alone moves the D ratio by 17 % between 10 and 40 g/cm².
2. Commit the approved addendum to `prereg/`.
3. If points 2, 3 or 6 are accepted, change `evaluateBenchmark` and `computeP3` to match, test on invented data, and commit **before** any real value is entered.

**To stay blinded until the addendum is committed**

- The dose, dose-equivalent and ⟨Q⟩ values of Liulin-MO, in the paper, its abstract, reviews and press releases.
- Figures 5–6 of reference [3] of the research audit (the paper used for prediction П4), as the mission rules require.
- Any model-to-measurement ratio for this flight.

The author may read the description of the instrument, shielding and dates first, best with someone else covering the results. The AI may have met the paper in training, so it should not
be asked for the values or for a guess.

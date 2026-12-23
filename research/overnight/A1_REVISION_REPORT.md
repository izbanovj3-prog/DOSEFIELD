# A1 revision report

> **Added later on 23 December 2026.** Section D missed two silicon-to-water factors from the literature: 1.24 (George et al. 2024) and
> 1.21 (Matthiä & Berger 2024). They give 41 % and 37 %. So the remainder is 37–60 % over the factors found, not 48–60 % with 38 % as a
> limit. The Daryn draft, Fig. 8 and the stand banner, listed below as open, have since been corrected. The current state is in
> `A1_FINAL_RESOLUTION_REPORT.md`. The text below is unchanged.

Text corrections after the independent review of A1 (`review/independent-a1-audit`, `58c51e6`). Branch
`research/overnight-audit-improvements`, starting from `954351d`. Local commits only: not pushed, merged or deployed.

**Result.** All four mandatory corrections are made in the files that may be edited. All the additional findings were
confirmed, some with changed numbers. No model number, physics file, data file, preregistration or submitted text changed.

The same AI tool wrote A1, the review and these corrections. This is not a check by an independent person.

Numbers below come from `research/overnight/scripts/a1_revision_checks.ts` (output next to it) unless a source is named.
Every part of that script first reproduces the published value and stops if it cannot.

## 1. Mandatory corrections

### A. Polyethylene and fragmentation (README): confirmed, corrected

- **Was:** polyethylene has "lower nuclear fragmentation"; shields rank "exactly by hydrogen content"; "two robust,
  parameter-free results"; "fragmentation is *why* hydrogen-rich shielding wins".
- **Evidence:** iron interacts sooner in polyethylene, not later: mean free path 6.8 against 21.8 g/cm², or 95 % against
  60 % of iron nuclei within 20 g/cm². Measured values are close (7.0–8.2 and 22.3–24.0 g/cm², arXiv:0812.0236).
- **Now:** the README keeps apart interaction probability (calculated), fragments produced (assumed), secondaries made in the
  shield (not modelled) and dose. It says that the interaction probability alone does not give the dose of the secondary field. The order is
  given as a property of the model's central values, with polyethylene against water unresolved.
- **Also changed:** `METHODS.md`, `METHODS.ru.md`, report §3 and §5, printed notes in `runPhase3.ts`.

### B. "Validated against … NASA MSL/RAD": confirmed, corrected at the source

- **Generator:** `src/report/generateReport.ts`; `report/DOSEFIELD_report.md` was regenerated from it.
- **Now:** stopping power is validated against NIST PSTAR (within 1.55 % at ≥ 10 MeV); the dose is only compared with RAD, at
  0.58× in absorbed dose and 0.75× in dose-equivalent, and this is "not an independent validation". The report also
  says that PSTAR is itself calculated with the same mean excitation energies, so it is a benchmark and not an experiment.
- **Also changed:** the §4 title, and "match well-established free-space values" (§2), which had no literature benchmark behind it.
- **Plots:** the four PNG files come out differently here only because this machine has other fonts. The committed ones were kept.

### C. Authorship and AI: confirmed, corrected; the split cannot be established

- **What git shows at `3c8d752`:** 216 commits: 118 signed by the author's accounts (9 of them merges on the GitHub website), 98 by `Claude`.
- **Why the counts mislead:** `AI_USAGE_LOG.md` §0.1 and §0.2 list at least 24 AI-made or AI-assisted commits under the author's signature without
  a trailer, and the history was rewritten on 18 July 2026.
- **Now:** the counts are gone from the jury answer and no other statistic replaces them. The jury sheet, `JUDGE_PREP.md` and
  README keep four things apart: what the author decided and can explain; what was done with the assistant; what the
  assistant wrote and the author checked; and the human author's responsibility for the scientific claims. They say
  that the exact split cannot be established.
- **Second problem found:** README said the author's own decisions "are recorded" in the log. Sections 1–2 of the log are still
  empty, so README now says they are to be filled in by the author.

### D. The 55.0 % remainder: confirmed as conditional; neither 55 % nor 28 % is unconditional

Rebuilt budget (mGy/day): gap 0.1942; neutrons 0.0060, inputs 0.0626, geometry 0.0188; remainder 0.1068 = 55.0 %.

| Question | Answer |
|---|---|
| Where does the silicon-to-water factor come from? | RAD measures in silicon (332 ± 23 µGy/day). Guo et al. 2015 multiply by 1.38 to get 0.458 in water. |
| Measured, modelled or assumed? | A calculated, approximate conversion. The RAD team changed it after 2013, which moved D from 0.481 to 0.458. |
| Does it overlap other terms? | Partly. The stopping power of water is varied in "inputs" and also sets the limiting factor 1.22. Thickness is in both "inputs" and "geometry". |
| Is the order fixed? | It does not matter: the budget is a plain sum. A1's "in one fixed order" was irrelevant. |
| Can the terms be combined? | As upper bounds, yes. Multiplying inputs and geometry instead of adding gives 52.7 %. |
| Does it give about 28 %? | Only with the limiting factor 1.22 *and* the old gap as denominator. At 1.22 the gap itself shrinks, and the share is 38 %. |

| Factor | RAD D in water | Gap | Remainder | Share of that gap |
|---|---|---|---|---|
| 1.45 (Zeitlin 2013) | 0.481 | 0.217 | 0.130 | 60 % |
| 1.38 (Guo 2015, used here) | 0.458 | 0.194 | 0.107 | 55 % |
| 1.33 (CRaTER) | 0.442 | 0.178 | 0.090 | 51 % |
| 1.30 (LND) | 0.432 | 0.168 | 0.080 | 48 % |
| 1.22 (limit: this model, no δ-ray escape) | 0.405 | 0.141 | 0.054 | 38 % |

- **Now:** the texts give 55.0 % with its factor, 48–55 % for factors 1.30–1.38 and 38 % at the limit, and say that the remainder is not
  uniquely determined.
- **Preregistered verdict 06 stands** for D = 0.458 as registered. Below a factor of about 1.32 the remainder would be under half.
- **Changed in:** README, `JUDGE_PREP.md`, jury sheet, evidence note (new section F), caption of Fig. 8.

## 2. Additional findings

| Finding | Confirmed? | Correction | Files |
|---|---|---|---|
| 63–79 % is not an interval | Yes. Four central values: 63, 69, 73, 79 %. RAD's ±23 µGy/day alone gives 52–98 %; other errors are not included. | Called a spread of central values, with 52–98 % beside it | README, METHODS (both), `JUDGE_PREP.md`, jury sheet, evidence note |
| 33.3 % depends on the cross sections | Yes. The formula is 1.22–1.85 times the hydrogen cross sections measured with N, O, Ne, Mg, Si. See the table below. | Called the central output of the mode, not a validated value; 26–33 % given as a sensitivity range | README, METHODS (both), report, jury, passport, speech, stand |
| 82.7–85.5 % is conditional | Yes. Same draws: ±2 % gives 97.8–98.9 %. | Condition added; "not the probability that the order is right". П1 stays falsified. | README, METHODS (both), jury, speech, stand, site text |
| Stand plan: authorship overstated | Yes. "The list was compiled by the author himself" cannot be supported: some rows came from AI sessions (§0.1, §0.2). My review had listed other stand-plan problems and missed this one. | Now "the work itself names its omissions", with a warning not to claim sole compilation | stand plan |
| Stand plan: 0.75× "proves" agreement; polyethylene and water "indistinguishable" | Yes | "Close to the measurement; one comparison, two errors partly cancel"; "not resolved at the 95 % level" | stand plan |
| "Two independent supports" | Yes | "Two different checks", with what each one shows | passport, jury, speech, stand, METHODS (both), AI log |
| "Neutrons are small, so charged secondaries close the gap" | Yes, it does not follow | "Probably mainly"; their contribution is not computed here | jury, passport, speech, stand, README |
| 44.2 % without its conditions | Yes | "At 40 g/cm², primaries only" | report, METHODS (both), jury, passport, stand, walkthrough |
| A1 credited 0.458 to Zeitlin 2013 | Yes. It is Guo et al. 2015. | Dated correction at the top of the A1 note; its text is kept | A1 note |

**Sensitivity of the 33.3 % polyethylene advantage** (20 g/cm², W = 0):

| Change | Advantage |
|---|---|
| As shipped | 33.3 % |
| Other published constants for the formula | 31.5–32.9 % |
| Hydrogen cross sections corrected to data | 31.3 % |
| Fragments start where the parent broke up | 30.8 % |
| Protons kept | 30.4 % |
| Corrected cross sections and fragments along the path | 28.6–29.0 % |
| Those two and protons kept | 25.9–26.3 % |

This is not a bound. Fragments that collide again are not modelled; the extreme case, where they vanish, gives 58.6 %. So
that omission pushes the number up. "Polyethylene beats aluminium" held in every case tried.

**Errors in my review.** Its rows 30.0, 27.5 and 25.3 % carried a numerical error of 1–2 points, because the integration
over incident energy converged badly. The values above replace them. The new integration reproduces the engine (33.31 %)
and does not change when the grid is doubled. The review file itself was left as it was.

## 3. Still uncertain

- The size of the secondary dose, and so the cause of the gap. It needs a transport calculation or more data.
- The source of the constants r₀ = 1.35 fm, b = 0.83. arXiv:physics/0611105 uses the same pair and cites He & Price, *Z. Phys. A*
  **348** (1994) 105. I have not opened that paper.
- The iron-on-hydrogen cross section. It is derived from CH₂ data with the formula for carbon; the ratio is 1.06 at 1 GeV/n and 1.46 at 0.3–0.4 GeV/n.

## 4. Decisions for the author

1. **Authorship:** one author or two, Grade 10 or 11, how the supervisor is credited. README and the stand layout disagree; I left both.
2. **AI log:** fill in §1–§3, and confirm the README disclosure, which is still marked as a draft.
3. **Check against the papers:** the hydrogen cross sections (arXiv:1102.2848, Table IV; arXiv:0812.0236, Tables 1–2), the factors
   1.30, 1.33, 1.38 and 1.45, and the Artemis I values. The AI entered all of them.
4. **Stand:** the drawing of Fig. 8 shows 55.0 % without the factor; only its caption was changed. The stand banner shows 44.2 % without conditions.
5. **SSRN paper:** its title still says "Validated Against NIST PSTAR and MSL/RAD". A revised version is your decision.
6. **Daryn draft** (`paper/DOSEFIELD_Daryn_v_next.md`): not edited, because pull request 10 changes the same file. Suggested text:

| Line | Add or replace |
|---|---|
| 241 | «ровно в порядке содержания водорода» → «в порядке содержания водорода по центральным значениям модели» |
| 243 | after 33,3 %: «это центральный результат модели, а не проверенное значение; при проверенных упрощениях — 26–33 %» |
| 365 | after 55,0 %: «при множителе «кремний → вода» 1,38; при 1,30–1,33 — 48–51 %, при предельном 1,22 — 38 %» |
| 379 | after 63–79 %: «это разброс четырёх центральных оценок; одна погрешность RAD сдвигает его до 52–98 %» |

## 5. Checks

| Check | Result |
|---|---|
| `npm run typecheck` | pass |
| Full test suite, two halves in parallel | 804 passed, 2 skipped (as before), 0 failed |
| `reproduce_paper1` against the frozen file | 4358 fields, 0 differences outside `provenance` |
| `validate:phase1`–`phase5`, `prereg:check`, `verify:deployed`, `npx vite build` | pass |
| `check_numbers_ru.py` on the Daryn draft | same as before: 443 matched, 2 up to sign, 19 near misses, 7 not found |
| Diff from `954351d` in `src/physics`, `src/dose`, `data`, `prereg`, `evidence/daryn`, `paper`, SSRN files | empty |

One test failed on the first run: the new Fig. 8 caption contained a file path with "_", which that test forbids. I reworded the caption;
the test was not changed. One test fixture (`en.frozen.json`) changed together with the English site string it copies, as that test
requires.

Google Docs were not opened. The submitted competition file is not in this repository.

## 6. Commits

| Commit | Content |
|---|---|
| `ea41d5d` | check script and its output |
| `8b81584` | README, METHODS (both languages), evidence note |
| `a90c61a` | report generator, regenerated report, printed notes |
| `d9d22bb` | site text and Fig. 8 caption |
| `2524c93` | jury, stand, passport, speech and walkthrough notes |
| the commit that adds this file | A1 note, AI log, this report |

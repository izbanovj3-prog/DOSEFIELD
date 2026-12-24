# DOSEFIELD — overnight report, 23 December 2026

## 1. Executive summary

- **No physics, data, frozen number, preregistration or submitted text was changed.** Nothing was pushed or deployed.
- **Most important result:** the 20 g/cm² limit from the audit holds only for aluminium. Half of the model's dose equivalent
  is carried by nuclei that would already have collided behind 20 g/cm² of aluminium, but behind only 7 of polyethylene and 2 of
  hydrogen. The headline gains (polyethylene 11.6 % at 20, hydrogen 44.2 % at 40 g/cm²) lie at 80 % and 96 %.
- **П4 as sketched in the audit would not have been a fair test.** A 10 % error in how the model responds to solar activity makes a purely
  multiplicative truth look like a confirmed П4 in 70 % of synthetic series. The new draft bounds this error first.
- **П3 is ready to run but not run.** The data must come from the author. **П4 is a proposal and is not preregistered.**
- **The applicability map was not made.** The script is ready; no checked reference table exists.

## 2. Baseline

| | |
|---|---|
| Branch, commit | `research/overnight-audit-improvements` from `3c8d752` (tip of PR #12, contains all of `origin/main` `24f3d62`) |
| Working tree | clean, no stashes |
| `typecheck`, `validate:phase1–5`, `verify:deployed`, `prereg:check`, `vite build` | all exit 0 |
| `vitest` | 46 files, 778 passed, 2 skipped (780) |
| `reproduce_paper1` vs frozen file | 4358 fields, 0 differences outside provenance |
| Hypotheses (`--quick`, not official) | H0 confirmed post hoc, П1 refuted, П2 confirmed, П3 no data |

## 3. Audit findings

The audit was written by an AI in an earlier session, so this is not an independent second opinion.

| Audit statement | Result |
|---|---|
| §2.6 contradictions 1, 2, 4, 5, 6 | **verified and corrected** |
| §2.6 items 3 (authorship) and 7 (PR order) | **verified**, need a human decision |
| §2.5 over-strong wording | **verified**; corrected where allowed, proposals written for frozen texts |
| П3 interval [0.50; 0.70] | **verified** against `prereg/08` |
| "Reliable up to 20 g/cm²" | **challenged**: true as a marker for aluminium only |
| П4 draft: m = ½, B(t) from Geant4, "closest wins" | **challenged and replaced** |
| "m = 0 is simple collision counting" | **wrong**: the formula weights by A, so it counts nucleons |
| `prereg/09_modulation.md` | **does not exist** in the repository |
| Geant4 values in §2.1 | **not verified**: read off a figure by an AI |

## 4. Completed tasks

| Task | Method | Files | Evidence and tests | Result |
|---|---|---|---|---|
| A1 texts | every number recomputed or traced to a file | README, METHODS (en, ru), JUDGE_PREP, `rknp/*`, `runPhase3–5`, report generator, site label | `A1_…md`; number checker: 26 unmatched values explained, none wrong | done except two human decisions |
| A3 П3 review | code read against the preregistration; 11 synthetic cases and one committed end-to-end run in a scratch clone | `benchmarks/index.ts`, `verdicts.test.ts` | `A3_…md`; 2 new tests | verdict logic correct; one silent case now reported; 6 gaps listed |
| A4 П4 proposal | derivation, then a seeded power study | `A4_…md`, `scripts/a4_power_study.*` | draft 1 committed before any calculation (`f9eb373`), draft 2 in `dc92d3a` | proposal, awaiting approval |
| A2 limit | share of dose from nuclei that would have collided | `applicability.ts`, site notice, METHODS §13 item 12 | `A2_…md`; 15 new tests; checked in Chromium, ru and en | done |
| A5 map | specification, input gate, region rules | `scripts/a5_*` | `A5_…md`; 11 new tests, synthetic references | **partial: no map** |

## 5. Scientific findings

**Confirmed (properties of the model, reproducible here)**
- Half-collision depths for H: Al 20.3, water 8.3, polyethylene 6.8, methane 5.1, hydrogen 1.9 g/cm² (W = 47.50).
- At the RAD point the share is already 43 % of H and 28 % of D.
- In this model the *number* of collisions follows the primary dose (exponent 0.90 for thin shields, 1.05 at 16 g/cm²). Only the *energy* of the collisions gives an
  intermediate law (0.33–0.45).

**Exploratory**
- П3 near 0.50 could reflect the law of modulation and not a failed pattern: with an additive law the expected ratio at
  16 g/cm² falls to 0.50 at W = 80.
- From the audit's unverified table: H agrees up to 30–40 g/cm² of aluminium only because errors of D and ⟨Q⟩ cancel.

**Inconclusive:** which law of modulation holds. Existing data were already seen and cannot confirm П4.

**Rejected:** П1 stays refuted. A single 20 g/cm² limit for all materials. The audit's П4 criterion.

**Unresolved:** the origin of the rest of the RAD gap; the model's response error g; real error against full transport codes.

## 6. Preregistration status

| | Text | Data | Verdict |
|---|---|---|---|
| П3 | `prereg/08`, commit `f576706`, unchanged | missing: Liulin-MO record, Oulu record | no data |
| П4 | proposal in `A4_P4_PREREGISTRATION.md`, **not** in `prereg/` | not looked for | **not preregistered** |

I did not open the Liulin-MO paper or figures 5–6 of Liu et al. I cannot rule out having met their content in training, so no
value or hint is written anywhere.

## 7. Limitations of this work

- One AI did the audit, the changes and the review. No human has checked them yet.
- The half-collision depth is a share, not an error, and depends on Bradt–Peters cross sections of unconfirmed source.
- The power study assumes one thickness (16 g/cm²), a smooth solar cycle, a simple noise model and Δ/D fixed at the RAD value.
  Its rates have a sampling error of about ±3 points (200 series each).
- False confirmation at the additive boundary is 5–6 %, not the nominal 2.5 %.
- One slip was found and fixed in the final review (see A1).

## 8. Reproduce

```bash
npm ci
npm run typecheck && npm test
npx tsx scripts/reproduce_paper1.ts && python3 evidence/audit_2026-11/compare_json.py paper1_results.json evidence/paper1_results_0130722.json
npm run prereg:check && npm run verify:deployed
npx tsx research/overnight/scripts/a4_power_study.ts | diff - research/overnight/scripts/a4_power_study.out.txt
npx vitest run test/applicability.test.ts test/applicabilityMap.test.ts test/daryn/verdicts.test.ts
```

## 9. Git state

- Commits after `3c8d752`: `31e28af` A1, `aa2641f` A3, `f9eb373` A4 draft 1, `dc92d3a` A4 draft 2, `d5f2452` A2, `4738503` A5, then the
  commit with this report.
- `git diff --name-only 3c8d752 HEAD` lists nothing in `src/physics`, `src/dose`, `data`, `prereg`, `evidence`, `paper`, `figures`, `.github`
  or the SSRN files.
- Local `main` (`631ef14`) and `origin/main` (`24f3d62`) are unchanged. **The branch exists only in the cloud session**; a git bundle was sent to the author.
- Final checks on the finished tree: section 2 repeated, all exit 0; 48 test files, 804 passed, 2 skipped (806); 0 frozen differences.

## 10. Recommended next actions

1. **Decide authorship and grade.** README, stand and submitted work disagree, and a jury will see it.
2. **Decide on the П3 addendum, then enter the Liulin-MO and Oulu data.** This is the only independent test within reach.
3. **Review the text changes, then merge:** PR #12, this branch, and last PR #10, which has real conflicts in the Daryn draft.
4. **Read the П4 draft.** Approve it only if a series with about 60 monthly points at 3 % is realistic; otherwise present it as a study design.
5. **Have the supervisor extract figure 4 of Liu et al.** and fill the A5 table. Then the map can be made.

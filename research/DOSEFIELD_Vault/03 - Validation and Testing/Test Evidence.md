---
type: evidence
status: current
topic: tests
source_type: repository
last_reviewed: 2026-12-23
tags: [dosefield/validation]
---

# Test Evidence

**Snapshot, 23 December 2026, completion pass:** 845 tests in 50 files: 843 passed, 2 skipped, 0 failed. For the current state run the commands, do not trust this line.

Skipped: reproducing W from the Oulu record (the record is not in the repository) and the slow rebuild of Fig. 5.

The README gives the same total. An earlier conflict (806 against 807) was closed on 23 December 2026.

## What is covered

| Area | Where | Kind |
|---|---|---|
| Stopping power and range against PSTAR | `test/physics.test.ts`, `highZRejection.test.ts` | benchmark |
| Material data, density effect | `test/materials.test.ts` | verification |
| Q(L), effective charge, GCR flux | `test/phase2.test.ts` | verification |
| Shielding, layers, order of materials | `test/phase3.test.ts` | verification of model behaviour |
| RAD comparison | `test/phase4.test.ts` | comparison, factor-of-2 gate on D and on H; regression pins |
| Fragmentation | `test/phase5.test.ts` | verification |
| Hand values, data fingerprints, guards | `test/auditGuards.test.ts` | verification |
| Monte Carlo, thickness family, uncertainty | `monteCarlo`, `shieldingDistribution`, `uncertainty` | verification of the analyses |
| Preregistration order, analyses, figures | `test/daryn/` | integrity of evidence |
| П3 pipeline: RAD as a control example, the rest synthetic | `test/daryn/p3Pipeline.test.ts` | verification of the code; **not** a test of П3 |
| Thickness notice | `test/applicability.test.ts` | verification |
| Error map and digitisation tool, synthetic references | `test/applicabilityMap.test.ts`, `test/digitize.test.ts` | verification of the code; no map exists |
| Site and translations | `test/ui/`, `test/i18n/` | consistency |

**Removed:** the check that RAD's H lies inside the model's range. It failed after W was corrected (commit `899ee1d`, October 2026). So "0 failed" does not mean that this comparison passes:
[[Reference Comparisons]].

## Commands

| Purpose | Command |
|---|---|
| Types and tests | `npm run typecheck`, `npm test` |
| Frozen numbers | `npx tsx scripts/reproduce_paper1.ts`, then `python3 evidence/audit_2026-11/compare_json.py paper1_results.json evidence/paper1_results_0130722.json` |
| Phases (2 is a report without a gate) | `npm run validate:phase1` … `validate:phase5` |
| Preregistration order | `npm run prereg:check` |
| Site numbers, recomputed locally | `npm run verify:deployed` (it does not open the public site) |

Frozen numbers: 4358 fields; only `provenance` may differ.

**Not covered by any test:** the origin of constants, whether citations support the texts, the physics that is left out, effective dose.

Originals: [freeze.md](../../../evidence/freeze.md), [ci.yml](../../../.github/workflows/ci.yml). Related: [[Validation Overview]], [[Parameter Registry]].

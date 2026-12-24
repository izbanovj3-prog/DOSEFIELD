# A3 — П3 (Liulin-MO) readiness review

**Status: READY FOR REAL DATA — EXPERIMENT NOT YET EXECUTED.** The measurement and the monitor record are missing, and only the author
may enter them. What was finished on 23 December 2026 is in the last section.
No Liulin-MO number appears in this repository, and none was looked up in this session. I did not open the
paper. I may have met its content in training, so I state no value and give no hint about the outcome.

**Author, 23 December 2026:** the six rules of [the addendum draft](A3_ADDENDUM_1_DRAFT.md) are accepted as a preliminary basis; the author has not seen the
Liulin-MO results. This does not change the status: no experiment, no validation.

Preregistration: `prereg/08_second_measurement.md`, commit `f576706`. Unchanged, no addenda.

## What the preregistration fixes (read from the original)

- **Prediction:** D_model/D_meas ∈ [0.50; 0.70] **and** ⟨Q⟩_model/⟨Q⟩_meas > 1. The audit's interval is correct.
- **Refuted** if the D ratio is outside that interval or the ⟨Q⟩ ratio is ≤ 1.
- W from the Oulu record over the measurement window, SEP days excluded only if the source names them.
- Shielding as the source describes it, Al-equivalent. Central value for the verdict, extremes for sensitivity.
- Primaries mode. Silicon dose only with the source's own conversion to water or tissue.

## Does the code do what the preregistration says?

Checked by reading `src/validation/benchmarks/index.ts`, `monitorW.ts`, `scripts/validate_benchmark.ts`
and `hypotheses.ts`, then by running the whole chain on **synthetic** data in a scratch clone
(12 g/cm² Al, a constant invented monitor rate, a 2001 window that is no real mission).

| Synthetic case | Expected | Got |
|---|---|---|
| D ratio 0.60, ⟨Q⟩ ratio 1.30 | confirmed | confirmed |
| D ratio 0.49 / 0.71 | refuted | refuted / refuted |
| D ratio 0.500001 / 0.699999 | confirmed | confirmed / confirmed |
| ⟨Q⟩ ratio 0.98 | refuted | refuted |
| no ⟨Q⟩ | D part only, stated | as expected |
| draft record | "draft, not a verdict" | as expected, not written |
| D in silicon without conversion | no data for D | as expected |
| D in silicon, ⟨Q⟩ ratio 0.98 | not defined by the preregistration | "no data", refuting ⟨Q⟩ **not mentioned** — fixed, see below |
| result from a dirty tree | rejected | rejected by `prereg:check` and `hypotheses` |
| committed data, clean tree, result committed | official verdict | `prereg:check` ok, П3 verdict issued |

**Changed in this session** (printed notices only; the rule and the verdict logic are untouched; two tests added
in `test/daryn/verdicts.test.ts`):

1. If D is unusable but the ⟨Q⟩ ratio is ≤ 1, the tool now says that this meets a refutation condition.
2. If a thickness extreme given by `--t-range` would flip the verdict, the tool now says so.

## Points the preregistration leaves open

These should be settled in an addendum **before** the author reads the dose values. Choosing afterwards would be tuning.

| # | Gap | Why it matters |
|---|---|---|
| 1 | "Central value" of a shielding distribution: mean, median or midpoint | see the table below |
| 2 | Verdict when only the ⟨Q⟩ part can be tested | code gives "no data"; a strict reading gives "refuted" when ⟨Q⟩ ratio ≤ 1 |
| 3 | Measurement σ is recorded but not used | a ratio of 0.69 ± 0.08 would count as a clean confirmation |
| 4 | Several detectors, directions or sub-periods in one source | the choice could be made after seeing the ratios |
| 5 | Whether the *dose* excludes the same SEP days that are removed from W | otherwise model and data cover different days |
| 6 | Definition of the source's ⟨Q⟩ (ICRP 60 or other, in which medium, above which LET) | the model uses ICRP 60 in water with no threshold |

How much the thickness choice moves the model (Al, no measurement used):

| W | D at 5 / 10 / 16 / 20 / 40 / 60 g/cm², mGy/day | ⟨Q⟩ at the same t |
|---|---|---|
| 47.5 | 0.290 / 0.277 / 0.264 / 0.257 / 0.230 / 0.211 | 5.73 / 5.34 / 5.00 / 4.81 / 4.13 / 3.68 |
| 80 | 0.205 / 0.198 / 0.191 / 0.187 / 0.171 / 0.158 | 6.06 / 5.74 / 5.42 / 5.24 / 4.56 / 4.08 |

From 10 to 40 g/cm² the D ratio falls by 17 %, and the ⟨Q⟩ ratio by 23 %. The whole interval [0.50; 0.70]
spans a factor 1.4, so the thickness choice alone can use up almost half of it.

**A limit of П3 itself.** If the missing dose does not depend on solar activity, the RAD gap (0.194 mGy/day)
plus the model at 16 g/cm² gives a ratio of 0.53 at W = 65 and 0.50 at W = 80. If it scales with the
primaries, the ratio stays 0.58. So a "refuted" near 0.50 could reflect the law of modulation (П4) and not
a failure of the pattern. This was derived from RAD and the model only. It does not change П3.

## Proposed addendum text (awaiting author approval; not placed in `prereg/`)

The version to copy, with the reason, the date and what was already known, is [A3_ADDENDUM_1_DRAFT.md](A3_ADDENDUM_1_DRAFT.md). Its content:

> **Аддендум 1 к prereg/08.** Записан до чтения значений дозы. Прогноз и границы не меняются.
> 1. «Центральное значение» толщины — среднее распределения, если источник его даёт; иначе медиана; иначе
>    середина диапазона. Крайние значения — только для чувствительности.
> 2. Если часть про D проверить нельзя, а отношение ⟨Q⟩ ≤ 1, вердикт — «опровергнута (по ⟨Q⟩)». Если
>    отношение ⟨Q⟩ > 1, вердикт — «нет данных», часть про ⟨Q⟩ описывается отдельно.
> 3. Вердикт — по центральным значениям. Рядом указывается, лежит ли граница интервала ближе 1σ измерения;
>    если да, пишется «на границе погрешности».
> 4. Если источник даёт несколько детекторов, направлений или периодов, берётся значение, которое сам
>    источник называет итоговым для перелёта; если такого нет — среднее арифметическое всех значений перелёта.
> 5. Дни SEP исключаются из W, только если источник исключил их и из дозы; иначе W берётся по всему окну.
> 6. ⟨Q⟩ сравнивается, только если источник указывает определение Q(L) по ICRP 60; иначе проверяется только D.

The code for points 2 and 6 exists and is off. A line «Правила кода: …» in an addendum committed before the results switches it on.
Point 3 is a printed note and never changes the verdict. Points 1, 4 and 5 are instructions for the person entering the record.

## Data the author must provide

**File 1: `data/benchmarks/tgo_liulin_2016.ts`**, from `data/benchmarks/TEMPLATE.ts`, one object per quantity:

| Field | Requirement |
|---|---|
| `quantity`, `value`, `sigma`, `units` | D in mGy/day (µGy/day ÷ 1000, noted in a comment); H in mSv/day; Q unitless |
| `medium` | exactly what the source reports |
| `period.startUtc`, `endUtc` | cruise only, UTC, no Mars orbit |
| `shielding.arealDensity_gcm2`, `material`, `description` | central value, `aluminum`, quoted wording with the page |
| `sepDays` | only days the source names |
| `source` | citation, DOI from the article page, page, table or figure, `table` or `digitized` with its error |
| `qDefinition` | for Q and H: which Q(L) the source names, with the page; «не указано» if it names none |
| `status` | `draft`, then `checked-by-author` after a second reading against the PDF |

**File 2: `data/monitors/OULU_<start>_<end>.csv`** — the unedited 5-minute Oulu record covering the window,
with data on at least 90 % of its days, downloaded as described in `data/monitors/README.md`.

**Source needed:** Semkova et al. 2018, *Icarus* 303, 53–66 (full text). Not an abstract, review or press release.

## Order of work

1. Decide on the addendum **before opening the dose values**; commit it to `prereg/`.
2. Enter file 1 as `draft`, add file 2, run the blind check, re-check against the PDF, set `checked-by-author`, **commit the data**.
3. Run, on a clean tree, and commit the result whatever it is:

```bash
npm run validate:preflight -- --id=tgo_liulin_2016
npm run validate:benchmark -- --id=tgo_liulin_2016 --t-range=<min>:<max>
npm run prereg:check
npm run hypotheses
```

## Completion pass, 23 December 2026

`prereg/08` was not touched, no addendum was committed, and no Liulin-MO value was looked up or entered.

| Part of the pipeline | State |
|---|---|
| Record format and schema | `data/benchmarks/TEMPLATE.ts`; new optional field `qDefinition` |
| Blind check of the inputs | new: `npm run validate:preflight -- --id=<id>` (`src/validation/benchmarks/preflight.ts`) |
| Comparison and verdict | unchanged rules; new note when a bound lies within 1σ of the measurement |
| Rules for points 2 and 6 | written, tested, **off** until an addendum names them |
| Control example with a known answer | the RAD values give 0.576 / 1.308 / 0.753 through the same code; a check of the code, not П3 |
| End-to-end tests | `test/daryn/p3Pipeline.test.ts`, 24 tests, synthetic data in temporary repositories only |

**What the blind check covers:** schema; units and orders of magnitude (µGy, per hour, Sv for Gy); medium; thickness and material; UTC window; SEP
days outside the window; Q(L) definition; σ; H/D against ⟨Q⟩; Oulu file: coverage, cadence, repeated timestamps, longest gap, W inside 0…130;
preregistration, addendum and clean tree. Instrument energy channels are not part of П3: `prereg/08` compares published doses, not spectra.

### Where the result could leak into the choices, and what stops it

| Leak | Guard |
|---|---|
| The draft is checked again only when the ratio looks bad | for a draft `validate:benchmark` now prints no ratio (it did before); the blind check never calls the model |
| W or the thickness is tuned | W only from the Oulu file; a W by hand or SEP days by flag give no official verdict without an addendum |
| A rule is chosen after the data | the order check rejects an addendum committed after the results |
| The result file is edited | the verdict is recomputed from the recorded inputs |
| **Not guarded by code** | whether the author had already seen the values. Only the author can state it, in the addendum |

### Success and failure

- **Confirmed:** D ratio in [0.50; 0.70] and ⟨Q⟩ ratio > 1 (or D only, if the source gives neither ⟨Q⟩ nor H; this is stated).
- **Refuted:** D ratio outside the interval, or ⟨Q⟩ ratio ≤ 1.
- **No data:** D not in water or tissue, no Al-equivalent thickness, no Oulu file covering ≥ 90 % of the days, or a dirty tree.
- Either verdict is published as it stands, like the refuted П1.

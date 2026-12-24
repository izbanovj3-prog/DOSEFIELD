# A5 — Applicability map ε(t, W)

**Status: BLOCKED — TWO INDEPENDENT DIGITIZERS REQUIRED. Specification, map script and digitisation tool are finished and tested; the map itself is not made.** It needs a reference table
that a person has read and checked, and there is none. The Geant4 values in the audit (§2.1) were read off a figure
by an AI. They are not verified, so I did not turn them into an official map or a data file.

**Author, 23 December 2026:** two independent readers for figure 4 of [3] have not been found, and the author will not read it. The map is not ready.

## What can be shown now without any reference

Share of the model's D / H (in %) carried by nuclei that would already have collided (definition and limits: `A2_APPLICABILITY_THRESHOLD.md`).
This maps how much rests on the omission. It is **not** an error map.

| Shield | W | 5 g/cm² | 10 | 16 | 20 | 30 | 40 |
|---|---|---|---|---|---|---|---|
| aluminum | 0 | 10 / 16 | 18 / 29 | 27 / 42 | 32 / 48 | 42 / 61 | 51 / 70 |
| aluminum | 47.5 | 10 / 17 | 19 / 30 | 28 / 43 | 33 / 50 | 44 / 63 | 52 / 72 |
| aluminum | 100 | 11 / 17 | 20 / 31 | 30 / 44 | 35 / 51 | 46 / 65 | 55 / 74 |
| water | 0 | 18 / 34 | 31 / 54 | 42 / 69 | 48 / 75 | 59 / 84 | 67 / 88 |
| water | 47.5 | 20 / 35 | 33 / 56 | 44 / 71 | 50 / 77 | 61 / 85 | 69 / 90 |
| water | 100 | 21 / 36 | 35 / 58 | 47 / 73 | 53 / 79 | 64 / 88 | 72 / 92 |
| polyethylene | 0 | 21 / 39 | 35 / 61 | 46 / 74 | 52 / 80 | 63 / 87 | 71 / 90 |
| polyethylene | 47.5 | 23 / 41 | 37 / 62 | 49 / 76 | 55 / 82 | 65 / 88 | 73 / 92 |
| polyethylene | 100 | 24 / 42 | 40 / 65 | 52 / 79 | 58 / 84 | 69 / 91 | 76 / 93 |

Solar activity changes the share by a few points. Material and thickness change it by tens. So a map in t alone,
one per material, carries most of the information.

## What the unverified values suggest (exploratory only)

From the audit's table for aluminium at one activity level: D is already about 15 % low at 10 g/cm² and 23 % low at 20. H looks
within about ±20 % up to 30–40 g/cm², but only because a low D and a high ⟨Q⟩ cancel. Beyond that H is far too
low, and its trend has the wrong sign. If a checked table confirms this, no single threshold describes the model: D
is outside its declared band first, H fails later and more abruptly.

## Specification of the map

**Input:** CSV with the header of `scripts/a5_reference.template.csv`. A printed table is typed in directly. A figure goes through
`scripts/a5_digitize.ts`, which makes this CSV from the pixel readings of two people. Step-by-step instruction for them, in Russian:
[A5_INSTRUCTION_RU.md](A5_INSTRUCTION_RU.md).

| Column | Rule |
|---|---|
| `quantity`, `units` | `D` in `mGy/day`, `H` in `mSv/day`, `Q` with `1`; anything else is refused, so Gy and Sv cannot be mixed |
| `material`, `t_gcm2`, `W` | shipped material, t ≥ 0, 0 ≤ W ≤ 130 |
| `value`, `sigma` | both > 0; sigma **includes the reading error** of a figure |
| `medium` | `water` or `tissue`; silicon is refused, no conversion is applied |
| `source`, `page`, `figure_or_table` | all required |
| `entered_by`, `checked_by`, `checked_on` | all required; without them no map is printed |

**Regions**, from ε = model/reference − 1 and its 2σ range. The comparison is with the model's own published band of ±20.5 %. That is
its declared claim, not a universal accuracy threshold:

| Output | Meaning |
|---|---|
| `within band` | \|ε\| + 2σ < 20.5 %: agreement as declared |
| `outside band` | \|ε\| − 2σ > 20.5 %: the declared band does not cover the error |
| `inconclusive` | the reference is not precise enough to say |
| note `errors of D and Q cancel` | H agrees while D and ⟨Q⟩ are off in opposite directions |
| note `DO NOT USE` | the reference rises with t beyond its error while the model falls |

**Three things to fix before reading values** (choices that could otherwise be tuned):

1. **φ to W.** Many references give the modulation potential φ, the model uses W. The audit matched them by equal free-space D. That
   forces ε_D(0) = 0 and hides a normalisation error. Preferred: W from the Oulu mean of the period the source names.
2. **Geometry and target.** Only a uniform spherical shell with a small water or tissue target is comparable.
3. **Definition of Q.** ICRP 60 only.

**Warning on blindness.** Figure 4 and figures 5–6 are in the same paper [3]. Someone other than the author, for example the supervisor,
should extract the page with figure 4, or the П4 test is no longer blind.

## What is missing, exactly

One table of D, H and, if given, ⟨Q⟩ behind aluminium (then polyethylene and water) at 5–60 g/cm² for one stated activity level, from a transport code or
a measurement that keeps secondaries, for a uniform shell around a small water or tissue target, with Q(L) of ICRP 60. The known candidate is figure 4 of
reference [3] (Liu et al.), read by two people, neither of them the author. Nobody has read it that way yet, and no value stands in for it.
A table printed by its authors would be better than a figure: no reading error, and no page next to figures 5–6.

**What the map will not be.** Geant4 curves are another calculation, so ε would measure the disagreement of two models, not an experimental error. The
curves of [3] also start from the same GCR spectrum as DOSEFIELD, so an error of that spectrum cancels in ε and stays invisible.

## Reproduce

```bash
npx tsx research/overnight/scripts/a5_digitize.ts <readings.json> > <reference.csv>
npx tsx research/overnight/scripts/a5_applicability_map.ts <reference.csv>
npx vitest run test/digitize.test.ts test/applicabilityMap.test.ts test/applicability.test.ts
```

The 11 tests of the map and the 13 tests of the digitisation tool use synthetic references only. The tool gets a synthetic curve drawn in pixels, read
twice with errors, and must return it within its stated error; it refuses one reading, the same reader twice, readings more than 5 % apart, a wrong
axis scale and a missing basis for W. The map tests cover: refusal of the empty template, of missing checker or date, of silicon, wrong units, zero sigma,
W out of range and duplicates; ε = 0 for a reference equal to the model; band edges; cancellation and wrong-sign notes.

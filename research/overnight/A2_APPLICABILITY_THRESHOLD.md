# A2 — Is "t > 20 g/cm²" the right applicability limit?

**Answer: for aluminium it is a sensible marker; as a rule for every shield it is wrong.** The audit's threshold
was checked, not copied, and replaced by a depth that depends on the material. No physics was changed.

## Indicator

The model slows primaries but never removes them. Its own mean free paths say how many should have collided:

share(t, W) = Σ H_Z·[1 − exp(−t/λ_Z)] / Σ H_Z

Assumptions: Bradt–Peters λ_Z as already used by the fragmentation mode; straight-line path; dose weights from the
primaries mode. Limits: 0 at t = 0, linear for small t, tends to 1. No measurement or other code enters.

| Shield | Depth where the share of **H** reaches ½, g/cm² (W = 0 / 47.5 / 130) | same for **D** (W = 47.5) |
|---|---|---|
| Aluminium | 21.1 / **20.3** / 18.9 | 37.1 |
| Water | 8.8 / **8.3** / 7.7 | 19.9 |
| Polyethylene | 7.2 / **6.8** / 6.2 | 16.8 |
| Methane | 5.4 / **5.1** / 4.7 | 13.7 |
| Hydrogen | 2.0 / **1.9** / 1.7 | 5.9 |

## What this means

- **At the RAD point (Al 16 g/cm²) the share is already about 43 % of H and 28 % of D.** The headline comparison is not in a "safe" region either.
- **The material headlines sit deep in the unreliable region.** Polyethylene at 20 g/cm² has a share of about 80 %, hydrogen
  at 40 g/cm² about 96 % (W = 0). The 11.6 % and 44.2 % are correct outputs of the primaries mode, not predictions of the real gain.
- It is a share, **not an error**. Collision products still give dose, so the true error of H can be smaller or larger.
- One half is a convention for showing a notice. No accuracy limit is claimed.
- λ for protons is probably too short in this model (audit §2.2), so the D column is the less certain one.

**Qualitative failure for aluminium.** Published full-transport results show a minimum of H behind aluminium at a few tens of
g/cm² and a rise beyond it (Slaba et al. 2017, doi:10.1016/j.lssr.2016.12.003). Here H falls at every thickness. I read that
from the abstract and a figure in a NASA report; the author must check it before quoting a number, and the
texts therefore give none.

## What was changed

| Where | Change |
|---|---|
| `src/validation/applicability.ts` | new: `interactedShare`, `HALF_INTERACTED_GCM2` (rounded to 0.5), `beyondHalfInteracted` |
| Site (`index.html`, `main.ts`, ru/en dictionaries, frozen EN copy) | notice under the shield stack when Σ tᵢ/t½ᵢ > 1 |
| `METHODS.md`, `METHODS.ru.md` §13 | new item 12, same content and depths as the notice |
| `test/applicability.test.ts` | 16 tests: limits, linearity, determinism, bad input, every depth recomputed from the model, boundary, two layers |

Checked in Chromium, Russian at 1366 px and English at 390 px: hidden at 10 and 20.5 g/cm² Al, shown at 21 and 40, no console
errors, no sideways scroll. The site was not deployed.

## Completion pass, 23 December 2026

Two defects of this work were found and fixed. No depth or dose changed.

1. **The notice was wrong in the "+ Fragmentation" mode.** It said that collided nuclei carry more than half of the model's
   dose. That is true only in the "Primaries only" mode; the other mode removes them and adds a simplified yield. The
   notice, METHODS §13 item 12 and the translation now name the mode.
2. **A thickness of NaN or below zero counted as thin** and would have hidden the notice. `beyondHalfInteracted` now throws, and a test covers it.

Still open: the author reads and approves the text of the notice (`AUTHOR_DECISIONS_REQUIRED.md`, item 6), and checks the
statement about a published minimum behind aluminium against Slaba et al. 2017.

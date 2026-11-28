# Monte-Carlo input uncertainty — results

Assumptions fixed before the run: [ASSUMPTIONS.md](ASSUMPTIONS.md) (commit `f55fa39`).
Code: `src/validation/monteCarlo.ts`, `scripts/uq_monte_carlo.ts`. Full output:
[results.out.txt](results.out.txt), [results.json](results.json). Seed 20261128, N = 4000 per run,
310 s.

Configuration: primaries mode, aluminium, MSL/RAD comparison point (deterministic headline
H = 1.3178 mSv/day, D = 0.2638 mGy/day, ⟨Q⟩ = 4.995). Stopping-power width per material
√(4%² + 1.554%²) = 4.29%; W uniform on [47.50, 51.47]; areal density triangular(10, 16, 20).

| | flux correlated across species | flux independent per group |
|---|---|---|
| H median [68%] [95%], mSv/day | 1.310 [1.067, 1.566] [0.842, 1.805] | 1.308 [1.100, 1.522] [0.911, 1.761] |
| H relative 68% half-width | **19.0%** | **16.1%** |
| D median [68%], mGy/day | 0.260 [0.220, 0.300] | 0.260 [0.231, 0.289] |
| ⟨Q⟩ median [68%] | 5.04 [4.84, 5.23] | 5.05 [4.41, 5.70] |
| samples with H ≥ 1.75 (measured) | 3.8% | 2.8% |
| samples with D ≥ 0.458 (measured) | **0.0%** | **0.0%** |

Share of the variance of H, one input at a time (joint variance / sum = 1.010 and 1.003, so the
inputs add almost exactly):

| input | correlated | independent | alone: sd/mean of H, of D |
|---|---|---|---|
| GCR flux | 87.6% | 83.6% | 17.6% / 14.7% (correlated), 14.9% / 10.0% (independent) |
| stopping power in tissue | 7.7% | 10.2% | 5.2% / 4.3% |
| areal density 10–20 g/cm² | 4.1% | 5.4% | 3.7% / 1.6% |
| stopping power in the shield | 0.4% | 0.5% | 1.2% / 0.5% |
| W (averaging-window choice) | 0.2% | 0.2% | 0.8% / 1.1% |

## What this says, within the stated assumptions

1. The existing quadrature band, ±20.5%, is slightly conservative: the sampled 68% half-width of
   H is 19.0% (flux correlated) or 16.1% (independent). This analysis does not replace the
   reported band; that is an author decision.
2. The GCR flux model dominates (84–88% of the variance). The next is the tissue stopping power
   (8–10%). Shield thickness within 10–20 g/cm² is 4–5%; W and the shield's stopping power are
   below 1%.
3. **No sample reaches the measured absorbed dose** (0 of 4000 in both scenarios). Input
   uncertainty, as specified here, cannot explain the 0.58× D gap — consistent with attributing
   it to the untransported secondary field (model form), which this study deliberately excludes.
   H reaches the measured 1.75 mSv/day in 3–4% of samples.
4. The "1σ" reading of published mean absolute differences and accuracy ranges is an assumption;
   with uniform instead of normal factors the widths would differ. The Z ≥ 9 flux width (20%) has
   no published comparison behind it.

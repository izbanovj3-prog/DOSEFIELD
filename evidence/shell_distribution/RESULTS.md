# Solid-angle shielding distribution — results

Family fixed before the run: [ASSUMPTIONS.md](ASSUMPTIONS.md) (commit `5e0abd3`). Code:
`src/validation/shieldingDistribution.ts`, `scripts/shielding_distribution.ts`. Full output:
[results.out.txt](results.out.txt), [results.json](results.json).

**This is a sensitivity bound, not a model of the MSL geometry.** No numerical 4π shielding
distribution of the MSL cruise configuration could be read in any source. The family covers every
two-component distribution consistent with Guo et al. 2015 §2 ("most of the solid angle … smaller
than 10 g/cm2 … the rest broadly distributed … up to about 100 g/cm2"): light fraction
f = 0.5…0.9 uniform on [t_L, 10] with t_L = 1 or 5, the rest uniform on [10, 100] g/cm².
W = 47.4953, aluminium.

| | uniform 16 g/cm² shell (headline) | family range (10 members) | members with mean depth 15.4–17.0 g/cm² (f = 0.8) |
|---|---|---|---|
| primaries: ratio D | 0.576 | **0.549 – 0.617** | 0.591 – 0.602 |
| primaries: ratio H | 0.753 | 0.696 – 0.901 | 0.815 – 0.856 |
| primaries: ⟨Q⟩ | 4.995 | 4.85 – 5.58 | 5.27 – 5.44 |
| fragmentation: ratio D | 0.483 | 0.434 – 0.565 | 0.514 – 0.535 |
| fragmentation: ratio H | 0.581 | 0.541 – 0.805 | 0.688 – 0.749 |
| fragmentation: ⟨Q⟩ | 4.598 | 4.76 – 5.45 | 5.11 – 5.35 |

Quadrature error (Simpson vs trapezoid on the 0.5 g/cm² grid): below 0.01% in H for every member.

## What this says

1. **The absorbed-dose gap survives every distribution consistent with the published
   description**: the primaries-mode D ratio stays between 0.55 and 0.62. Geometry is not the
   missing piece for D. This agrees with the earlier three-bin check (D 0.59–0.61) and with the
   Monte-Carlo study (no input sample reaches the measured D).
2. H is geometry-sensitive: 0.70–0.90 of the measurement across the family, versus 0.75 for the
   uniform shell. H falls steeply with depth at small t and flattens at large t (a convex curve),
   so a spread of depths gives more H than a single depth with a similar mean; the light fraction
   f controls most of it.
3. ⟨Q⟩ moves the wrong way. Every distribution with more light shielding raises ⟨Q⟩ (up to 5.58
   versus 3.82 measured), because it lets more unslowed HZE ions through. The ⟨Q⟩ over-prediction
   is therefore not a geometry artefact either.
4. The "mean depth ≈ 16 g/cm²" of Guo §3 is stated for field-of-view trajectories, not for 4π,
   so the f = 0.8 column is a comparison, not a selection.

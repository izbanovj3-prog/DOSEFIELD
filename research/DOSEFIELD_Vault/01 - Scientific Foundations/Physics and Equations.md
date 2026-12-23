---
type: concept
status: current
topic: equations
source_type: repository
last_reviewed: 2026-12-23
tags: [dosefield/foundations]
---

# Physics and Equations

Index of the equations. The full text and derivations are in [METHODS.md](../../../METHODS.md) §3–§9; if this note differs, METHODS and the code are right.
None of the physics equations is original to the project (METHODS §10).

| Equation | Form | Origin | Code | METHODS |
|---|---|---|---|---|
| Stopping power | `K·z²·(Z/A)/β² · [½ ln(2mₑc²β²γ²·T_max/I²) − β² − δ/2]` | PDG eq. 34.5 | `src/physics/stoppingPower.ts` | §3 |
| Density effect δ(βγ) | Sternheimer, four branches; only Al is a conductor | PDG eq. 34.7 | same | §3 |
| Range | `R(T) = ∫ dE / S(E)` | CSDA | `src/physics/range.ts` | §3 |
| Effective charge | `z_eff = Z·(1 − exp(−125·β·Z^(−2/3)))`, `S_ion = z_eff²·S_proton` | Barkas 1963 | `src/physics/effectiveCharge.ts` | §4 |
| GCR flux | `Φ(R) = Cᵢ·β^αᵢ/R^γᵢ·(R/(R+R₀))^Δ`, `R₀ = 0.37 + 0.0003·W^1.45`, `Δ = 0.02·W + 4.7` | Matthiä et al. 2013 | `data/gcr/matthia2013.ts` | §5 |
| Dose | `D = c_D·Σ∫4π·J·S_water dE`; H has the extra factor Q(LET) | definition | `src/dose/doseModel.ts` | §6 |
| Quality factor | 1 below 10; 0.32·L − 2.2 from 10 to 100; 300/√L above 100 keV/µm | ICRP 60 | `src/physics/qualityFactor.ts` | §6 |
| Exit energy | `E_out = R⁻¹(R(E_in) − t)` | CSDA | `src/dose/shieldedDose.ts` | §7 |
| Charge-changing cross section | `σ = π·r₀²·(A_p^⅓ + A_t^⅓ − b)²` | Bradt–Peters form; constants `UNVERIFIED` | `src/physics/fragmentation.ts` | §7, §10.1 |
| Fragment yield | `n = 2/(Z_p − 1)`, one collision | assumed in this project | same | §7, §10.2 |
| Input uncertainty | `ε_H = √(ε_φ² + ε_S² + ε_impl²)` | first-order propagation | `src/validation/uncertainty.ts` | §8 |

**Left out on purpose:** shell, Barkas (z³) and Bloch (z⁴) corrections; secondary neutrons and target fragments; cascades. See [[Known Limitations]].

A worked example by hand is in METHODS §9: a 100 MeV proton in water gives 7.290 MeV·cm²/g; PSTAR gives 7.286.

Related: [[Parameter Registry]], [[Model Assumptions]], [[Test Evidence]].

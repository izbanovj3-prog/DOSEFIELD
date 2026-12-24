---
type: registry
status: current
topic: parameters
source_type: repository
last_reviewed: 2026-12-23
tags: [dosefield/foundations, dosefield/parameters]
---

# Parameter Registry

Traceable record of the important parameters. The value in the code is authoritative; change this note after the code, never instead of it.

**Source type.** *Primary*: from the original publication or database. *Secondary*: through another paper or code. *Derived*: calculated here.
*Author-entered*: chosen or typed in by the project.
**Verification.** *Checked*: compared by the AI or the 2026-11 audit with the source or a raw export. *Confirmed by the author*: the code records it. `UNVERIFIED`: not
confirmed. No human check of the paper-derived values is recorded unless the line says so: `AUTHOR DECISION REQUIRED`, [[Author Decisions Required]] item 7.

## Constants

Used in `src/physics/constants.ts`. Tests: no test names them; they are covered indirectly by `test/physics.test.ts` (stopping power against PSTAR).
Uncertainty: negligible beside the model's other errors.

| Name | Value | Source | Type | Verification |
|---|---|---|---|---|
| K | 0.307075 MeV·mol⁻¹·cm² | PDG | primary | checked, `AUDIT.md` ("константы §2") |
| mₑc² | 0.51099895 MeV | CODATA 2018 | primary | checked, same |
| m_p c² | 938.27208816 MeV | CODATA 2018 | primary | checked, same |
| u c² | 931.49410242 MeV | CODATA 2018 | primary | checked, same |
| N_A | 6.02214076 × 10²³ mol⁻¹ | CODATA 2018, exact | primary | checked, same |
| 1 MeV/g | 1.602176634 × 10⁻¹⁰ Gy | CODATA 2018, exact | derived | checked, same |

## Shield materials

Used in `src/physics/materials.ts`. Tests: `test/materials.test.ts`, `test/physics.test.ts`, `test/highZRejection.test.ts`. I and the ⟨Z/A⟩ of water and polyethylene: primary (NIST PSTAR composition pages, opened
2026-06-16; H₂ and CH₄ 2026-06-27). ⟨Z/A⟩ of aluminium, hydrogen and methane is calculated in the code from atomic masses. Density-effect parameters: PDG 2023 tables, after Sternheimer et al. 1984, in the same file.

| Material | I, eV | ⟨Z/A⟩, mol/g | Density, g/cm³ | Limitation |
|---|---|---|---|---|
| Aluminium | 166.0 | 0.48181 | 2.6989 | largest PSTAR deviation, 1.55 % at ≥ 10 MeV |
| Water | 75.0 | 0.55509 | 1.0 | **conflict:** the PDG summary page lists 79.7 eV; 75 matches PSTAR and the C̄ in use |
| Polyethylene | 57.4 | 0.57034 | 0.94 | NIST density; the code notes that PDG lists 0.89 |
| Liquid hydrogen | 19.2 | 0.99212 | 0.0708 | gas value of I, δ ≡ 0; PDG liquid value is 21.8 eV |
| Methane | 41.7 | 0.62332 | 0.4226 | δ ≡ 0 |

**Where the densities come from.** Aluminium, water and polyethylene: NIST, as the file header says. **Liquid hydrogen, 0.0708: PDG**, not NIST. The code line says so, and
`evidence/high_energy_exposure.md` records 7.080 × 10⁻² from the PDG table for liquid hydrogen; the NIST entry 001 is the gas. **Liquid methane, 0.4226: `SOURCE UNVERIFIED`.**
The PDG table of 2004 lists 0.4224 for the liquid; the newer PDG tables have only the gas. METHODS §10.1 and the header of `materials.ts` say this since commit `640e4a9`; no value changed.
Only the density of **water** enters the dose, through LET. The others only convert g/cm² to centimetres on the site.

## Space environment

### Matthiä GCR coefficients (28 species: C, γ, α)
- **Value:** table in the code; R₀ = 0.37 + 0.0003·W^1.45, Δ = 0.02·W + 4.7. Valid for E ≥ 10 MeV/n and 0 ≤ W ≤ 200.
- **Used in:** `data/gcr/matthia2013.ts`.
- **Source:** Matthiä et al. 2013, doi:10.1016/j.asr.2012.09.022, copied from the package CosRayModifiedISO. **Type:** primary; C, α and γ come from ISO 15390.
- **Verification:** checked against version 1.2.12 of the package and, on 23 December 2026, by the AI against Table 1 of the paper (reprint in the Kiel thesis): 28 of 28 species identical.
- **Comment:** corrected on 23 December 2026 with the author's permission; it no longer mentions agreement with Badhwar–O'Neill. Data and code are unchanged. The checksum of the file differs from the one stored
  in the results of analyses 02, 03 and 05, which describe the file as it was at the time of the run.
- **Uncertainty:** 20 % assumed for the flux. **Tests:** `test/auditGuards.test.ts` (fingerprint), `test/phase2.test.ts`.

### W, solar modulation of the MSL cruise
- **Value:** 47.50 (code 47.4953), dimensionless. Checks: 49.88 full cruise; without the event mask 49.50 and 51.47.
- **Used in:** `W_CRUISE_2012` in `data/gcr/matthia2013.ts`.
- **Source:** Oulu neutron monitor mean 6357.04 counts/min, 6 Dec 2011 – 14 Jul 2012 without 17 event days; W = −0.093·N + 638.7. **Type:** derived.
- **Verification:** the relation is Eq. 7 of Matthiä et al. 2013, compared by the AI on 23 December 2026. Still `UNVERIFIED`: the raw Oulu record is not in the repository, so 47.50 cannot be reproduced from
  data here. The author confirmed the dates from the paper (2026-09-27).
- **Uncertainty:** monthly means during the cruise give W ≈ 35–72. **Tests:** `test/phase4.test.ts`; `test/daryn/monitorW.test.ts` (one test skipped until the record is added).

### Shielding around RAD
- **Value:** 16 g/cm² aluminium equivalent, range 10–20. **Used in:** `data/rad/zeitlin2013.ts`.
- **Source:** Guo et al. 2015, §3. **Type:** primary; treating it as aluminium in all directions is author-entered.
- **Verification:** checked in `evidence/geometry_audit.md`. The value belongs to the field of view, not to the full sphere.
- **Uncertainty:** H from 1.48 to 1.23 mSv/day over the range. **Tests:** `test/phase4.test.ts`, `test/shieldingDistribution.test.ts`.

### Energy limits
- **Value:** arriving energy 10 MeV/n to 10⁵ MeV/n (100 GeV/n); energy after the shield from 1 MeV/n. **Used in:** `src/dose/doseModel.ts`, `shieldedDose.ts`, `fragmentedDose.ts`, `multiLayerDose.ts`.
- **Source:** lower limit from the stated validity of the GCR model; upper limit and 1 MeV/n are choices. **Type:** secondary; author-entered.
- **Verification:** checked in the code. **Uncertainty:** see [[Model Assumptions]], row 15. **Tests:** no test names them.

## Dose and nuclear physics

### Quality factor Q(L)
- **Value:** 1 below 10; 0.32·L − 2.2 from 10 to 100; 300/√L above 100 keV/µm. **Used in:** `src/physics/qualityFactor.ts`.
- **Source:** ICRP Publication 60 (1991). **Type:** primary. **Verification:** no DOI, marked "manual" in `evidence/reference_check.csv`; `UNVERIFIED` against the printed text.
- **Uncertainty:** none assigned, it is a convention. **Tests:** `test/phase2.test.ts`.

### Effective charge constant
- **Value:** 125, in 1 − exp(−125·β·Z^(−2/3)). **Used in:** `src/physics/effectiveCharge.ts`.
- **Source:** Barkas 1963, book. **Type:** secondary: the bibliography says "NOT CONSULTED". **Verification:** `UNVERIFIED`.
- **Uncertainty:** a few per cent at low energy, not measured separately; helium was compared with ASTAR (`evidence/astar_note.md`). **Tests:** `test/phase2.test.ts`,
  `test/auditGuards.test.ts`.

### r₀ and b of the cross section
- **Limitation:** the cross section does not depend on energy; the effect is not quantified.
- **Value:** r₀ = 1.35 fm, b = 0.83. **Used in:** `src/physics/fragmentation.ts:28-29`, fragmentation mode and the thickness notice.
- **Source:** the pair was not found in Bradt & Peters 1950. arXiv:physics/0611105 credits He & Price 1994; arXiv:1401.4897 credits Chen et al. 1994. **Type:** secondary.
- **Verification:** `UNVERIFIED`. The two papers disagree on the origin, and neither original was read. This conflict is left open.
- **Uncertainty:** 1.2–1.85 times the cross sections measured on hydrogen with N, O, Ne, Mg and Si ions. **Tests:** `test/phase5.test.ts`, `test/auditGuards.test.ts`; they check the code, not the origin.

### Fragment yield
- **Value:** n = 2/(Z_p − 1), flat; none for protons. **Used in:** `src/physics/fragmentation.ts`. **Source:** this project. **Type:** author-entered.
- **Verification:** an assumption, not compared with measured yields. **Uncertainty:** not quantified. **Tests:** `test/phase5.test.ts` (charge and mass conservation, Z ≥ 2).

## Comparison data and uncertainty

### MSL/RAD cruise values
- **Value:** D 0.458 ± 0.032 mGy/day in water; H 1.75 ± 0.30 mSv/day; ⟨Q⟩ 3.82 ± 0.25. **Used in:** `data/rad/zeitlin2013.ts`.
- **Source:** Guo et al. 2015 (D, H); Zeitlin et al. 2013 (⟨Q⟩). **Type:** primary, but H is calculated in the paper as ⟨Q⟩ × D; ⟨Q⟩ read by the AI through Guo et al. only. **Verification:** see [[NASA RAD]].
- **Uncertainty:** the error of the factor 1.38 is not included. **Tests:** `test/auditGuards.test.ts`, `test/phase4.test.ts`, `test/phase5.test.ts`.

### Input uncertainty
- **Value:** flux 20 %, stopping power 4 %, implementation ≤ 1.55 %; total 20.5 %. **Used in:** `src/validation/uncertainty.ts`.
- **Source:** Norbury et al. 2018, Table 1 (hydrogen, full spectrum); ICRU 49 as quoted by NIST; the PSTAR check. **Type:** primary, secondary, derived.
- **Verification:** the code records a re-reading of Norbury et al. and of the NIST page on 2026-09-27. ICRU 49 itself was not consulted.
- **Uncertainty:** it excludes model-form error. For Z ≥ 9 the authors of the model report mean deviations of 7 % (Si, Fe) and 11 % (Fe), which is not an uncertainty for all species; 20 % stays an assumption. The ACE/CRIS check in [[Reference Comparisons]] gives ratios, not an uncertainty. `AUTHOR DECISION REQUIRED`: a species-resolved uncertainty.
- **Tests:** `test/uncertainty.test.ts`.

### Half-interacted depth
- **Value:** Al 20.5, water 8.5, polyethylene 7, methane 5, hydrogen 2 g/cm² at W = 47.50. **Used in:** `src/validation/applicability.ts`.
- **Source:** this project. **Type:** derived; the one-half mark is a convention. **Verification:** recomputed by `test/applicability.test.ts`; a thickness that is negative or not a number is now an error (commit `21033f3`).
- **Limitation:** a share of the dose, **not** an error; it depends on the unverified r₀ and b. Part of A2, not independently reviewed.

Full provenance ledger: [METHODS.md](../../../METHODS.md) §10. Related: [[Source Registry]], [[Test Evidence]].

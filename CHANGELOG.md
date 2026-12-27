# Changelog

All notable changes to DOSEFIELD. Dates are the dates of the commits on `main`.

The v0.1–v2.3 entries below were not tagged at the time; the SHA is given for each so a tag
can be created retroactively and the mapping stays auditable. The only tags that exist are
`paper1-v1.0.0` and `paper1-v1.0.1`.

## [Unreleased]
- Labels and wording corrected after an independent audit (27 December 2026). No computed number changed; the frozen numbers reproduce.
  - Validation page: five kinds of evidence instead of four. "Physics validation" is now "Agreement with NIST PSTAR reference data"; the
    material order, whose only reference is the model, counts as numerical verification; the MSL/RAD group has no verdict: it reads
    "RAD benchmark comparison: absorbed dose 0.58× — experimental validation not established" in a neutral colour. The 0.5–2.0 range of
    `validate:phase4` is described as a gross-error check. "Experimental validation of the dose" reads "not established".
  - П2: the registered text and verdict are shown unchanged, with notes that the test covered input error and geometry only and that the
    cause of the gap is not established.
  - METHODS §11.3: the 332 ± 23 µGy/day of Zeitlin et al. 2013 already excludes the generator background; it must not be subtracted again.
  - README: an earlier SSRN record, 7200778, holds the numbers of an earlier calculation.
  - Exported report: a section with the MSL/RAD comparison (D 0.58×, H 0.75×, ⟨Q⟩ 1.31×), its conditions, limits and the model version.
  - PSTAR figures name their energies: 1.55 % at 10–1000 MeV; at 1–1000 MeV 4.03 % at 10 selected energies and 4.09 % over all PSTAR
    energies (`test/pstarFullGrid.test.ts`). Рис. 3 redrawn with these labels.
  - Silicon-to-water factors 1.21–1.45 described as a sensitivity check, not a confidence interval (METHODS §11.3, README, Рис. 8). Only
    `figures/stand` is redrawn; the print set is unchanged.
  - Comments and console labels no longer call the model or a comparison "validated".
  - Tests 855 → 866.
- Site redesign ("Scientific Editorial"): `index.html` is now five views (Workspace, Shield, Analytics, Validation, Talk) in
  English and Russian, light by default. Adds a 3D drawing of the shield (three.js, loaded on demand, labelled as an
  illustration, with an SVG fallback) and a presentation view. No computed number changed; the frozen numbers reproduce.
- Site wording: the RAD shortfall is no longer attributed "mainly" to secondary particles; the page now says that they may
  contribute substantially and that their share is not established. The cruise inputs are described as "not derived from the
  measured dose" instead of "set independently". Two-layer results on Analytics carry the unvalidated note, and Fig. 1 draws
  rough estimates dashed, like the other figures.
- Live self-checks: the two arithmetic identities (duration linearity, rate × days = total) are
  replaced by real invariants (zero thickness = free space; stopping power within the 2.5 %
  PSTAR tolerance); the checks moved to `src/ui/selfChecks.ts` and run in CI
  (`test/selfChecks.test.ts`).
- Site colophon: "Compared with NIST PSTAR … and NASA MSL/RAD measurements" (was "Validated
  against").
- Post-hoc evidence note `evidence/free_space_check_2026-12/`: the model GCR spectrum against
  AMS-02 and ACE/CRIS, and the silicon dose against published Geant4, CRaTER and RAD values.
  Section E adds HZETRN and Artemis-I flight data and softens the claim made in section C.
  No computed number changed.
- METHODS, README and the paper drafts now call untransported secondaries the main cause of the RAD
  absorbed-dose gap, not the whole of it, and cite the post-hoc Artemis-I check. The Russian draft docx rebuilt.
- Sources corrected (A1): the GCR spectrum is the DLR model of Matthiä et al. 2013, a modification of ISO 15390, not
  Badhwar–O'Neill; the density of liquid hydrogen is from PDG; that of liquid methane is marked `SOURCE UNVERIFIED`. The
  Z ≥ 9 comparison with ACE/CRIS is described with its limits (post hoc, not fully independent).
- Site: a notice when the shield is thicker than the depth where half of the dose equivalent comes from nuclei that would
  have collided (A2). A thickness that is negative or not a number now raises an error instead of hiding the notice.
- П3 (A3): `npm run validate:preflight`, a blind check of the inputs; a draft record no longer prints model/measurement
  ratios; two optional rules, off until an addendum names them. П3 still has no data.
- A4: proposal of a preregistration for П4, not adopted. A5: map script and digitisation tool; no map, no reference data.
- Tests 780 → 845. No computed number changed; the frozen numbers reproduce.
- README: Grade 11; "Built independently" replaced and the AI disclosure corrected, also in `paper/paper.md`; the header comment of `data/gcr/matthia2013.ts` corrected (comment only).
- METHODS §10.3 and `JUDGE_PREP.md` no longer say that every constant has a source: r₀, b and the density of liquid methane do not. The
  untested sentence about how a fitted model would behave is removed. README: the roles of the author and of the AI in more detail; English name of the school.
- Wording agreed with the author; it replaces the "main cause" wording above. Untransported secondaries may contribute substantially to the RAD
  absorbed-dose gap; neither their share nor the remainder is quantitatively established.
- The repository copies of the SSRN paper (Markdown, PDF, abstract) are unchanged in this release. They attribute the gap to secondaries more
  firmly than the evidence allows; README says so.
- `evidence/free_space_check_2026-12/`: the entered numbers compared again with their sources; two values known only second-hand removed.
- Site: the spectrum label said "BON" (Badhwar–O'Neill); it now names the DLR model of Matthiä et al. 2013, based on ISO 15390. Label only.
- Conditions of the RAD comparison: no longer called independent or fixed in advance. The first comparison (17 June 2026) used W ≈ 30 and
  16 g/cm²; W = 47.50 replaced W ≈ 30 on 9 October 2026, which lowered the agreement in dose. The depths 2.5/9/54 g/cm² were chosen by the author before
  the first comparison, by the author's statement of 24 December 2026; git first shows them on 9 October 2026.
- By the author's statements of 24 December 2026: no AI tools other than Claude Code and the Claude desktop application were used, and the
  author personally transferred the NIST PSTAR values for all five materials by hand.
- П3 pipeline tests support a shallow git history.
- Status of A4 and A5 stated more exactly; register of open scientific questions added (`research/OPEN_SCIENTIFIC_QUESTIONS_REGISTER.md`).
  A3, A4 and A5 are not finished. No computed number changed.

## [audit] — branch `audit/physics-review`, merged in PR #3 (2026-11-28)
- Physics, documentation and test audit (`AUDIT.md`); no computed number changed.
- Geometry described as a uniform spherical shell (was "1-D slab"); the METHODS worked example
  compares with the PSTAR electronic value 7.286 (+0.06 %), not the total 7.289.
- Tests 190 → 221: hand-checked values, data fingerprints, invariants, regression pins
  (closing nine mutants that had passed CI), Monte-Carlo and geometry checks.
- Latent wrong-input cases now raise errors (range-table cache key, Z = 1 with A ≠ 1, W < 0).
- Monte-Carlo input uncertainty (`evidence/uq_mc/`) and a solid-angle shielding-distribution
  bound (`evidence/shell_distribution/`), both with assumptions fixed before the run.
- Fragmentation mode: protons removed by nuclear interactions are counted as lost, documented
  as an author decision.
- SSRN paper text brought in line with the code; reproducible PDF build
  (`scripts/build_ssrn_pdf.ts`).

## [paper1-v1.0.1] — 2026-10-17 (`491b488`)
- Archived on Zenodo (doi:10.5281/zenodo.23433384). No computed number changed since v1.0.0:
  metadata, documentation, and the wording of the RAD panel text in `src/ui/main.ts`.

## [paper1-v1.0.0] — 2026-10-14 (`e38c9fc`)
- Cruise solar modulation W = 47.50 derived from the Oulu neutron-monitor record, SEP days
  excluded (was W ≈ 30, not reproducible from its own derivation): D 0.264 (0.58×),
  H 1.318 (0.75×), ⟨Q⟩ 4.995 (1.31×) against MSL/RAD.
- GCR-flux input uncertainty ±14 % → ±20 % (Norbury et al. 2018, hydrogen full spectrum);
  band ±14.6 % → ±20.5 %.
- Numeric freeze `0130722`; `scripts/reproduce_paper1.ts`; NIST ASTAR helium tables.

## [v2.3] — 2026-07-18 (`a104673`)
- Standalone Methods page rendering `METHODS.md` in-app.
- Provenance footer (build commit, build time) driven from a single source.
- Print/export of the dosimeter charts.
- Header version label now derives from one source instead of a hardcoded string (`d3f6594`).
- Internal notes consolidated into `README.md` / `METHODS.md` (`e22ef18`).

## [v2.2-rigor] — 2026-07-16 (`758239f` … `a21f2a5`)
- **Phase A:** propagated input-uncertainty band (`src/validation/uncertainty.ts`) — GCR flux
  ±14 % ⊕ stopping power ±4 % ⊕ this run's computed PSTAR deviation ≈ 14.6 %, all from cited
  sources; explicitly excludes model-form error. (Changed to ±20 % / ≈ 20.5 % in paper1-v1.0.0.)
- **Phase B:** sensitivity panel computed from the already-cached curves.
- **Phase C:** literature comparison table with verified values only; unavailable cells are
  marked *not available* rather than estimated.
- **Phase D:** structured limitations table (omission / direction / magnitude / source).
- **Phase E:** `METHODS.md` — every equation and constant, plus a hand-checkable worked example.
- **Phase F:** `JUDGE_PREP.md` — honest answers to hard questions.
- Test count corrected 107 → 111 after audit (`ffc3d01`).

## [v2.2] — 2026-07-15 (`c804d63`)
- Continuous solar-modulation slider (Matthiä W, 0–130) replacing the MIN/MAX toggle.
- Dose-spectrum chart, dH/dlog₁₀T per decade.
- Five automated physics self-checks running live in the worker on every configuration change.
- Absorbed-dose gap quantified against the measured cruise neutron component (`53438e3`).

## [v2.1] — 2026-07-14 (`5ff323e`)
- Organ depth-dose estimates (skin / eye lens / blood-forming organs) via the existing
  multi-layer path — no new physics.
- Shareable URL encoding the full configuration.
- Plain-text report export containing only numbers computed in the session.

## [v2.0] — 2026-06-28 (`a7f6378` … `68955cb`)
- Multi-layer shielding (`src/dose/multiLayerDose.ts`), clean rewrite; reduces to the
  validated single layer at the single-layer limit (< 0.5 %, tested). Labelled unvalidated beyond that limit.
- Two-layer shielding UI (structural + inner lining).
- Mission presets (Mars Cruise / Lunar Gateway / Artemis Transit / Custom), labelled
  illustrative rather than as spacecraft specifications.
- Cumulative dose-over-mission timeline chart.

## [v1.1] — 2026-06-27 (`1cd0466` … `0f52b02`)
- Liquid hydrogen shield added — per-mass GCR optimum, 0.03 % maximum deviation vs NIST PSTAR
  above 10 MeV.
- Methane shield added — hydrogen-richer than polyethylene, 0.34 % above 10 MeV.
- Full five-material ranking tested as a monotonic model property (not a measurement)
  (H₂ < CH₄ < polyethylene < water < aluminium at every tested areal density).
- Ranking surfaced in the report plot and the on-page validation panel.

## [v1.0] — 2026-06-19/20 (`50f4227` … `92aef6a`)
- Deployed to GitHub Pages; MIT licence added; project-structure map.
- Deployed-build integrity verification harness.
- Always-on validation strip in the UI.
- Unsupported "OLTARIS reference data" claim removed; real validation sources cited (`0da0500`).
- Accessibility: `--dim` text contrast raised to WCAG AA (`92aef6a`).

## [v0.9] — 2026-06-18 (`b540f89`)
- Fragmentation toggle wired into the UI; in-app validation panel; continuous integration.

## [v0.1] — 2026-06-17 (`bc3326c`)
- Initial commit: physics core (Bethe–Bloch + Sternheimer, CSDA range, ICRP-60 Q(L),
  z_eff² heavy-ion scaling, Matthiä 2013 GCR), dose pipeline, NIST PSTAR validation.

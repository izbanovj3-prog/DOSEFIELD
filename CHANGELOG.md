# Changelog

All notable changes to DOSEFIELD. Dates are the dates of the commits on `main`.

Versions below v1.0 were developed before tags were introduced; the tags were created
retroactively against the commits listed here, and the SHA is given for each so the mapping is
auditable.

## [v2.3] — 2026-07-18 (`a104673`)
- Standalone Methods page rendering `METHODS.md` in-app.
- Provenance footer (build commit, build time) driven from a single source.
- Print/export of the dosimeter charts.
- Header version label now derives from one source instead of a hardcoded string (`d3f6594`).
- Internal notes consolidated into `README.md` / `METHODS.md` (`e22ef18`).

## [v2.2-rigor] — 2026-07-16 (`758239f` … `a21f2a5`)
- **Phase A:** propagated input-uncertainty band (`src/validation/uncertainty.ts`) — GCR flux
  ±14 % ⊕ stopping power ±4 % ⊕ this run's computed PSTAR deviation ≈ 14.6 %, all from cited
  sources; explicitly excludes model-form error.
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
- Multi-layer shielding (`src/dose/multiLayerDose.ts`), clean rewrite; reduces exactly to the
  validated single slab at the single-layer limit. Labelled unvalidated beyond that limit.
- Two-layer shielding UI (structural + inner lining).
- Mission presets (Mars Cruise / Lunar Gateway / Artemis Transit / Custom), labelled
  illustrative rather than as spacecraft specifications.
- Cumulative dose-over-mission timeline chart.

## [v1.1] — 2026-06-27 (`1cd0466` … `0f52b02`)
- Liquid hydrogen shield added — per-mass GCR optimum, 0.03 % maximum deviation vs NIST PSTAR
  above 10 MeV.
- Methane shield added — hydrogen-richer than polyethylene, 0.34 % above 10 MeV.
- Full five-material ranking validated as a monotonic property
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

---
title: 'DOSEFIELD: a transparent 1-D deep-space radiation dose and shielding model with source-traceable constants'
tags:
  - TypeScript
  - space radiation
  - galactic cosmic rays
  - radiation shielding
  - dosimetry
  - stopping power
  - reproducible research
authors:
  - name: Zhanbolat Izbanov
    orcid: 0000-0000-0000-0000   # TODO: register a free ORCID at https://orcid.org and replace
    affiliation: 1
affiliations:
  - name: RFMSH, Almaty, Kazakhstan
    index: 1
date: 28 November 2026
bibliography: paper.bib
---

# Summary

`DOSEFIELD` computes the ionizing radiation dose received behind a shield in deep space.
It takes a parametric galactic cosmic ray (GCR) spectrum, transports it through a shield of
the same areal density in every direction (a uniform spherical shell, one or more material
layers), straight-ahead along each ray in the continuous-slowing-down approximation (CSDA), and returns absorbed dose
and ICRP-60 dose-equivalent in water, together with the mean quality factor and the per-species
breakdown. The physics core is a small TypeScript library: Bethe–Bloch electronic stopping power
with the Sternheimer density effect [@pdg2024; @sternheimer1984], CSDA range by numerical
integration, Barkas effective-charge scaling for heavy ions [@barkas1963], the Matthiä DLR
parametric GCR spectrum for $Z = 1\ldots28$ [@matthia2013], the ICRP-60 quality factor
[@icrp60], and an optional Bradt–Peters projectile-fragmentation mode [@bradt1950].

The library is wrapped by a browser dosimeter that recomputes the full pipeline off-thread on
every control change, so the same functions the test suite imports are the ones that produce
every number a user sees. There is no second implementation to drift.

# Statement of need

Production space-radiation transport codes — HZETRN/OLTARIS, GEANT4/PLANETOCOSMICS, PHITS — are
three-dimensional, well validated, and effectively opaque to a reader without institutional
access, installation effort, and domain training. Teaching, prototyping, and independent
scrutiny of shielding trade-offs all suffer from that gap: a student or engineer who wants to
know *why* hydrogen-rich shields win, or *how much* of a dose estimate rests on the assumed
solar modulation, currently has no small, inspectable tool to interrogate.

`DOSEFIELD` is built for that gap, under one governing constraint: **no parameter is fitted to
any validation target**. Constants are transcribed from cited sources [@codata2018; @pstar]
(the original source is not confirmed for two constants of the optional fragmentation mode and for the density of
liquid methane, which does not enter any dose), and the comparison conditions against flight data come from the mission
literature and the Oulu neutron-monitor record, not from the measured dose. The solar modulation was corrected after the
first comparison (from W ≈ 30, which its stated derivation did not reproduce, to 47.50), which lowered the agreement in
dose. Disagreements are reported at full size rather than absorbed into tuning. This makes the package usable as a reference implementation and as a
teaching object: each approximation is labelled in the code, in the generated report, and in the
user interface.

# Design and implementation

The package deliberately separates a domain core from its presentation. `src/physics/` and
`src/dose/` are framework-free modules with no browser dependency; `src/ui/` is a thin consumer
that only marshals inputs and renders results, and `src/validation/` exposes a single
`computeValidationSummary()` entry point shared by the test suite, the report generator, and the
live interface. Extending the material set requires adding one data file: the stopping-power
test is data-driven and generates its own pass/fail cases for any new material.

Scope is bounded on purpose. `DOSEFIELD` transports primary ions and, optionally, their
projectile fragments; it does not produce secondary charged particles, target fragments or neutrons, and it is not
a reimplementation of a full transport code. That boundary is stated in the README, in
`METHODS.md`, and in the interface itself.

# Validation

The archived version `paper1-v1.0.1` has 190 automated tests, run in continuous integration. They check the software:
that the code reproduces its own numbers and stays within the set tolerances. Passing them does not show that the physics
of the model is correct. They include a data-driven comparison against NIST PSTAR proton stopping-power tables [@pstar]: the maximum
deviation is 1.55 % above 10 MeV across five low-Z materials, and 4.03 % including the 1–10 MeV
region where the omitted shell correction dominates. Against the MSL/RAD Mars-cruise
measurement [@zeitlin2013; @guo2015], evaluated at conditions not derived from the
measured dose (solar modulation W = 47.50 from the Oulu neutron-monitor record, SEP days
excluded; 16 g/cm² aluminium), the model returns 0.58× the measured absorbed dose, 0.75× the
measured dose-equivalent, and 1.31× the measured mean quality factor. An absorbed-dose shortfall is
expected from the omitted secondary production, which may contribute substantially to it; neither that share nor the
remainder is quantitatively established. The shortfall is reported, not corrected; the test suite asserts its *direction*, so any change that closed the gap by tuning would fail CI.

# Research use

The package underlies a preprint analysing the structure of that disagreement. Using contemporaneous
in-cruise neutron measurements [@koehler2015], the preprint attributes most of the missing absorbed dose to secondary
charged particles rather than neutrons; this is an inference by exclusion, not a calculated or established result. That preprint is
disclosed here as a related publication; this paper does not report its results.

# AI usage disclosure

Generative AI (Anthropic Claude, accessed via Claude Code and the Claude desktop application,
2026) was used throughout development for code generation, refactoring, test scaffolding,
finding and comparing sources, documentation drafting, and copy-editing of this paper. By the
author's statement, no other AI tools were used in the development. The human
author set the direction of the research, made the scientific decisions — in particular the
prohibition on fitting any parameter to a comparison target and the decision to report the
absorbed-dose gap rather than close it — and is responsible for the project. The author has not
independently checked every AI-assisted output. The numerical results in this paper were recomputed
by executing the code; automated tests show reproducibility and internal consistency, not that the
physics is correct.

# Conflicts of interest and funding

The author declares no conflicts of interest. No funding was received for this work.

# References

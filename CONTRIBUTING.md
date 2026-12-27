# Contributing to DOSEFIELD

Thanks for looking. DOSEFIELD is a scientifically-honest 1-D deep-space radiation dose and
shielding model, and contributions are welcome — but this project has one rule that overrides
every other consideration, so please read it before opening a pull request.

## The one non-negotiable rule

**No parameter may be fitted to a validation target.**

Physical constants in this repository come from cited sources; the few whose origin is not established are marked
as unverified (METHODS §10.1). Nothing is
adjusted to improve agreement with NIST PSTAR, MSL/RAD, OLTARIS, or any other reference.
Loosening a test tolerance to make a failure go away counts as fitting and will be rejected.

If a change improves agreement with a measurement, the pull request must explain *which physics*
produced the improvement. "It matches better now" is not an explanation.

Corollaries:

- The absorbed-dose gap versus MSL/RAD (0.58× at W = 47.50) is a documented scope limit, not a bug. Pull
  requests that close it with a correction factor will be declined. Closing it legitimately
  requires secondary-particle transport, which is out of scope (see `README.md`, Limitations).
- Every approximation must be labelled — in the code, in the generated report, and in the user
  interface. An unlabelled approximation is a defect.
- Report only numbers computed by the current run. Do not copy a figure from a README, a
  comment, or a previous session into new code or documentation without re-running it.

## How to contribute

1. **Open an issue first** for anything beyond a typo. Describe what you want to change and,
   for physics changes, cite the source you intend to use.
2. **Fork, branch, and open a pull request** against `main`.
3. **Keep the test suite green.** `npm run typecheck && npm test` must pass. If your change
   alters a computed value, update the affected test with the new value *and* explain in the
   PR why the physics changed.
4. **Add tests for new physics.** The stopping-power suite is data-driven: adding a material
   dataset under `data/pstar/` automatically generates its own pass/fail cases.

## Development setup

```bash
npm ci
npm run typecheck        # tsc, both configs
npm test                 # vitest, full suite
npm run validate:phase1  # ... through validate:phase5, headless PASS/FAIL gates
npm run report           # regenerates report/DOSEFIELD_report.md and its plots
npm run dev              # local dosimeter UI
```

## Adding a shield material

Materials must be compared with NIST PSTAR (stopping power) before they ship.

1. Generate a proton stopping-power table for the material from the NIST PSTAR web interface
   (it is CGI-only, so the table has to be pasted in by hand).
2. Add it as `data/pstar/<material>.ts` and register it in `data/pstar/index.ts`.
3. Add the material's ⟨Z/A⟩, mean excitation energy, density and Sternheimer parameters to
   `src/physics/materials.ts`, citing the source for each.
4. Run `npm test`. The data-driven suite will report the deviation.
5. **High-Z materials will fail.** This engine omits shell corrections, so the error grows with
   Z: above 10 MeV it is 6.19 % for lead and 2.50 % for titanium against a 2.5 % gate (1.55 % for
   aluminium; recomputed by `test/highZRejection.test.ts`). Only low-Z materials qualify, and a
   material that does not pass is not shipped.

## Reporting bugs

Open an issue with: the inputs (material, areal density, modulation parameter W), the value you
got, the value you expected, and where the expected value comes from. Physics disagreements are
welcome and are the most useful kind of issue this project can receive.

## Support

This is a single-maintainer project. Issues and pull requests are read, but response time is
best-effort and may be measured in weeks. Security-relevant reports and correctness reports take
priority over feature requests.

## Governance

Decisions are currently made by the maintainer (@izbanovj3-prog). If the project attracts
sustained outside contribution, this section will be replaced with a written governance model.

## Licence

By contributing you agree that your contributions are licensed under the MIT Licence, the same
terms as the rest of the repository.

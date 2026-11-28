# JOSS readiness — gap analysis

Internal working document. Not part of the JOSS submission.

Assessed 29 July 2026 against the JOSS pre-review screening criteria
(<https://joss.readthedocs.io/en/latest/submitting.html>).

**Verdict: not submittable yet. Earliest eligible date is 17 December 2026**, six months after
the first public commit (`bc3326c`, 2026-06-17). Submitting before then is an automatic desk
rejection, not a judgement call.

## Hard gates

| # | Gate | Status | What closes it |
|---|---|---|---|
| 1 | Repository public > 6 months, active development spanning that period | **FAIL** — public since 2026-06-17 (6 weeks) | Time. Earliest submission 2026-12-17. |
| 2 | Demonstrated research impact — evidence the software is used for research | **PARTIAL** | Post the SSRN preprint; cite the repository in it; link the preprint from `README.md`. Aspirational statements do not count. |
| 3 | Good open-source practices — for a solo project, *multiple* signals required | **PARTIAL** | Have: commit history, tests, CI, documentation, and now `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `CHANGELOG.md`, `CITATION.cff`, stated support/governance. Missing: **tagged releases**, **public issues**. |
| 4 | Iterative development over time, not one burst | **AT RISK** — all 42 commits fall in 2026-06-17 … 2026-07-18 | JOSS runs automated commit-distribution checks. Needs genuine activity spread across August–December. |

## Also required

- **AI usage disclosure** — drafted in `paper/paper.md`. Must stay accurate; update it if the
  tooling changes. Incomplete disclosure is treated by JOSS as an ethics breach.
- **ORCID** — `paper/paper.md` and `CITATION.cff` carry placeholders. Register free at
  <https://orcid.org> and replace both.
- **Packaging to community standards** — `package.json` is `"private": true` with no `main`,
  `types`, or `exports` field, so the physics core cannot be installed and used as a library.
  A reviewer will raise this. Either publish the core to npm or add proper export entry points
  and document library usage.
- **Web-application scope** — JOSS treats browser tools as in-scope only if they expose a core
  library or show rigour in domain modelling and testing. DOSEFIELD satisfies both
  (`src/physics` + `src/dose` are framework-free; 111 tests in CI). This is argued explicitly in
  the paper's *Design and implementation* section; keep that separation intact.
- **Related-publication disclosure** — the SSRN preprint must be declared at submission.

## Plan, August – December 2026

- **Now:** create the retroactive tags listed in `CHANGELOG.md`
  (`git tag -a v2.3 a104673 -m "v2.3"`, etc.) and push them (`git push --tags`). Cut a real
  GitHub Release for the newest one.
- **Now:** open public issues for the known roadmap and limitations — SPE (solar particle event)
  mode, additional PSTAR materials, npm packaging, library API docs. Working in the open is the
  point; a clean tracker with zero issues is a negative signal, not a positive one.
- **Monthly, Aug–Dec:** land at least one substantive change per month and close the
  corresponding issue. This is what gate 4 is measuring. Sporadic small commits will not fix a
  history that is otherwise one burst.
- **After the SSRN preprint is live:** add it to `README.md` and to the paper's *Research use*
  section with its DOI.
- **December:** re-run this checklist, verify all gates, then submit at
  <https://joss.theoj.org/papers/new>.

## Honest risk assessment

Even with every gate closed, gate 2 (*demonstrated research impact*) remains the weakest point.
JOSS states plainly that it will not publish papers advertising software that is not yet used in
research. One preprint by the sole author is the minimum acceptable signal, not a strong one.
The strongest thing that could happen between now and December is a second party using
DOSEFIELD and saying so in public.

# PROPOSAL ONLY: corrections to the SSRN preprint

**Status: local draft for the author. Nothing here has been submitted.** `DOSEFIELD_SSRN_Paper.md`, `DOSEFIELD_SSRN_abstract.txt`
and the PDF are unchanged. The preprint is public (doi:10.2139/ssrn.7202101). Only the author can decide to revise it.
The numbers of the model do not change. Only the claims do.

## Title

- Now: *DOSEFIELD: A Transparent 1-D Deep-Space Radiation Dose and Shielding Model Validated Against NIST PSTAR and MSL/RAD Without Parameter Fitting*
- Proposed: *DOSEFIELD: A Transparent 1-D Deep-Space Radiation Dose and Shielding Model Compared with NIST PSTAR and MSL/RAD Without Parameter Fitting*
- Why: PSTAR is itself a calculated reference that uses the same mean excitation energies. MSL/RAD is one comparison, in which the
  model gives 0.58 of the absorbed dose.

## Text

| Place | Now | Proposed | Why |
|---|---|---|---|
| Abstract (both files) | "the model ranks five shield materials strictly by hydrogen content (…) at every thickness tested" | "in its central values the model ranks five shield materials in the order of hydrogen content (…) at every thickness tested; with an independent ±4.3 % stopping-power error per material this order survives in 82.7–85.5 % of draws, so polyethylene and water are not resolved" | П1 was falsified |
| Abstract | "liquid hydrogen reduces dose-equivalent by up to 44.2 %" | add "(at 40 g/cm², primaries only)" | 44.2 % holds only there |
| Abstract | "widens polyethylene's advantage … to 33.3 %" | add "in this model; correcting its known simplifications one at a time or together gives 26–33 %" | sensitivity range, not an interval |
| Abstract | "that shortfall is mainly model-form error from un-transported secondary production" | "by exclusion, that shortfall is attributed mainly to un-transported secondary production, whose dose is not calculated here" | the secondary dose was never computed |
| § 3.2, title | "MSL/RAD cruise validation" | "Comparison with the MSL/RAD cruise measurement" | one comparison |
| § 3.2, paragraph on Artemis I | "63–79 % of the silicon deficit" | add "(four central estimates, not an interval; RAD's own ±23 µGy/day alone moves them to 52–98 %)" | the spread was read as an uncertainty |
| § 3.3 | "The ordering is exactly the ordering by hydrogen content" | "The central values follow the order of hydrogen content" | as above |
| § 3.3 | "The primaries-only figures understate the real advantage … they destroy heavy primaries faster per unit mass" | "Heavy primaries interact sooner per unit mass in hydrogen-rich shields. This interaction probability does not by itself give the dose of the secondary field, which is not modelled" | separates interaction probability from dose |
| § 3.3 | the iron mean free paths | add "calculated; the formula is 1.2–1.85 times the cross sections measured on hydrogen (arXiv:1102.2848, Table IV; arXiv:0812.0236, Tables 1–2)" | independent data |
| Keyword | "model validation" | "model comparison" | consistent with the title |

If the deficit budget (55.0 %) is added to a revision, state the silicon-to-water factor with it: 55 % at 1.38; 37–60 % for factors from 1.21 to 1.45.

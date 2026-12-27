# Judge prep — hard questions, honest answers

Internal preparation document (in the repo, deliberately not linked from the site UI).
Every number below is either computed by this repo's code (reproducible via the commands in
README §Run locally) or carries a citation. If a claim here ever drifts from what the code
computes, the code wins — rerun it.

---

## Top 15 — short answers (Daryn, December 2026)

Two or three sentences each; the long answers below and `rknp/jury_defense_sheet.md` §0 (Russian, the
version for the stage) carry the detail. Numbers come from the committed JSON files
(`evidence/paper1_results_0130722.json`, `evidence/daryn/*/results.json`).

1. **The site shows 1.96, the paper 1.32, RAD measured 1.75 mSv/day — which is it?**
   Three different quantities. 1.96 is the model at the site's default setting (Al 10 g/cm², solar
   minimum W = 0, primaries only); 1.32 (1.318) is the same model at the MSL/RAD conditions (Al 16 g/cm²,
   W = 47.50); 1.75 ± 0.30 is the RAD measurement. Only 1.32 vs 1.75 is a comparison: ratio 0.75.
2. **0.58× of the measured absorbed dose — a failed validation?**
   It is one external comparison, not a validation, and the absorbed dose misses the measurement by 6.1σ. The model
   transports primaries only, RAD measured the whole field inside the spacecraft including secondaries from the hull. So a
   low D and a high ⟨Q⟩ (1.31×) are the expected directions, but the size of the secondaries' share is not established.
   The gap is measured and budgeted (Рис. 8), not tuned away.
3. **How do you know the gap is secondaries?**
   Not directly — the secondary contribution is not computed here, and I say so. By exclusion: neutrons,
   input uncertainty and uneven shielding together close only 45.0% of the 0.194 mGy/day deficit; the
   remaining 55.0% is compatible with secondary charged particles and target fragments. That 55.0% holds for RAD's
   silicon-to-water factor of 1.38, the one used here. As a sensitivity check, the factors of other studies (1.21, 1.24, 1.30,
   1.33, 1.45: other detectors, fields and conditions) give 37–60%, and below about 1.32 it is under half. That spread is not
   the uncertainty of the RAD factor or a confidence interval. So the remainder is not uniquely determined. A separate
   post-hoc check in silicon (332 vs 216 µGy/day, `evidence/free_space_check_2026-12/`) scales Artemis-I
   flight data to RAD's shielding: four variants give 63–79% of the gap, an older slab calculation 41–60%. That is a
   spread of central values, not an interval: RAD's own error alone moves it to 52–98%. The two percentages answer
   different questions: 55.0% is what is left after upper bounds for other causes; 63–79% is a direct, post-hoc
   estimate of the secondaries. Only the threshold "remainder above 50%" was pre-registered, for D = 0.458.
4. **Why was П1 falsified?**
   П1 predicted that H₂ < CH₄ < PE < water < Al holds in at least 95% of draws when every material has
   its own ±4.3% stopping-power uncertainty. It held in only 82.7–85.5%, because the model separates
   polyethylene and water by just 1.4–3.3% in H. The share depends on the assumed error (at ±2% it would be about
   98–99%) and is not the probability that the order is right. So "PE beats water" is not resolved at the 95% level;
   "hydrogen-rich beats aluminium" is robust to this error.
5. **Isn't a falsified hypothesis a weakness?**
   No — pre-registration exists so that a prediction can fail: the 95% threshold was committed before the
   run (`651e99b`) and never changed. The falsification narrowed the claim to what the model supports.
6. **Why not 3-D / Monte Carlo transport like GEANT4 or HZETRN?**
   The question is how much dose primary slowing-down alone explains, and a 1-D model answers it in a
   form a judge can recompute by hand. A full code would answer a different question, and better: the total
   dose with secondaries. Uneven shielding was tested separately (20 runs) and adds at most 0.019 mGy/day.
7. **What is new compared with OLTARIS/HZETRN?**
   Not the physics — the equations are cited, and OLTARIS with secondaries is more complete. What is new
   is checkability: constants traced to sources (except r₀, b and the methane density), nothing fitted, hypotheses committed before the
   runs, and the RAD gap split into parts quantitatively; anyone can recompute it from the code and git.
8. **How do I know nothing was fitted to RAD?**
   Constants with an established source predate the comparison; W = 47.50 comes from the Oulu monitor record and 16 g/cm² from Guo
   et al. 2015, not from the measured dose. W was not fixed in advance: the first comparison used W ≈ 30, and the
   correction to 47.50 came later and lowered the agreement. One function computes every number on the site and in the paper, CI reruns it on every
   push, and a direction test fails if D is ever pulled toward the measurement.
9. **How can I check the pre-registration came first?**
   In git: each `prereg/NN_*.md` is committed before the code and results (commits in table 6 of the
   paper). `npm run prereg:check` verifies the order — "8 пререгов, 0 аддендумов" — and every
   `results.json` records the code commit, the seed and a clean-tree flag.
10. **Why statistics for a deterministic model?**
    The statistics are about input uncertainty, not noise: GCR flux, stopping power, W and thickness are
    known only to within published errors. Monte Carlo propagates them to dose; Sobol indices rank them —
    GCR flux dominates (total index 0.904 and 0.852).
11. **What does "П2 confirmed" mean?**
    Only that input uncertainty and uneven shielding do not close the D gap: the largest of 8000 draws is
    0.424 mGy/day, of 20 geometry runs 0.283, against 0.458 measured. It does not compute, or prove the
    size of, the secondary contribution.
12. **Why is П3 untested?**
    It needs the published Liulin-MO / ExoMars TGO data (Semkova et al. 2018) and the Oulu record for that
    window; the pre-registration says the author enters them from the source, with page and table, and
    they are not to be invented. The check is coded and tested; the plan is `evidence/daryn/P3_status.md`.
13. **±20.5% or ±19.0% / 16.1% — which uncertainty is right?**
    ±20.5% is the nominal quadrature sum, each published accuracy treated as 1σ; the pre-registered
    Monte Carlo gives a 68% half-width of 19.0% and 16.1%, so the nominal band is slightly conservative.
    Neither closes the D gap: input error alone does not explain it. The untransported secondaries may contribute
    substantially, but neither their share nor the remainder is quantitatively established.
14. **What is the practical conclusion?**
    Hydrogen-rich materials beat aluminium: at equal areal density liquid hydrogen by up to 44.2% (at
    40 g/cm²), polyethylene by 11.6% at 20 g/cm². That survives input uncertainty; "PE beats water" does not
    (П1); and it is a primaries-only model result, not a measurement.
15. **What did you do and what did the AI do?**
    `[AUTHOR WRITES THIS — 2–3 sentences]` Keep four things apart: what I decided and can explain (name only what is
    true); what I wrote with an AI assistant; what the assistant wrote and I checked; and that I answer for every
    scientific claim. The exact split cannot be reconstructed from git: some AI commits carry my signature. Fill in
    `AI_USAGE_LOG.md` §1–§2 first; they are still empty, so do not cite them as a record of my decisions yet.

---

**Q: Your absorbed dose is 0.58× of what NASA measured. Why doesn't that disqualify the model?**

Because the gap is *the finding*, not a defect I failed to fix. The model transports GCR
primaries (plus simplified projectile fragmentation) and deliberately omits the secondary
particles produced inside the spacecraft shell. That omission may contribute substantially to the
gap, but its share is not established, and input errors and the silicon-to-water factor also enter it: 0.264 vs 0.458 mGy/day (at W = 47.50, derived from the Oulu neutron monitor with the
same SEP events excluded as in the dose average). Its structure is consistent with the explanation — the dose-equivalent
gap is *smaller* (1.318 vs 1.75 mSv/day, 0.75×) because the model *over*-predicts ⟨Q⟩ (4.995 vs 3.82) for the same physical reason (no
fragmentation softening), and the two errors partially cancel in H = ⟨Q⟩·D. Do not add
that a fitted model would look different: that was never tested.
Do not excuse the gap with the 2016 MSL/RAD modeling workshop. Its preface does say that "differences
of factors of two are not uncommon" (Hassler & Norbury 2017, LSSR 14:1–2), but it compares transport codes
with RAD on the *Martian surface*, not on the cruise, and does not say which quantity it means there.

**Q: How do I know you didn't fit anything to the RAD measurement?**

Three structural defenses, all checkable in the repo history:
1. Every physical constant traces to a citation that predates the comparison, except r₀ and b of the
   fragmentation cross-section and the density of liquid methane, whose origin is not established (CODATA,
   ICRU/NIST, ICRP-60, Matthiä 2013 coefficients transcribed verbatim from the reference
   implementation). The cruise modulation W = 47.50 is derived from the mean Oulu neutron-monitor
   count rate over the Zeitlin et al. 2013 averaging window, excluding the same five SEP events
   that the dose average excludes, via the Matthiä relation (SEP-masked full-cruise mean W = 49.88
   as a check; unmasked 49.50 and 51.47 reported alongside) — not adjusted to fit. An earlier value, W ≈ 30, turned out not to be
   reproducible from its own stated derivation (a counts/s vs counts/min units error); correcting
   it *lowered* the agreement, and the correction is documented rather than hidden.
2. The CI pipeline reruns *all* the model checks (NIST stopping power, shielding trend,
   RAD comparison) on every push; the validation panel on the site, the generated report, and
   the deployed-build check all read one function (`computeValidationSummary`) — there is no
   second copy of any number to quietly edit.
3. The git history contains three *rejected* "improvements" that would have closed gaps
   dishonestly (ICRP-60 wT as organ-dose multipliers; a force-field φ(MV) reparametrization
   requiring endpoint tuning; a parametric "neutron correction" table whose factors were
   reverse-engineered to land on the RAD number and whose material ordering was physically
   inverted). Two of them are documented in a commit message with the physics reason: wT in
   `5ff323e` (v2.1), the φ(MV) slider in `c804d63` (v2.2). The neutron-correction table is not
   named in any commit message (checked 2026-11, `git log --all`) — do not claim a commit for it
   unless you can show one.

**Q: Norbury et al. 2018 says your GCR model differs from AMS-02 by up to 22%. Why trust the dose?**

The uncertainty band on the site propagates the full-spectrum value, 20% (hydrogen; the bins are
14% <1.5, 5.3% 1.5–4, 22% >4, 2.7% 4–20 GeV/n; helium is ≤2.8% everywhere in the same
comparison) — it IS the input error budget, not a hidden flaw. Propagated in quadrature with the
ICRU-49 stopping-power accuracy, the dose-equivalent carries ±20.5%. The honest caveat I state
myself: AMS constrained H and He (and Li–O in Whitman et al. 2019); I *assume* the Z ≥ 9 spectra,
which carry most of the dose-equivalent, have comparable error. The checks that exist are limited:
the authors of the model report 7% for Si and Fe (ACE/CRIS) and 11% for Fe (HEAO-3-C2); my own post-hoc
check at 69–496 MeV/n agrees within 20% for 16 of 19 species, but Mg, Na and P are off by 31–35%, and most of
their flux lies above the instrument's range. The measured 1.75 mSv/day lies
*above* my W/shielding bracket (1.21–1.48 mSv/day), and above a three-bin shielding-distribution
check (at most 1.54 mSv/day). The untransported secondary field may contribute substantially to the remaining gap; input
errors (±20.5%) and RAD's own ±0.30 mSv/day are comparable to it, so H alone does not single out one cause.
No constant was fitted to close it.

**Q: Why a 1-D deterministic model instead of Monte Carlo?**

Scope, on purpose. The research question is: *how much of the deep-space dose problem is
explained by primary slowing-down alone, and how much genuinely requires secondary transport?*
A 1-D CSDA model answers that cleanly and transparently — every equation fits in METHODS.md
and a judge can verify a number by hand. The remaining 0.42× of absorbed dose is what the
model does not explain. The secondaries may contribute substantially to it, and input errors and the silicon-to-water
factor also enter; the split between them is not quantitatively established. Reimplementing HZETRN badly would answer neither question.

**Q: You omit shell, Barkas and Bloch corrections. How is Bethe-Bloch valid?**

Quantified, not assumed: against NIST PSTAR the implementation stays within 1.55% at 10–1000 MeV
(integration floor) and within 4.09% at 1–1000 MeV over all PSTAR energies (4.03% at the 10 selected ones) — the omitted corrections are exactly why
the error grows at low energy, and the report says so. The same test is what keeps high-Z
materials off the shield list, and since 2026-08-31 the numbers ship with it: the max deviation
above 10 MeV runs 1.55% for aluminium (Z=13), 2.50% for titanium (Z=22) and 6.19% for lead
(Z=82), against the 2.5% gate a shipped material must pass. Quote those, and quote them
carefully — lead fails decisively, titanium only marginally, sitting right on the line.

**Do NOT say "failed by a wide margin."** That phrasing came from much larger percentages that
this repository does not reproduce; it was retired when the PSTAR tables for Pb/Ti were actually
pulled in (`data/pstar/{lead,titanium}.ts`, `test/highZRejection.test.ts` — re-run any time).
If a judge presses on why low-Z anyway, the stronger answer is not about accuracy at all.
It is a property of the model, not a measurement: dose-equivalent falls monotonically with ⟨Z/A⟩, and lead's 0.396 is the
lowest of any material in the repo. Add that no lead dose figure is quoted, because the model
cannot reproduce lead's stopping power well enough to compute one.

**Q: Why does switching on fragmentation make the absorbed dose go *down* (0.264 → 0.221)?**

Two parts, both computed (`evidence/audit_2026-11/f1_proton_removal.out.txt`). About half of the
drop (50.7%) is protons: they are also removed by nuclear interactions (λ = 77.9 g/cm² in Al,
18.6% of them behind 16 g/cm²), and what such an interaction produces — secondary protons,
neutrons, target fragments — is exactly the field this model does not transport, so I count
them as lost instead of inventing a product. The rest is heavy ions breaking into lighter
fragments: the charge is conserved, but dose goes as z², and the fragments of iron carry only
about 0.65 of its z². Neither part adds the secondary dose RAD measures, so D cannot rise here.
If I kept the protons, D would be 0.243, ⟨Q⟩ 4.278 and the polyethylene advantage 30.4% instead
of 33.3% — I state that alternative rather than hide it. 33.3% is the central output of this mode, not a validated
value: the cross-section formula is 1.2–1.85 times too large for hydrogen, and with the simplifications I could test
removed the advantage is 26–33%.

**Q: Why ICRP-60 Q(L) instead of ICRP-103?**

To compare like with like: MSL/RAD reports dose-equivalent via LET-based Q, and ⟨Q⟩ = 3.82 ±
0.25 (Zeitlin 2013) is a Q(L) number. Using ICRP-103 radiation weighting would make the
headline comparison apples-to-oranges. It's a convention choice, stated in the UI.

**Q: The two-layer feature is unvalidated. Why ship it?**

Because it's labeled as exactly that, in the UI, at the point of use. It runs the same CSDA
engine and reduces to the single-layer result at the one-layer limit (0.05% in H and 0.13%
in D in primaries mode, exact with fragmentation; the test asserts <0.5%);
there is simply no NASA layered cruise measurement to validate a stack against. Shipping it
unlabeled would be dishonest; not shipping it would hide a genuinely useful engineering view.

**Q: How can a 1-D model claim organ doses?**

It claims organ *depth-dose estimates*, which is what they are: NASA's own shallow/eye/deep
convention (0.007 / 0.3 / 5 g/cm² water) — the body is one more slab through the same engine.
The panel's footnote states the approximation and points to HZETRN/OLTARIS for real organ
planning. Notably, the physically wrong shortcut (multiplying by ICRP wT) was proposed and
rejected — wT builds effective dose from organ doses, not the other way around.

**Q: Does a Mars trip exceed NASA's 600 mSv career limit?**

This work cannot say. The limit is set in *effective dose* (organ doses in a body, tissue weights, NASA's own quality
factor). RAD's estimate for the round trip, 0.66 ± 0.12 Sv, and the model's H are *dose equivalent* at a point. The
numbers are of the same size, which shows why shielding matters, but one does not test the other. The model has no body,
no organ weights and no secondary particles, so it cannot convert H to effective dose. The site draws 600 mSv as a mark
for scale and says this beside it.

**Q: What would falsify this model?**

Concrete things, all monitored: stopping power drifting outside the few-percent PSTAR
envelope (CI fails); the material ranking H₂<CH₄<PE<water<Al breaking at any tested areal
density (test #3b fails); dose-equivalent landing outside ~2× of MSL/RAD at the cruise
parameters, which are not derived from the measured dose; any of the five self-checks in the app going red (thick-shield
reduction, W-monotonicity, zero thickness = free space, H₂ < PE < Al, stopping power within the
PSTAR tolerance — the same function also runs in CI). Any of these is a real falsification, not a
tolerance to loosen — the integrity rules forbid widening a test to hide a failure. If asked:
until November 2026 two of the five were arithmetic identities that could not fail; they were
replaced by the zero-thickness and PSTAR checks.

**Q: What is the actual contribution here?**

A fully transparent, CI-gated measurement of how far primary-particle transport with cited constants gets
you on deep-space dose: stopping power to ≤1.55% of NIST, dose-equivalent to 0.75× of MSL/RAD
with the discrepancy examined but not fully explained (untransported secondary charged particles and target fragments may
contribute substantially, by an amount not established; measured neutrons are ~2–3% of the deficit in size — Köhler 2015), an
input-uncertainty budget built from published comparisons, and a tested, monotonic
material ranking of the model (a property of the model, not compared with a measurement) (hydrogen-rich beats aluminium; H₂ beats Al by up to
44.2% at equal mass, 40 g/cm², primaries only; robust to input uncertainty for hydrogen-rich vs Al, not for PE vs water — П1). Plus a reproducibility standard — every number on the site is computed
in the browser from the same code the tests gate.

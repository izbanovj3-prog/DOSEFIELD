---
type: registry
status: current
topic: claims
source_type: repository
last_reviewed: 2026-12-24
tags: [dosefield/validation, dosefield/claims]
---

# Claims Register

Look here before writing a claim in a text, on the stand or on the site.

## Supported, with these conditions

| Claim | Condition that must stay | Evidence |
|---|---|---|
| Stopping power agrees with PSTAR within 1.55 % | protons, ≥ 10 MeV, five materials | [[NIST PSTAR]] |
| The model gives 0.58 of RAD's D and 0.75 of its H | W = 47.50, 16 g/cm² Al, primaries, factor 1.38 | [[Reference Comparisons]] |
| Input errors and geometry do not close the D gap | as modelled; П2 | [03_mc_deficit](../../../evidence/daryn/03_mc_deficit/RESULTS.md) |
| Aluminium is the weakest of the five shields in the model | central values, a model result without secondaries | [02_ranking_robustness](../../../evidence/daryn/02_ranking_robustness/RESULTS.md) |
| No parameter was fitted to RAD or PSTAR | r₀ and b are still parameters of unknown origin | [METHODS.md](../../../METHODS.md) §10.3 |
| The published numbers reproduce | freeze `0130722` | [05_repeatability](../../../evidence/daryn/05_repeatability/RESULTS.md) |

## Uncertain: say it with the qualifier

| Claim | Label | Qualifier |
|---|---|---|
| Polyethylene is 33.3 % better than aluminium | model result | 20 g/cm², W = 0, fragmentation mode; sensitivity 26–33 %. Primaries mode: 11.6 % |
| Hydrogen is 44.2 % better | model result | 40 g/cm², W = 0, primaries only |
| Order H₂ < CH₄ < PE < water < Al | central values only | full order in 82.7–85.5 % of draws; П1 falsified |
| Secondaries fill the gap | `UNVERIFIED` as a calculation | inference by exclusion, supported post hoc |
| The remainder is 55 % | conditional | factor 1.38; 37–60 % for others |
| Secondaries explain 63–79 % of the gap | own post-hoc estimate | silicon, Artemis I; say also that an older slab calculation gives 41–60 %. Two calculations, not one interval |
| The heavy-ion spectrum was compared with ACE/CRIS | post hoc, not fully independent | the model's modulation was fitted to ACE/CRIS carbon; 69–496 MeV/n, one solar condition; Mg, Na and P differ by more than 20 % |
| H ratio 0.86 for factor 1.21 | derived observation | not a project result; assumes ⟨Q⟩ does not change |
| r₀ = 1.35 fm, b = 0.83 | `UNVERIFIED` | origin not confirmed |
| RAD's ⟨Q⟩ uses ICRP-60 | `UNVERIFIED` | project assumption |

## Do not write

| Wrong | Why | Instead |
|---|---|---|
| "validated against MSL/RAD" | one comparison with a large gap | "compared with" |
| "exceeds NASA's 600 mSv limit" | dose equivalent against effective dose | "600 mSv is a mark for scale" |
| "polyethylene is better than water" | the model does not separate them at the 95 % level | "not resolved" |
| "factors of two are normal" about the cruise | that paper is about the surface of Mars | leave it out |
| "three independent ratios agree with RAD" | H = ⟨Q⟩ × D, one instrument | "two measured quantities" |
| "RAD's H lies within the model's range" | it does not, since W was corrected | "1.75 is above 1.21–1.48" |
| "flux at Z ≥ 9 was never compared", or "is validated" | one limited comparison exists | "partly checked" |
| "the GCR spectrum is Badhwar–O'Neill" | it is the DLR model of Matthiä et al. 2013, a modification of ISO 15390; BO-10 is a different model | "DLR model (Matthiä et al. 2013)" |
| "П3 was tested", "П4 is a hypothesis of the project" | П3 has no data; П4 is a draft, not preregistered | "П3: ready, no data yet"; leave П4 out |
| "the model proves that secondaries …" | their dose was not calculated | "by exclusion" |
| "every constant is traced to a source" | r₀, b and the methane density have no established origin | "constants are cited, except r₀, b and the methane density" |
| "a model fitted to RAD would look different" | never tested | leave it out |
| "expert review", "independently verified" about the audits in this repository | the AI made the checks here; who wrote the readiness audit of 5 December is not recorded | "checked by the AI", "readiness audit" |
| "the author checked every AI result", "built independently" | the author says otherwise, 23 December 2026 | name the roles; add that tests do not show that the physics is correct |
| "the conditions of the RAD comparison were fixed in advance", "set independently" | the first comparison used W ≈ 30; 47.50 replaced it afterwards and lowered the agreement. The depths 2.5/9/54 g/cm² were chosen before the first comparison by the author's statement only | "not derived from the measured dose"; name the change of W |

The published SSRN preprint still says "Validated Against". It is not edited; a corrected draft exists outside this repository and is not submitted ([[Author Decisions Required]], item 5).

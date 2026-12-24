---
type: source
status: current
topic: nist-pstar
source_type: primary
last_reviewed: 2026-12-24
tags: [dosefield/sources]
---

# NIST PSTAR

NIST database 124, doi:10.18434/T4NC7P: stopping powers and ranges of protons. ASTAR is the same for helium.

**What it is good for.** PSTAR is itself a **calculated** reference, and it uses the same mean excitation energies as this model. The model agrees with it within the limits below. That
supports the implementation for protons in these five materials. It is a benchmark, not a comparison with an experiment, and it says nothing about heavy ions.

| Check, 5 materials × 10 energies | ≥ 10 MeV | 1–1000 MeV |
|---|---|---|
| Stopping power, largest deviation | 1.55 % (Al) | 4.03 % (Al) |
| Range increment, largest deviation | 2.26 % | 3.83 % |

Test limits: 2.5 % at ≥ 10 MeV and 5 % below (`test/physics.test.ts`). Lead (6.19 %) fails and titanium (2.50 %) is at the limit, so heavy shields are not offered.
The misfit grows at low energy because the shell correction is left out.

**Where the data are**

- Tables used by the code: `data/pstar/`, `data/astar/helium.ts`.
- Raw NIST exports with checksums: [pstar](../../../data/nist/pstar/README.md) (Al, H₂) and [astar](../../../data/nist/astar/README.md). The ten points for Al and H₂ and all 40 helium rows match.
- For water, polyethylene and methane no raw export is stored.

The author found the values for the five materials and personally transferred all of them by hand (the author's statements, 23 and 24 December 2026; git cannot show it). Field §1.3 of `AI_USAGE_LOG.md` is still
for the author to write.

Statistics: [01_pstar_stats](../../../evidence/daryn/01_pstar_stats/RESULTS.md); helium: [astar_note](../../../evidence/astar_note.md). Related: [[Validation Overview]], [[Test Evidence]].

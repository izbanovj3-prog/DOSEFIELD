---
type: registry
status: current
topic: sources
source_type: repository
last_reviewed: 2026-12-23
tags: [dosefield/sources]
---

# Source Registry

How well each source was read. No source is added here unless it is already used in the repository. Exact pages and values are in the
[A1 closure report](../../overnight/A1_FINAL_CLOSURE_REPORT.md) §2.

**Read as:** *full* = the passage was opened in the paper; *abstract* = abstract only; *secondary* = known through another text; *not read*.
The readings of December 2026 are by the AI; for earlier ones the reader is not always recorded. **No human confirmation is recorded unless the line says so:** `AUTHOR DECISION REQUIRED`, [[Author Decisions Required]] item 7.

**Role.** The first table holds what the code uses and what its uncertainty and comparisons rest on. The second holds data used **only in evidence**: no dose calculation reads them.
The third gives context: no value from it enters a calculation of the model.

Open questions with one status each: [register](../../OPEN_SCIENTIFIC_QUESTIONS_REGISTER.md).

## Used by the code and its comparisons

| Source | Used for | Read as | Status |
|---|---|---|---|
| NIST PSTAR/ASTAR, doi:10.18434/T4NC7P | reference stopping powers, materials | full (raw exports for Al, H₂ and helium) | [[NIST PSTAR]] |
| Matthiä et al. 2013, doi:10.1016/j.asr.2012.09.022 | GCR spectrum | full, by the AI, in the reprint inside the Kiel thesis of A. I. Mrigakshi (its Paper III) | Table 1 (28 species) and Eq. 7 agree with the code, 23 December 2026; waits for a person |
| Oulu neutron monitor | W = 47.50 | mean through CosRayModifiedISO; the relation to W is Eq. 7 of Matthiä et al. 2013 | raw record missing in the repository |
| Guo et al. 2015, doi:10.1051/0004-6361/201525680 | RAD dose, shielding | full (arXiv:1503.06631) | [[NASA RAD]] |
| Zeitlin et al. 2013, doi:10.1126/science.1235989 | RAD ⟨Q⟩, 0.66 ± 0.12 Sv | abstract by the AI; the code says the author read the text | [[NASA RAD]] |
| Köhler et al. 2015, doi:10.1016/j.lssr.2015.03.001 | neutron dose: texts and the deficit budget, not the dose code | abstract | dose medium not stated there |
| ICRP Publication 60 (1991) | Q(L) | not recorded | `UNVERIFIED` against the print |
| Barkas 1963 (book) | effective charge | not read | `UNVERIFIED` |
| Bradt & Peters 1950, doi:10.1103/PhysRev.77.54 | form of the cross section | constants not found there | see r₀ and b in [[Parameter Registry]] |
| Norbury et al. 2018, doi:10.1016/j.lssr.2018.05.003 | flux uncertainty | full, Table 1 | hydrogen and helium only |
| Whitman et al. 2019, doi:10.1016/j.lssr.2019.07.007 | flux of Li–O; cited in a comment, no number used | full, Table 2 | nothing for Z ≥ 9 |
| CODATA 2018 (Tiesinga et al. 2021), doi:10.1103/RevModPhys.93.025010 | **used by the code:** mₑc², m_p c², u c², N_A, MeV to joule | the code cites the NIST constants page; who read what is not recorded | values checked in `AUDIT.md` |
| PDG 2023 tables; Sternheimer et al. 1984, doi:10.1016/0092-640X(84)90002-0 | **used by the code:** density effect, K, **density of liquid hydrogen** | tables; the 1984 paper itself: not recorded | hydrogen density compared with the PDG table in October 2026; PDG 2004 summary table read for hydrogen and methane, 23 December 2026 |
| ICRU Report 49 (1993) | stopping-power accuracy | secondary, through NIST | original not consulted |

## Used only in evidence

All in the [free-space check](../../../evidence/free_space_check_2026-12/RESULTS.md), post hoc.

| Source | Used for | Read as | Status |
|---|---|---|---|
| Berger et al. 2020, *J. Space Weather Space Clim.* 10, 34, doi:10.1051/swsc/2020028 | Geant4 dose in silicon, 308 and 455 µGy/day | by the AI, Table 6 | shield thickness not given as a number; the values wait for a person; DOI from Crossref, the repository had only the journal data |
| AMS-02, proton and helium flux | spectrum check, H and He | data file, NASA CDAWeb | checksum stored; the check cites no paper of the AMS team |
| ACE/CRIS, daily level 2 flux | spectrum check, B to Ni | data files, NASA CDAWeb; 194 of 205 days | checksums stored; the check cites no paper of the CRIS team; not fully independent: [[Reference Comparisons]] |
| Slaba et al. 2025, doi:10.1038/s41526-025-00459-y | Artemis I doses and shielding; estimate 63–79 % | full, Tables 1 and 3 | the values wait for a person |
| NASA slides, COSPAR 2010, session F22, NTRS 20100033275 | older slab calculation; estimate 41–60 % | slide 9, read from a plot by eye | ± 3 %; free-space mismatch not explained |

## Sources for interpretation

| Source | Used for | Read as |
|---|---|---|
| NASA-STD-3001 Vol. 1 Rev. C, p. 39 | 600 mSv **effective dose** limit | full |
| George et al. 2024, doi:10.1038/s41586-024-07927-7 | silicon-to-water factor 1.24 | full |
| Matthiä & Berger 2024, doi:10.1029/2024SW004095 | factor 1.21 | full |
| Schwadron et al. 2012, doi:10.1029/2011JE003978 | factor 1.33 | full |
| Zhang et al. 2020, doi:10.1126/sciadv.aaz1334 | factor 1.30 | full; it quotes another paper |
| Zeitlin & La Tessa 2016, doi:10.3389/fonc.2016.00065 | other fits of r₀ and b | full |
| arXiv:1102.2848, arXiv:0812.0236 | measured cross sections | full |
| Hassler & Norbury 2017, doi:10.1016/j.lssr.2017.06.004 | "factors of two are not uncommon" | full; **surface of Mars, not the cruise** |
| Webber, Kish & Schrier 1990, *Phys. Rev. C* 41, 520, doi:10.1103/PhysRevC.41.520 | **context only:** measured cross sections that could replace the derived 623–859 mb for iron on hydrogen | abstract; no number taken |
| He & Price 1994, doi:10.1007/bf01289597 | possible origin of r₀, b | not read, record only |
| Chen et al. 1994, doi:10.1103/PhysRevC.49.3200 | possible origin of r₀, b | abstract |

## Conflicts left open

- Origin of r₀ and b: two papers credit two different originals.
- Silicon-to-water factor: published values run from 1.21 to 1.38 and 1.45 follows from RAD's earlier value. No source settles it.
- Mean excitation energy of water: 75 eV (PSTAR) and 79.7 eV (PDG summary). The project uses 75.

- Density of liquid methane, 0.4226: `SOURCE UNVERIFIED`. The PDG table of 2004 gives 0.4224. Details: [[Parameter Registry]].
- **Closed 23 December 2026:** the density of liquid hydrogen is now credited to PDG in METHODS §10.1 and in the header of `materials.ts`.
- **Closed 23 December 2026:** HEAO-3-C2 (iron, 11 %) is known only through Matthiä et al. 2013; its own paper was not opened, and no number from it is used.

## Do not look up

П3 is blind: do not open the Liulin-MO dose or ⟨Q⟩ values until its addendum is committed. See [[Open Scientific Questions]].

DOI checks: [reference_check.csv](../../../evidence/reference_check.csv) (October 2026). Formatting: [[Bibliography Status]].

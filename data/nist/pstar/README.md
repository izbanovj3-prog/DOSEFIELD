# NIST PSTAR raw exports (protons), default energy grid

Byte-exact HTML responses from NIST Standard Reference Database 124 (ESTAR/PSTAR/ASTAR),
doi:10.18434/T4NC7P, PSTAR program, **default energy grid** (132 energies, 0.001–10 000 MeV).

- **Retrieved:** 2026-10-21T08:44:30Z (UTC)
- **Request:** HTTP POST to `https://physics.nist.gov/cgi-bin/Star/ap_table.pl` with form fields
  `prog=PSTAR`, `matno=<NIST material number>`, `ShowDefault=on`, `GraphType=None`.
  Form page: https://physics.nist.gov/PhysRefData/Star/Text/PSTAR.html
- **Columns in each table:** kinetic energy [MeV]; electronic, nuclear and total stopping power
  [MeV·cm²/g]; CSDA range and projected range [g/cm²]; detour factor.

| file | NIST matno | NIST material name (as returned) | rows | SHA-256 |
|---|---|---|---|---|
| `pstar_013_aluminum_default.html` | 013 | ALUMINUM | 132 | `0a4bcd11d52912a6e51777cec4e83010f6b7b4e6390f440a53a5ba249f399f1b` |
| `pstar_001_hydrogen_default.html` | 001 | HYDROGEN (NIST gaseous-hydrogen entry) | 132 | `eb9fc0978681ea66e8f42ae1f4beab4b77cbcdd15f3bda56e152728e90841b13` |

Verify: `sha256sum data/nist/pstar/*.html`. Files under `data/nist/` are marked `-text` in
`.gitattributes`.

**Relation to `data/pstar/{aluminum,hydrogen}.ts`:** those files hold 10 hand-transcribed points
(1, 2, 5, 10, 20, 50, 100, 250, 500, 1000 MeV) used by the validation. All 10 electronic
stopping-power values in each equal the corresponding rows of these exports (checked 2026-10-21).
No code reads these HTML files.

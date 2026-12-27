/**
 * The CI check compares 10 selected energies per material (data/pstar/*.ts). This test repeats the
 * comparison at every energy PSTAR lists from 1 to 1000 MeV, from the raw NIST pages kept in
 * data/nist/pstar/ (aluminium and hydrogen). It holds the figure quoted next to the 10-energy one:
 * 4.09 % at 1–1000 MeV (aluminium, 1.25 MeV) and 1.55 % at 10–1000 MeV.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from '../src/validation/experimentLog.js';
import { MATERIALS } from '../src/physics/materials.js';
import { electronicMassStoppingPower } from '../src/physics/stoppingPower.js';
import { computeNistStoppingSummary } from '../src/validation/validationSummary.js';
import { EN } from '../src/ui/i18n/en.js';
import { RU } from '../src/ui/i18n/ru.js';

interface Row { E: number; dev: number }
/** |S_model − S_PSTAR| / S_PSTAR in %, electronic stopping power, at each PSTAR energy in 1–1000 MeV */
function deviations(file: string, material: string): Row[] {
  const html = readFileSync(join(REPO_ROOT, 'data', 'nist', 'pstar', file), 'utf8');
  const rows: Row[] = [];
  for (const line of html.split('\n')) {
    const v = [...line.matchAll(/<td align=center>([0-9.]+E[+-]\d+)<\/td>/g)].map((m) => Number(m[1]));
    if (v.length < 4 || v[0]! < 1 || v[0]! > 1000) continue;
    const S = electronicMassStoppingPower(v[0]!, MATERIALS[material]!);
    rows.push({ E: v[0]!, dev: (100 * Math.abs(S - v[1]!)) / v[1]! });
  }
  return rows;
}
const max = (r: Row[]): Row => r.reduce((a, b) => (b.dev > a.dev ? b : a));

describe('proton stopping power at every PSTAR energy from 1 to 1000 MeV', () => {
  const al = deviations('pstar_013_aluminum_default.html', 'aluminum');
  const h2 = deviations('pstar_001_hydrogen_default.html', 'hydrogen');

  it('reads the 66 tabulated energies', () => {
    expect([al.length, h2.length]).toEqual([66, 66]);
    expect([al[0]!.E, al[al.length - 1]!.E]).toEqual([1, 1000]);
  });

  it('aluminium: 4.09 % at 1.25 MeV; 1.55 % from 10 MeV; hydrogen stays far below', () => {
    expect(max(al).E).toBe(1.25);
    expect(max(al).dev.toFixed(2)).toBe('4.09');
    expect(max(al.filter((r) => r.E >= 10)).dev.toFixed(2)).toBe('1.55');
    expect(max(h2).dev).toBeLessThan(0.2);
  });

  it('the 10 selected energies give a slightly smaller maximum over 1–1000 MeV, and the same one from 10 MeV', () => {
    const s = computeNistStoppingSummary();
    expect(s.maxAllPct.toFixed(2)).toBe('4.03');
    expect(s.maxSolidPct.toFixed(2)).toBe('1.55');
  });

  it('the site quotes both figures with their energy ranges, in both languages', () => {
    expect(EN['ws.val.pstar.grid']).toMatch(/1\.55 % at 10–1000 MeV.*4\.09 % at 1–1000 MeV.*1\.25 MeV/);
    expect(RU['ws.val.pstar.grid']).toMatch(/1\.55 % при 10–1000 МэВ.*4\.09 % при 1–1000 МэВ.*1\.25 МэВ/);
  });
});

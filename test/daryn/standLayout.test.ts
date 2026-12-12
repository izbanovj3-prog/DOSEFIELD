/**
 * Stand mock-up (scripts/stand_layout.ts → rknp/stand_135x125.pdf): checked without drawing —
 *   - the four banner numbers are read from the frozen results and read as on the site and README;
 *   - with the committed print figures, every column fits the stand and each figure is placed at
 *     the width it was drawn at (100 %, never scaled);
 *   - the committed PDF is one page of 1350 × 1250 mm.
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from '../../src/validation/experimentLog.js';
import { FIGURES } from '../../src/report/standFigures.js';
import { LAYOUT, bannerNumbers, placeFigures } from '../../scripts/stand_layout.js';

const pngHeight = (n: number): number => {
  const f = FIGURES.find((x) => x.n === n)!;
  return readFileSync(join(REPO_ROOT, 'figures', 'stand_print', `fig${String(n).padStart(2, '0')}_${f.name}.png`)).readUInt32BE(20);
};

describe('stand mock-up 135 × 125 cm', () => {
  it('banner numbers: 1,55 %, 0,75×, 0,58×, 44,2 % from evidence/paper1_results_0130722.json', () => {
    expect(bannerNumbers().map((b) => b.value)).toEqual(['1,55 %', '0,75×', '0,58×', '44,2 %']);
  });

  it('six figures (Рис. 1, 3, 4, 8, 9, 10) fit their columns at 100 %, inside the stand', () => {
    const ns = LAYOUT.columns.flatMap((c) => [...c.figures]);
    expect(ns.sort((a, b) => a - b)).toEqual([1, 3, 4, 8, 9, 10]);
    const { placed } = placeFigures(Object.fromEntries(ns.map((n) => [n, pngHeight(n)])));
    for (const p of placed) {
      expect(p.x + p.w).toBeLessThanOrEqual(1350 - LAYOUT.margin);
      expect(p.y + p.h).toBeLessThanOrEqual(LAYOUT.body.bottom);
    }
  });

  it('rknp/stand_135x125.pdf is one page of 1350 × 1250 mm', () => {
    const f = join(REPO_ROOT, 'rknp', 'stand_135x125.pdf');
    expect(existsSync(f)).toBe(true);
    const pdf = readFileSync(f).toString('latin1');
    const box = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(pdf)!;
    expect((Number(box[1]) * 25.4) / 72).toBeCloseTo(1350, 0);
    expect((Number(box[2]) * 25.4) / 72).toBeCloseTo(1250, 0);
    expect(pdf.match(/\/Type\s*\/Page\b/g)?.length).toBe(1);
  });
});

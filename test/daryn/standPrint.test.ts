/**
 * Print set of the stand figures (figures/stand_print/, `npm run figures:stand-print`). Checked
 * without rendering (the renderer takes about a minute):
 *   - INDEX.md lists Рис. 1–10, each with a PNG and a PDF that exist;
 *   - every PNG is exactly as wide as its stand column (PRINT_WIDTH_CM at 300 dpi) and carries a
 *     300 dpi pHYs chunk, so printing at 100 % gives the stand size;
 *   - every PDF page is the same physical size as its PNG (1 px = 72/300 pt);
 *   - rknp/stand_layout_135x125.md puts each stand figure in a column of the width it was drawn at.
 */
import { describe, it, expect } from 'vitest';
import { closeSync, existsSync, openSync, readFileSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from '../../src/validation/experimentLog.js';
import { FIGURES, PRINT_WIDTH_CM } from '../../src/report/standFigures.js';

const DIR = join(REPO_ROOT, 'figures', 'stand_print');
const index = readFileSync(join(DIR, 'INDEX.md'), 'utf8');
const layout = readFileSync(join(REPO_ROOT, 'rknp', 'stand_layout_135x125.md'), 'utf8');
const pxOf = (cm: number): number => Math.round((cm / 2.54) * 300);

function pngHead(path: string): { width: number; height: number; ppm: number | null } {
  const fd = openSync(path, 'r');
  try {
    const at = (pos: number, len: number): Buffer => {
      const b = Buffer.alloc(len);
      readSync(fd, b, 0, len, pos);
      return b;
    };
    const ihdr = at(16, 8);
    let pos = 8;
    let ppm: number | null = null;
    for (let k = 0; k < 50; k++) {
      const h = at(pos, 8);
      const len = h.readUInt32BE(0);
      const type = h.toString('latin1', 4, 8);
      if (type === 'pHYs') ppm = at(pos + 8, 4).readUInt32BE(0);
      if (type === 'IDAT' || type === 'IEND') break;
      pos += 12 + len;
    }
    return { width: ihdr.readUInt32BE(0), height: ihdr.readUInt32BE(4), ppm };
  } finally {
    closeSync(fd);
  }
}

describe('figures/stand_print (print set at the stand column widths)', () => {
  it('has a print width for every figure, all of them stand columns (38, 29,5 or 29 cm)', () => {
    expect(Object.keys(PRINT_WIDTH_CM).map(Number).sort((a, b) => a - b)).toEqual(FIGURES.map((f) => f.n));
    for (const cm of Object.values(PRINT_WIDTH_CM)) expect([38, 29.5, 29]).toContain(cm);
  });

  for (const f of FIGURES) {
    const stem = `fig${String(f.n).padStart(2, '0')}_${f.name}`;
    it(`Рис. ${f.n}: PNG ${PRINT_WIDTH_CM[f.n]} cm wide at 300 dpi, PDF of the same size, listed in INDEX.md`, () => {
      const png = join(DIR, `${stem}.png`);
      const pdf = join(DIR, `${stem}.pdf`);
      expect(existsSync(png) && existsSync(pdf)).toBe(true);
      const h = pngHead(png);
      expect(h.width).toBe(pxOf(PRINT_WIDTH_CM[f.n]!));
      expect(h.ppm).toBe(Math.round(300 / 0.0254));
      const box = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(readFileSync(pdf).toString('latin1'));
      expect(box).not.toBeNull();
      expect(Number(box![1])).toBeCloseTo((h.width * 72) / 300, 0);
      expect(Number(box![2])).toBeCloseTo((h.height * 72) / 300, 0);
      expect(index).toMatch(new RegExp(`\\| Рис\\. ${f.n} \\| \`${stem}\\.png\`, \`${stem}\\.pdf\``));
    });
  }

  it('the stand layout places each stand figure at the width it was drawn at', () => {
    const rows = layout.split('\n').filter((l) => /^\| [A-D] \| Рис\. \d+\./.test(l));
    expect(rows.length).toBe(6);
    for (const r of rows) {
      const n = Number(/Рис\. (\d+)\./.exec(r)![1]);
      const w = Number(/\| ([\d,]+) × [\d,]+ \|$/.exec(r.trim())![1]!.replace(',', '.'));
      expect(w, `Рис. ${n}`).toBe(PRINT_WIDTH_CM[n]);
    }
  });
});

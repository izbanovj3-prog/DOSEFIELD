/**
 * Stand figures «Рис. 1–10» (ARCHITECTURE.md §8; figures/stand/, src/report/standFigures.ts).
 * Checked without rendering (the renderer takes ~50 s and is never run here):
 *   - INDEX.md lists exactly Рис. 1–10 with figNN_*.svg / .png files that exist;
 *   - every PNG is 5315 px wide with a 300 dpi pHYs chunk (header parsed by hand) and the height
 *     recorded in figures.json;
 *   - every SVG keeps its «Рис. N.» title as text;
 *   - the numbers in figures.json captions agree with the committed evidence they cite;
 *   - the pure data step figureData(n) reproduces the committed captions — for every figure except
 *     Рис. 5, whose data step re-runs the 2 × 4000-sample Monte-Carlo (~45 s): NOT tested here.
 */
import { describe, it, expect } from 'vitest';
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from '../../src/validation/experimentLog.js';
import { FIGURES, figureData } from '../../src/report/standFigures.js';

const DIR = join(REPO_ROOT, 'figures', 'stand');
const read = (rel: string) => JSON.parse(readFileSync(join(REPO_ROOT, rel), 'utf8'));

interface Entry { n: number; file: string; title: string; caption: string; width: number; height: number; sources: string[] }
const figures = read('figures/stand/figures.json') as Entry[];
const index = readFileSync(join(DIR, 'INDEX.md'), 'utf8');
const byN = (n: number): Entry => figures.find((f) => f.n === n)!;

/** Russian decimal comma, as on the figures. */
const ru = (x: number, d: number): string => x.toFixed(d).replace('.', ',').replace(/^-/, '−');

/** Width, height and pHYs of a PNG, read chunk by chunk up to the first IDAT. */
function pngInfo(path: string): { width: number; height: number; phys: { x: number; y: number; unit: number } | null } {
  const fd = openSync(path, 'r');
  try {
    const at = (pos: number, len: number): Buffer => {
      const b = Buffer.alloc(len);
      const got = readSync(fd, b, 0, len, pos);
      if (got !== len) throw new Error(`${path}: truncated at ${pos}`);
      return b;
    };
    const sig = at(0, 8);
    if (!sig.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) throw new Error(`${path}: not a PNG`);
    let pos = 8;
    let width = 0;
    let height = 0;
    let phys: { x: number; y: number; unit: number } | null = null;
    for (;;) {
      const head = at(pos, 8);
      const len = head.readUInt32BE(0);
      const type = head.toString('latin1', 4, 8);
      if (type === 'IHDR') {
        const d = at(pos + 8, 13);
        width = d.readUInt32BE(0);
        height = d.readUInt32BE(4);
      } else if (type === 'pHYs') {
        const d = at(pos + 8, 9);
        phys = { x: d.readUInt32BE(0), y: d.readUInt32BE(4), unit: d.readUInt8(8) };
      } else if (type === 'IDAT' || type === 'IEND') break;
      pos += 12 + len;
    }
    return { width, height, phys };
  } finally {
    closeSync(fd);
  }
}

/** Text content of the <text> elements of an SVG (entities decoded), joined with spaces. */
function svgText(svg: string): string {
  const parts: string[] = [];
  for (const m of svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)) parts.push(m[1]!.replace(/<[^>]+>/g, ''));
  return parts
    .join(' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
}

const NS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

describe('figures/stand/INDEX.md and figures.json', () => {
  const rows = index.split('\n').filter((l) => /^\|\s*Рис\.\s*\d+\s*\|/.test(l));

  it('INDEX.md lists exactly Рис. 1–10, in order', () => {
    expect(rows.map((r) => Number(/Рис\.\s*(\d+)/.exec(r)![1]))).toEqual(NS);
  });

  it('each row names figNN_<name>.svg and .png, both present, matching figures.json', () => {
    for (const [i, row] of rows.entries()) {
      const n = i + 1;
      const nn = String(n).padStart(2, '0');
      const svg = new RegExp(`\`(fig${nn}_[a-z0-9_]+)\\.svg\``).exec(row);
      const png = new RegExp(`\`(fig${nn}_[a-z0-9_]+)\\.png\``).exec(row);
      expect(svg, `Рис. ${n}: svg`).not.toBeNull();
      expect(png, `Рис. ${n}: png`).not.toBeNull();
      expect(svg![1]).toBe(png![1]);
      expect(byN(n).file).toBe(svg![1]);
      expect(existsSync(join(DIR, `${svg![1]}.svg`)), `${svg![1]}.svg`).toBe(true);
      expect(existsSync(join(DIR, `${svg![1]}.png`)), `${svg![1]}.png`).toBe(true);
    }
  });

  it('figures.json has ten entries Рис. 1–10, width 5315, titles «Рис. N. …», sources that exist', () => {
    expect(figures.map((f) => f.n)).toEqual(NS);
    for (const f of figures) {
      expect(f.width, `Рис. ${f.n}`).toBe(5315);
      expect(f.title.startsWith(`Рис. ${f.n}. `), f.title).toBe(true);
      expect(f.caption.length).toBeGreaterThan(20);
      for (const s of f.sources) {
        // «evidence/daryn/01…07/results.json» is a range shorthand: every NN_<name>/results.json in it must exist.
        const range = /^evidence\/daryn\/(\d\d)…(\d\d)\/results\.json$/.exec(s);
        if (range) {
          const dirs = readdirSync(join(REPO_ROOT, 'evidence', 'daryn'));
          for (let k = Number(range[1]); k <= Number(range[2]); k++) {
            const nn = String(k).padStart(2, '0');
            const d = dirs.find((x) => x.startsWith(`${nn}_`));
            expect(d && existsSync(join(REPO_ROOT, 'evidence', 'daryn', d, 'results.json')), `Рис. ${f.n}: ${nn}_*/results.json`).toBe(true);
          }
        } else expect(existsSync(join(REPO_ROOT, s)), `Рис. ${f.n}: ${s}`).toBe(true);
      }
    }
  });
});

describe('PNG and SVG files', () => {
  for (const n of NS) {
    it(`Рис. ${n}: PNG 5315 px wide at 300 dpi (pHYs), height as in figures.json; SVG keeps the title as text`, () => {
      const f = byN(n);
      const info = pngInfo(join(DIR, `${f.file}.png`));
      expect(info.width).toBe(5315);
      expect(info.height).toBe(f.height);
      expect(info.phys, 'pHYs chunk before IDAT').not.toBeNull();
      expect(info.phys!.unit).toBe(1); // pixels per metre
      expect(info.phys!.x).toBe(Math.round(300 / 0.0254)); // 11811 px/m = 300 dpi
      expect(info.phys!.y).toBe(info.phys!.x);
      expect(index).toContain(`(5315 × ${f.height} px)`);

      const text = svgText(readFileSync(join(DIR, `${f.file}.svg`), 'utf8'));
      expect(text).toContain(`Рис. ${n}.`);
      const squash = (s: string) => s.replace(/\s+/g, '');
      expect(squash(text)).toContain(squash(f.title));
    });
  }
});

describe('caption numbers agree with the committed evidence', () => {
  const s01 = read('evidence/daryn/01_pstar_stats/results.json').summary;
  const paper = read('evidence/paper1_results_0130722.json');
  const s02 = read('evidence/daryn/02_ranking_robustness/results.json').summary;
  const s04 = read('evidence/daryn/04_sobol/results.json').summary;
  const r06 = read('evidence/daryn/06_deficit_budget/results.json');
  const hyps = read('evidence/daryn/hypotheses.json') as Array<{ id: string; verdict: string; verdictRu: string; preregCommit: string | null }>;

  it('Рис. 3: max |δ| 1,554 % (≥ 10 MeV) and 4,026 % (all) from 01', () => {
    expect(ru(s01.maxAbsPct_ge10, 3)).toBe('1,554');
    expect(ru(s01.maxAbsPct_all, 3)).toBe('4,026');
    expect(byN(3).caption).toContain('1,554 %');
    expect(byN(3).caption).toContain('4,026 %');
  });

  it('Рис. 4: ratios 0,58 / 0,75 / 1,31 from the frozen paper-1 JSON', () => {
    const c = byN(4).caption;
    for (const k of ['ratioD', 'ratioH', 'ratioQ'] as const) expect(c).toContain(ru(paper.rad[k], 2));
    expect([ru(paper.rad.ratioD, 2), ru(paper.rad.ratioH, 2), ru(paper.rad.ratioQ, 2)]).toEqual(['0,58', '0,75', '1,31']);
  });

  it('Рис. 6: ΣS_i for H 0,933 (correlated) and 0,725 (independent) from 04', () => {
    expect(ru(s04.correlated_H_sumS, 3)).toBe('0,933');
    expect(ru(s04.independent_H_sumS, 3)).toBe('0,725');
    expect(byN(6).caption).toContain('0,725');
  });

  it('Рис. 8: residual share 55,0 %, explained 45,0 %, deficit and both variants from 06', () => {
    const s = r06.summary;
    const c = byN(8).caption;
    expect(ru(100 * s.residualShareOfDeficit, 1)).toBe('55,0');
    expect(c).toContain(`${ru(100 * s.residualShareOfDeficit, 1)} %`);
    expect(c).toContain(`${ru(100 * s.explainedShareOfDeficit, 1)} %`);
    expect(c).toContain(ru(s.deficit, 3));
    expect(c).toContain(`${ru(s.variantMeasuredMinus1Sigma_residual, 3)} (${ru(100 * s.variantMeasuredMinus1Sigma_residualShareOfDeficit, 1)} %)`);
    expect(c).toContain(`${ru(s.variantNeutronMeasured_residual, 3)} (${ru(100 * s.variantNeutronMeasured_residualShareOfDeficit, 1)} %)`);
  });

  it('Рис. 9: minimum preserved fraction 0,827 (82,7 %) from 02', () => {
    expect(s02.minPreservedFraction_independent).toBe(0.827);
    expect(byN(9).caption).toContain(`${ru(100 * s02.minPreservedFraction_independent, 1)} %`);
  });

  it('Рис. 10: verdicts in the figure data equal evidence/daryn/hypotheses.json', () => {
    const d = figureData(10) as { hypRows: Array<{ id: string; verdict: string; verdictRu: string; prereg: string }> };
    expect(d.hypRows.map((r) => r.id.replace(/^П/, 'P'))).toEqual(hyps.map((h) => h.id));
    for (const h of hyps) {
      const row = d.hypRows.find((r) => r.id.replace(/^П/, 'P') === h.id)!;
      expect(row.verdict, h.id).toBe(h.verdict);
      expect(row.verdictRu, h.id).toBe(h.verdictRu);
      if (h.preregCommit) expect(h.preregCommit.startsWith(row.prereg), h.id).toBe(true);
    }
  });
});

describe('figureData(n) (pure data step) reproduces the committed figures.json', () => {
  type Spec = { n: number; caption: (d: unknown) => string; site?: string };
  for (const n of NS.filter((x) => x !== 5)) {
    it(`Рис. ${n}: caption from figureData equals figures.json`, () => {
      const spec = FIGURES.find((f) => f.n === n) as unknown as Spec;
      const caption = spec.caption(figureData(n)) + (spec.site ? ` На сайте — ${spec.site}.` : '');
      expect(caption).toBe(byN(n).caption);
    });
  }
  it.skip('Рис. 5: not tested here — its data step re-runs the 2 × 4000-sample Monte-Carlo (~45 s)', () => {});

  it('Рис. 3, 4, 8, 9: data values equal the stored evidence numbers exactly', () => {
    const s01 = read('evidence/daryn/01_pstar_stats/results.json').summary;
    const d3 = figureData(3) as { maxGe10: number; maxAll: number };
    expect([d3.maxGe10, d3.maxAll]).toEqual([s01.maxAbsPct_ge10, s01.maxAbsPct_all]);
    const paper = read('evidence/paper1_results_0130722.json');
    const d4 = figureData(4) as { q: Array<{ ratioKey: string; ratio: number }> };
    for (const q of d4.q) expect(q.ratio, q.ratioKey).toBe(paper.rad[q.ratioKey]);
    const r06 = read('evidence/daryn/06_deficit_budget/results.json');
    const d8 = figureData(8) as { steps: unknown[]; residualShare: number; deficit: number };
    expect(d8.steps).toEqual(r06.tables.waterfall);
    expect(d8.residualShare).toBe(r06.summary.residualShareOfDeficit);
    expect(d8.deficit).toBe(r06.summary.deficit);
    const d9 = figureData(9) as { p1: { minInd: number; holds: boolean; n: number } };
    const s02 = read('evidence/daryn/02_ranking_robustness/results.json').summary;
    expect(d9.p1.minInd).toBe(s02.minPreservedFraction_independent);
    expect(d9.p1.holds).toBe(s02.p1Holds);
    expect(d9.p1.n).toBe(s02.n);
  });
});

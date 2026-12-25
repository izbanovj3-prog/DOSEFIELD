/**
 * The five views (src/ui/views.ts and its neighbours) present numbers; they must not make any.
 * These tests hold that line: the helpers of reading.ts agree with the engine they read from, no
 * computed result is typed into the page or into a string, and the statements that keep the
 * two-layer mode and the 3D drawing honest stay on the page in both languages.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MATS, CURVE_END, at, bestSaving, cm, ionShares, isRough, roughFrom } from '../../src/ui/reading.js';
import { incidentSpectrum } from '../../src/ui/spectrum.js';
import { computeShieldedDose } from '../../src/dose/shieldedDose.js';
import { MATERIALS } from '../../src/physics/materials.js';
import { HALF_INTERACTED_GCM2 } from '../../src/validation/applicability.js';
import { EN } from '../../src/ui/i18n/en.js';
import { RU } from '../../src/ui/i18n/ru.js';

const VIEWS = ['workspace', 'shield', 'analytics', 'validation', 'talk']; // as in src/ui/views.ts, which needs a browser
const page = readFileSync('index.html', 'utf8');
const node = (material: string, t: number) => {
  const r = computeShieldedDose(material, t, 0);
  return { t, H: r.doseEquivalent_mSv_day, D: r.absorbedDose_mGy_day, Q: r.meanQ };
};

describe('reading.ts reads the calculated curves, it does not recompute them', () => {
  const al = [0, 1, 2, 3].map((t) => node('aluminum', t));
  it('returns the calculated value at every node and stays between its neighbours', () => {
    for (const p of al) for (const q of ['H', 'D', 'Q'] as const) expect(at(al, p.t, q)).toBe(p[q]);
    expect(at(al, 1.5)).toBeCloseTo((al[1]!.H + al[2]!.H) / 2, 12);
    expect(at(al, 99)).toBe(al[3]!.H);
  });
  it('finds the largest saving over aluminium among the nodes', () => {
    const h2 = [0, 1, 2, 3].map((t) => node('hydrogen', t));
    const best = bestSaving({ aluminum: al, hydrogen: h2 });
    expect(best.t).toBe(3);
    expect(best.pct).toBeCloseTo((1 - h2[3]!.H / al[3]!.H) * 100, 12);
  });
  it('shares of the incident spectrum add up to one, the tracked ions largest first', () => {
    const shares = ionShares(incidentSpectrum(0));
    expect(shares.reduce((a, x) => a + x.share, 0)).toBeCloseTo(1, 12);
    expect(shares.at(-1)!.ion).toBe('rest');
    const tracked = shares.slice(0, -1).map((x) => x.share);
    expect(tracked).toEqual([...tracked].sort((a, b) => b - a));
  });
  it('takes densities and rough-estimate limits from the shared sources', () => {
    for (const m of MATS) {
      expect(cm(m, 10)).toBe(10 / MATERIALS[m]!.density);
      expect(roughFrom(m)).toBe(HALF_INTERACTED_GCM2[m]);
      expect(isRough(m, roughFrom(m) - 0.01)).toBe(false);
      expect(isRough(m, CURVE_END)).toBe(true);
    }
  });
});

describe('index.html: five views of one calculation', () => {
  it('has each view once, and a link to it', () => {
    for (const v of VIEWS) {
      expect(page.match(new RegExp(`<section[^>]* id="${v}"`, 'g')) ?? [], v).toHaveLength(1);
      expect(page, v).toContain(`href="#${v}" data-view="${v}"`);
    }
  });
  it('has no id twice', () => {
    const ids = [...page.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]!);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });
  it('types no calculated result into the page or into the strings of the talk', () => {
    const r = node('aluminum', 10);
    const free = node('aluminum', 0);
    const typed = [r.H.toFixed(2), r.D.toFixed(3), r.Q.toFixed(2), free.H.toFixed(2)];
    for (const n of typed) expect(page, n).not.toContain(n);
    for (const dict of [EN, RU])
      for (const [k, v] of Object.entries(dict)) if (/^(talk|an)\./.test(k)) expect(v, k).not.toMatch(/\d[.,]\d/);
  });
});

describe('limits stay in sight', () => {
  it('marks two-layer shields as unvalidated on the workspace, the shield and the validation views', () => {
    const view = (id: string) => page.slice(page.indexOf(` id="${id}"`), page.indexOf('</section>\n\n        <!-- =', page.indexOf(` id="${id}"`)));
    expect(view('workspace')).toContain('id="stackNote"');
    expect(view('shield')).toMatch(/class="[^"]*sh-warn[^"]*"[^>]*data-i18n="ws\.stack\.note"/);
    expect(view('validation')).toMatch(/class="[^"]*val-two/);
    expect(EN['ws.stack.note']).toContain('unvalidated');
    expect(EN['ed.context.two']).toContain('unvalidated'); // the caption above the figures of Analytics
    expect(RU['ed.context.two']).toContain('не проверен');
  });
  it('gives no cause for the RAD shortfall: the dose of secondary particles is not calculated', () => {
    const main = readFileSync('src/ui/main.ts', 'utf8');
    for (const s of [main, page, ...Object.values(EN), ...Object.values(RU)])
      expect(s).not.toMatch(/mainly charged|by exclusion|в основном (от )?заряженн|методом исключения/i);
    expect(main).toContain('Secondary charged particles may contribute substantially; their share is not established.');
    // the validation report must say the same as the site: in its generator and in the committed output, §4, §5 and §6
    for (const file of ['src/report/generateReport.ts', 'report/DOSEFIELD_report.md']) {
      const report = readFileSync(file, 'utf8').replace(/\s*\n>?\s*/g, ' ');
      expect(report).not.toMatch(/mainly secondary|main reason for the|carry much of the dose|by exclusion/i);
      for (const n of [4, 5, 6]) {
        const section = report.slice(report.indexOf(`## ${n}. `)).split(' --- ')[0];
        expect(section, `${file} §${n}`).toMatch(/Secondary charged particles may contribute substantially; their share is not established/);
      }
    }
  });
  it('says next to the 3D drawing that it is not a calculated field', () => {
    const fig = page.slice(page.indexOf('class="sh-fig"'));
    expect(fig.slice(0, fig.indexOf('</figure>'))).toMatch(/not a calculated field/);
  });
});

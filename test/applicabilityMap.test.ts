/** A5 map script (research/overnight): input gate and region logic, on synthetic references only. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildMap, classify, COLUMNS, parseReference } from '../research/overnight/scripts/a5_applicability_map.js';
import { computeShieldedDose } from '../src/dose/shieldedDose.js';

const HEAD = COLUMNS.join(',');
const row = (q: string, t: number, value: number, x: Partial<Record<(typeof COLUMNS)[number], string>> = {}): string => {
  const r = { quantity: q, material: 'aluminum', t_gcm2: String(t), W: '50', value: String(value), sigma: String(value * 0.02), units: q === 'D' ? 'mGy/day' : q === 'H' ? 'mSv/day' : '1', medium: 'water', source: 'synthetic', page: '1', figure_or_table: 'none', entered_by: 'A', checked_by: 'B', checked_on: '2026-01-01', ...x };
  return COLUMNS.map((k) => r[k]).join(',');
};
const model = (t: number) => { const m = computeShieldedDose('aluminum', t, 50); return { D: m.absorbedDose_mGy_day, H: m.doseEquivalent_mSv_day, Q: m.meanQ }; };

describe('reference table gate', () => {
  it('the shipped template holds no values and is refused', () => {
    const text = readFileSync(new URL('../research/overnight/scripts/a5_reference.template.csv', import.meta.url), 'utf8');
    expect(() => parseReference(text)).toThrow(/entered by a person/);
  });
  for (const [name, x] of [['no checker', { checked_by: '' }], ['no date', { checked_on: 'soon' }], ['silicon', { medium: 'silicon' }], ['Gy for H', { units: 'mGy/day' }], ['zero sigma', { sigma: '0' }], ['W out of range', { W: '131' }]] as const) {
    it(`refuses: ${name}`, () => expect(() => parseReference(`${HEAD}\n${row('H', 10, 1, x)}`)).toThrow(/row 1/));
  }
  it('refuses a duplicate point', () => expect(() => parseReference(`${HEAD}\n${row('H', 10, 1)}\n${row('H', 10, 1)}`)).toThrow(/duplicate/));
});

describe('regions', () => {
  it('a reference equal to the model gives ε = 0', () => {
    const m = buildMap(parseReference(`${HEAD}\n${row('D', 0, model(0).D)}`))[0]!;
    expect(Math.abs(m.eps)).toBeLessThan(1e-12);
    expect(m.region).toBe('within band');
  });
  it('band edges: clear inside, clear outside, and undecided when the error straddles 20.5 %', () => {
    expect(classify(1.05, 1, 0.02).region).toBe('within band');
    expect(classify(0.6, 1, 0.02).region).toBe('outside band');
    expect(classify(0.8, 1, 0.02).region).toBe('inconclusive');
    expect(classify(1, 1, 0.2).region).toBe('inconclusive');
  });
  it('marks a cancelling H and a trend of the wrong sign', () => {
    const a = model(10), b = model(40);
    const map = buildMap(parseReference([HEAD, row('D', 10, a.D / 0.7), row('Q', 10, a.Q / 1.4), row('H', 10, a.H / 0.98), row('H', 40, a.H * 1.3)].join('\n')));
    expect(map.find((r) => r.quantity === 'H' && r.t === 10)!.notes).toEqual(['errors of D and Q cancel']);
    expect(b.H).toBeLessThan(a.H);
    expect(map.find((r) => r.quantity === 'H' && r.t === 40)!.notes.join()).toContain('DO NOT USE');
  });
});

/** A5 digitisation helper: a SYNTHETIC curve is drawn in pixels, read twice with errors, and must come back. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { calibrate, digitize, toReferenceCsv, type Axis, type ReadingsFile } from '../research/overnight/scripts/a5_digitize.js';
import { buildMap, parseReference } from '../research/overnight/scripts/a5_applicability_map.js';
import { computeShieldedDose } from '../src/dose/shieldedDose.js';

const T = [5, 10, 20, 30];
const truth = (t: number): number => 1.1 * computeShieldedDose('aluminum', t, 50).absorbedDose_mGy_day; // invented reference: model × 1.1
const xpx = (t: number, o: number): number => 100 + o + 12 * t;
const ypx = (v: number, o: number): number => 700 - o - 400 * (Math.log10(v) + 1);
function reading(reader: string, o: number, dy: (i: number) => number) {
  const x: Axis = { scale: 'linear', marks: [0, 20, 40].map((t) => [xpx(t, o), t]) };
  const y: Axis = { scale: 'log', marks: [0.1, 0.3, 1].map((v) => [ypx(v, o), v]) };
  return { reader, date: '2026-01-02', x, y, points: T.map((t, i) => ({ t, px: xpx(t, o), py: ypx(truth(t), o) + dy(i) })) };
}
const file = (x: Partial<ReadingsFile> = {}): ReadingsFile => ({
  source: 'Synthetic, "curve"', page: '1', figure: 'none', quantity: 'D', units: 'mGy/day', material: 'aluminum', medium: 'water', W: 50,
  W_basis: 'synthetic', geometry: 'uniform shell', q_definition: 'not used', source_rel_sigma: 0.01, source_sigma_basis: 'synthetic',
  readings: [reading('A', 0, (i) => (i % 2 ? 1 : -1)), reading('B', 7, () => 0.5)], ...x,
});

describe('digitisation of a synthetic curve', () => {
  it('recovers the curve within the stated error, on a log axis and with two different calibrations', () => {
    for (const p of digitize(file())) {
      expect(Math.abs(p.value - truth(p.t))).toBeLessThan(2 * p.sigma);
      expect(p.sigma / p.value).toBeGreaterThan(0.01); // never below the source's own error
      expect(p.sigma / p.value).toBeLessThan(0.03);
    }
  });
  it('its table passes the gate of the map, and the map returns the known error (1/1.1 − 1 = −9.1 %)', () => {
    const map = buildMap(parseReference(toReferenceCsv(file())));
    expect(map).toHaveLength(T.length);
    for (const r of map) expect(Math.abs(r.eps - (1 / 1.1 - 1))).toBeLessThan(2 * r.sEps);
  });
  it('a linear axis is exact; a wrong mark or a wrong scale is refused', () => {
    expect(calibrate({ scale: 'linear', marks: [[0, 0], [50, 5], [100, 10]] }).value(25)).toBeCloseTo(2.5, 12);
    expect(() => calibrate({ scale: 'linear', marks: [[0, 0], [50, 7], [100, 10]] })).toThrow(/off a straight line/);
    expect(() => calibrate({ scale: 'linear', marks: [[0, 0.1], [200, 1], [400, 10]] })).toThrow(/wrong scale/);
    expect(() => calibrate({ scale: 'linear', marks: [[0, 0], [100, 10]] })).toThrow(/at least 3/);
  });
});

describe('what the tool refuses', () => {
  const [a, b] = file().readings as [ReadingsFile['readings'][0], ReadingsFile['readings'][0]];
  const cases: Array<[string, Partial<ReadingsFile>, RegExp]> = [
    ['one reading', { readings: [a] }, /two independent/],
    ['the same person twice', { readings: [a, { ...b, reader: ' a ' }] }, /different people/],
    ['readings that disagree', { readings: [a, reading('B', 0, () => 20)] }, /differ by/],
    ['a point at another thickness', { readings: [a, { ...b, points: b.points.map((p) => ({ ...p, px: p.px + 60 })) }] }, /lies at t/],
    ['no basis for W', { W_basis: '' }, /W_basis/],
    ['no geometry', { geometry: ' ' }, /geometry/],
    ['Q by another definition', { quantity: 'Q', units: '1', q_definition: 'NASA 2012' }, /ICRP 60/],
    ['silicon', { medium: 'silicon' }, /medium/],
    ['Sv for D', { units: 'mSv/day' }, /units of D/],
  ];
  for (const [name, x, why] of cases) it(name, () => expect(() => toReferenceCsv(file(x))).toThrow(why));
  it('the shipped template, which holds no values', () => {
    const t = JSON.parse(readFileSync(new URL('../research/overnight/scripts/a5_readings.template.json', import.meta.url), 'utf8')) as ReadingsFile;
    expect(() => toReferenceCsv(t)).toThrow(/is empty/);
  });
});

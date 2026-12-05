/**
 * W from a neutron-monitor record (ARCHITECTURE.md §6, «Каркас второго измерения»): CSV parsing,
 * window means with a whole-day SEP mask, W through the Matthiä relation, daily means and the
 * calibration of another monitor on Oulu with the target window excluded. The reproduction of the
 * headline W values from the real Oulu record runs only when the author has put that file into
 * data/monitors/.
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  calibrateMonitor,
  dailyMeans,
  FULL_CRUISE_WINDOW,
  meanRate,
  OULU_RAD_FILE,
  ouluEquivalent,
  parseMonitorCsv,
  wForWindow,
  ZEITLIN_WINDOW,
  type MonitorRecord,
} from '../../src/validation/monitorW.js';
import { SEP_MASK_DAYS_UTC, wFromOuluCountsPerMinute } from '../../data/gcr/matthia2013.js';
import { REPO_ROOT } from '../../src/validation/experimentLog.js';

const HOURS = ['00:00:00', '06:00:00', '12:00:00', '18:00:00'];
/** Four samples per day whose mean is exactly `level`. */
const dayRows = (day: string, level: number): string[] =>
  [level - 10, level + 10, level - 5, level + 5].map((r, i) => `${day} ${HOURS[i]};${r}`);

// Two levels on known days: 1–2 Jan at 6000, 3–4 Jan at 6400; plus a zero and a negative sample
// (dropped by the parser).
const CSV = [
  'Timestamp;CorrectedCountRate[cts/min]',
  ...dayRows('2012-01-01', 6000),
  ...dayRows('2012-01-02', 6000),
  '2012-01-02 21:00:00;0',
  ...dayRows('2012-01-03', 6400),
  '2012-01-03 21:00:00;-1',
  ...dayRows('2012-01-04', 6400),
].join('\n');

const WINDOW = { startUtc: '2012-01-01T00:00:00Z', endUtc: '2012-01-04T23:55:00Z' };

describe('parseMonitorCsv / meanRate / wForWindow on a synthetic record', () => {
  const rec = parseMonitorCsv(CSV);

  it('parses the samples and drops non-positive rates', () => {
    expect(rec).toHaveLength(16);
    expect(rec.every((r) => r.rate > 0)).toBe(true);
    expect(rec[0]).toMatchObject({ day: '2012-01-01', rate: 5990, t: Date.UTC(2012, 0, 1, 0, 0, 0) });
    expect(new Set(rec.map((r) => r.day))).toEqual(new Set(['2012-01-01', '2012-01-02', '2012-01-03', '2012-01-04']));
  });

  it('accepts a comma-separated file with the same content', () => {
    expect(parseMonitorCsv(CSV.replace(/;/g, ','))).toEqual(rec);
  });

  it('window mean is exact; the window is inclusive at both ends', () => {
    expect(meanRate(rec, WINDOW)).toMatchObject({ mean: 6200, n: 16, days: 4 });
    expect(meanRate(rec, { startUtc: '2012-01-01T00:00:00Z', endUtc: '2012-01-02T18:00:00Z' })).toMatchObject({ mean: 6000, n: 8, days: 2 });
    expect(meanRate(rec, { startUtc: '2012-01-03T00:00:00Z', endUtc: '2012-01-04T23:55:00Z' })).toMatchObject({ mean: 6400, n: 8, days: 2 });
  });

  it('a masked SEP day is excluded whole', () => {
    const m = meanRate(rec, WINDOW, [['2012-01-03', '2012-01-04']]);
    expect(m).toMatchObject({ mean: 6000, n: 8, days: 2 });
    const one = meanRate(rec, WINDOW, [['2012-01-03', '2012-01-03']]);
    expect(one.n).toBe(12);
    expect(one.days).toBe(3);
    expect(one.mean).toBeCloseTo((8 * 6000 + 4 * 6400) / 12, 9);
  });

  it('W equals wFromOuluCountsPerMinute(mean)', () => {
    const w = wForWindow(rec, WINDOW);
    expect(w.mean).toBe(6200);
    expect(w.W).toBeCloseTo(wFromOuluCountsPerMinute(6200), 12);
    const wm = wForWindow(rec, WINDOW, [['2012-01-03', '2012-01-04']]);
    expect(wm.W).toBeCloseTo(wFromOuluCountsPerMinute(6000), 12);
  });

  it('daily means', () => {
    expect(dailyMeans(rec).map((d) => [d.day, d.mean, d.n])).toEqual([
      ['2012-01-01', 6000, 4],
      ['2012-01-02', 6000, 4],
      ['2012-01-03', 6400, 4],
      ['2012-01-04', 6400, 4],
    ]);
  });
});

describe('calibrateMonitor on a synthetic linear relation', () => {
  // 20 days; target monitor level 3000 + 10·d; Oulu = 100 + 1.25 · target, sample by sample, except
  // on 10–12 Feb (the target window), where Oulu is wildly off — those days must not enter the fit.
  const target: MonitorRecord[] = [];
  const oulu: MonitorRecord[] = [];
  for (let d = 1; d <= 20; d++) {
    const day = `2012-02-${String(d).padStart(2, '0')}`;
    const inWindow = d >= 10 && d <= 12;
    for (let h = 0; h < 4; h++) {
      const t = Date.UTC(2012, 1, d, 6 * h);
      const rate = 3000 + 10 * d + [-3, 3, -1, 1][h]!;
      target.push({ t, day, rate });
      oulu.push({ t, day, rate: inWindow ? 9000 + 50 * h : 100 + 1.25 * rate });
    }
  }
  const excludeWindow = { startUtc: '2012-02-10T00:00:00Z', endUtc: '2012-02-12T23:55:00Z' };

  it('recovers slope and intercept, with the target window really excluded', () => {
    const cal = calibrateMonitor(target, oulu, { excludeWindow, minSamplesPerDay: 1 });
    expect(cal.slope).toBeCloseTo(1.25, 9);
    expect(cal.intercept).toBeCloseTo(100, 6);
    expect(cal.r2).toBeCloseTo(1, 9);
    expect(cal.n).toBe(17);
    expect(cal.days).toHaveLength(17);
    expect(cal.excludedDays).toBe(3);
    for (const d of ['2012-02-10', '2012-02-11', '2012-02-12']) expect(cal.days).not.toContain(d);
    expect(cal.slopeCI95[0]).toBeLessThanOrEqual(1.25 + 1e-9);
    expect(cal.slopeCI95[1]).toBeGreaterThanOrEqual(1.25 - 1e-9);
    expect(ouluEquivalent(cal, 3200)).toBeCloseTo(100 + 1.25 * 3200, 6);
  });

  it('without the exclusion the outlying window would bias the fit (the test above is not vacuous)', () => {
    const elsewhere = { startUtc: '2012-03-01T00:00:00Z', endUtc: '2012-03-02T23:55:00Z' };
    const cal = calibrateMonitor(target, oulu, { excludeWindow: elsewhere, minSamplesPerDay: 1 });
    expect(cal.n).toBe(20);
    expect(Math.abs(cal.slope - 1.25)).toBeGreaterThan(0.1);
  });
});

const ouluPath = join(REPO_ROOT, OULU_RAD_FILE);
const haveOulu = existsSync(ouluPath);

describe('reproduction of the headline W from the Oulu record', () => {
  it.skipIf(!haveOulu)(
    `SEP-masked W = 47.50 (Zeitlin window) and 49.88 (full cruise) ±0.01${haveOulu ? '' : ` — SKIPPED: ${OULU_RAD_FILE} is not in the repository (external data, added by the author; see data/monitors/README.md)`}`,
    () => {
      const rec = parseMonitorCsv(readFileSync(ouluPath, 'utf8'));
      const zeitlin = wForWindow(rec, ZEITLIN_WINDOW, SEP_MASK_DAYS_UTC);
      const full = wForWindow(rec, FULL_CRUISE_WINDOW, SEP_MASK_DAYS_UTC);
      expect(Math.abs(zeitlin.W - 47.5)).toBeLessThan(0.01);
      expect(Math.abs(full.W - 49.88)).toBeLessThan(0.01);
    },
  );
});

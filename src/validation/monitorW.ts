/**
 * Solar-modulation parameter W from a neutron-monitor record (ARCHITECTURE.md §6).
 *
 * The record itself is external data and is put into data/monitors/ by a person (see
 * data/monitors/README.md); this module only reads it. W follows the Matthiä relation already used
 * for the MSL/RAD headline (`wFromOuluCountsPerMinute`), averaged over a window with whole UTC days
 * of solar-particle events masked out, exactly as in scripts/check_oulu_db.py: samples with
 * non-positive rates are dropped, the window is inclusive at both ends, a masked day is excluded
 * whole.
 *
 * A different monitor can be mapped onto Oulu by an ordinary least-squares fit of Oulu daily means
 * on that monitor's daily means over the overlapping days, EXCLUDING the target window (so the
 * calibration does not use the data it is applied to); the slope is reported with its 95 % CI.
 */
import { wFromOuluCountsPerMinute } from '../../data/gcr/matthia2013.js';
import { linearRegression, type Regression } from './pstarStats.js';

export interface MonitorRecord {
  /** UTC milliseconds */
  t: number;
  /** UTC day, YYYY-MM-DD */
  day: string;
  /** corrected count rate, counts per MINUTE */
  rate: number;
}

export interface MonitorWindow {
  startUtc: string;
  endUtc: string;
}

/** Averaging windows of the MSL/RAD comparison (data/gcr/matthia2013.ts, scripts/check_oulu_db.py). */
export const ZEITLIN_WINDOW: MonitorWindow = { startUtc: '2011-12-06T00:00:00Z', endUtc: '2012-07-14T23:55:00Z' };
export const FULL_CRUISE_WINDOW: MonitorWindow = { startUtc: '2011-11-26T00:00:00Z', endUtc: '2012-08-06T23:55:00Z' };
/** File name the author saves the Oulu 5-min record under (data/monitors/README.md). */
export const OULU_RAD_FILE = 'data/monitors/OULU_2011-11-26_2012-08-07.csv';

const TS_RE = /^\s*(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?\s*(Z|UTC|[+-]00:?00)?\s*$/i;

/** Parse a UTC timestamp ("2011-11-26 00:00:00", ISO with Z, or a bare date) to ms; NaN if not. */
export function parseUtc(s: string): number {
  const m = TS_RE.exec(s.replace(/^"|"$/g, ''));
  if (!m) return Number.NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0), Number(m[6] ?? 0));
}

const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
const norm = (h: string): string => h.trim().replace(/^"|"$/g, '').toLowerCase().replace(/[\s_\-]/g, '');

export interface ParsedMonitorCsv {
  records: MonitorRecord[];
  /** header of the rate column as found in the file */
  rateColumn: string;
  /** 60 if the column was in counts per second and was converted to counts per minute, else 1 */
  rateFactor: number;
  skipped: number;
}

/**
 * Parse an Oulu-webform CSV (`Timestamp`, `CorrectedCountRate[cts/min]`). Tolerates `;` or `,`
 * separators, quoted headers, comment lines starting with '#', header spelling variants (case,
 * spaces, underscores) and a decimal comma when the separator is `;`. Samples with a missing,
 * non-numeric or non-positive rate are skipped. A rate column in counts/s is converted to counts/min.
 */
export function parseMonitorCsvDetailed(text: string): ParsedMonitorCsv {
  const lines = text.split(/\r?\n/);
  let h = 0;
  while (h < lines.length && (lines[h]!.trim() === '' || lines[h]!.trim().startsWith('#') || !/timestamp|datetime|date|time/i.test(lines[h]!))) h++;
  if (h >= lines.length) throw new Error('CSV монитора: не найдена строка заголовка (нужен столбец Timestamp)');
  const headerLine = lines[h]!;
  const sep = (headerLine.match(/;/g)?.length ?? 0) > (headerLine.match(/,/g)?.length ?? 0) ? ';' : (headerLine.includes(',') ? ',' : (headerLine.includes('\t') ? '\t' : ','));
  const header = headerLine.split(sep);
  const hn = header.map(norm);
  const tCol = hn.findIndex((c) => c === 'timestamp' || c.startsWith('timestamp') || c === 'datetime' || c === 'time' || c === 'date');
  let rCol = hn.findIndex((c) => c.includes('corrected') && (c.includes('count') || c.includes('rate')));
  if (rCol < 0) rCol = hn.findIndex((c) => c.includes('corr'));
  if (tCol < 0) throw new Error(`CSV монитора: нет столбца Timestamp в заголовке «${headerLine.trim()}»`);
  if (rCol < 0) throw new Error(`CSV монитора: нет столбца CorrectedCountRate в заголовке «${headerLine.trim()}»`);
  const rateColumn = header[rCol]!.trim().replace(/^"|"$/g, '');
  const rn = hn[rCol]!;
  const perSecond = !rn.includes('min') && /\/s(ec|econd)?([\])]|$)|persec/.test(rn);
  const rateFactor = perSecond ? 60 : 1;

  const records: MonitorRecord[] = [];
  let skipped = 0;
  for (let i = h + 1; i < lines.length; i++) {
    const line = lines[i]!;
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    const cells = line.split(sep);
    const t = parseUtc(cells[tCol] ?? '');
    let raw = (cells[rCol] ?? '').trim().replace(/^"|"$/g, '');
    if (sep === ';') raw = raw.replace(',', '.');
    const v = raw === '' ? Number.NaN : Number(raw);
    if (!Number.isFinite(t) || !Number.isFinite(v) || !(v > 0)) {
      skipped++;
      continue;
    }
    records.push({ t, day: dayOf(t), rate: v * rateFactor });
  }
  records.sort((a, b) => a.t - b.t);
  return { records, rateColumn, rateFactor, skipped };
}

export function parseMonitorCsv(text: string): MonitorRecord[] {
  return parseMonitorCsvDetailed(text).records;
}

/** Whole UTC days [from, to] inclusive, as in SEP_MASK_DAYS_UTC. */
export type DayRange = readonly [string, string];

const inMask = (day: string, mask: readonly DayRange[]): boolean => mask.some(([a, b]) => day >= a && day <= b);

export interface WindowMean {
  mean: number;
  n: number;
  days: number;
}

/** Mean rate over a window (inclusive at both ends), whole masked days excluded. */
export function meanRate(records: readonly MonitorRecord[], window: MonitorWindow, maskDays: readonly DayRange[] = []): WindowMean {
  const a = parseUtc(window.startUtc);
  const b = parseUtc(window.endUtc);
  if (!Number.isFinite(a) || !Number.isFinite(b)) throw new RangeError(`окно задано неверно: ${window.startUtc} … ${window.endUtc}`);
  if (a > b) throw new RangeError(`начало окна позже конца: ${window.startUtc} … ${window.endUtc}`);
  let sum = 0;
  let n = 0;
  const days = new Set<string>();
  for (const r of records) {
    if (r.t < a || r.t > b || inMask(r.day, maskDays)) continue;
    sum += r.rate;
    n++;
    days.add(r.day);
  }
  return { mean: n ? sum / n : Number.NaN, n, days: days.size };
}

export interface WindowW extends WindowMean {
  W: number;
}

/** W of the Matthiä model from the mean Oulu rate over the window (NaN if no samples). */
export function wForWindow(records: readonly MonitorRecord[], window: MonitorWindow, maskDays: readonly DayRange[] = []): WindowW {
  const m = meanRate(records, window, maskDays);
  return { ...m, W: m.n ? wFromOuluCountsPerMinute(m.mean) : Number.NaN };
}

/** Does the record cover the window (first sample ≤ start, last sample ≥ end − one cadence step)? */
export function coversWindow(records: readonly MonitorRecord[], window: MonitorWindow): boolean {
  if (records.length < 2) return false;
  const step = records[1]!.t - records[0]!.t;
  return records[0]!.t <= parseUtc(window.startUtc) && records[records.length - 1]!.t >= parseUtc(window.endUtc) - Math.max(0, step);
}

export interface DailyMean {
  day: string;
  mean: number;
  n: number;
}

export function dailyMeans(records: readonly MonitorRecord[]): DailyMean[] {
  const acc = new Map<string, { s: number; n: number }>();
  for (const r of records) {
    const e = acc.get(r.day) ?? { s: 0, n: 0 };
    e.s += r.rate;
    e.n++;
    acc.set(r.day, e);
  }
  return [...acc.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([day, e]) => ({ day, mean: e.s / e.n, n: e.n }));
}

export interface MonitorCalibration extends Regression {
  /** days used in the fit */
  days: string[];
  /** overlapping days left out because they fall in the target window */
  excludedDays: number;
}

/**
 * Oulu daily mean = intercept + slope · target daily mean, fitted on the days both records cover,
 * excluding every day that touches `excludeWindow` (and any `maskDays`). Days with fewer than
 * `minSamplesPerDay` samples in either record are dropped.
 */
export function calibrateMonitor(
  target: readonly MonitorRecord[],
  oulu: readonly MonitorRecord[],
  opts: { excludeWindow: MonitorWindow; maskDays?: readonly DayRange[]; minSamplesPerDay?: number },
): MonitorCalibration {
  const minN = opts.minSamplesPerDay ?? 1;
  const ex0 = dayOf(parseUtc(opts.excludeWindow.startUtc));
  const ex1 = dayOf(parseUtc(opts.excludeWindow.endUtc));
  const ou = new Map(dailyMeans(oulu).map((d) => [d.day, d]));
  const x: number[] = [];
  const y: number[] = [];
  const days: string[] = [];
  let excludedDays = 0;
  for (const d of dailyMeans(target)) {
    const o = ou.get(d.day);
    if (!o || d.n < minN || o.n < minN) continue;
    if (d.day >= ex0 && d.day <= ex1) {
      excludedDays++;
      continue;
    }
    if (opts.maskDays && inMask(d.day, opts.maskDays)) continue;
    x.push(d.mean);
    y.push(o.mean);
    days.push(d.day);
  }
  if (x.length < 3) throw new RangeError(`калибровка: перекрывающихся дней вне целевого окна ${x.length}, нужно не меньше 3`);
  return { ...linearRegression(x, y), days, excludedDays };
}

/** Oulu-equivalent rate (counts/min) of a target-monitor mean through a calibration. */
export function ouluEquivalent(cal: Pick<Regression, 'slope' | 'intercept'>, targetMean: number): number {
  return cal.intercept + cal.slope * targetMean;
}

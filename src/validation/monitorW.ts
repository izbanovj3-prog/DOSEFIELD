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

/**
 * Parse a UTC timestamp ("2011-11-26 00:00:00", ISO with Z, or a bare date) to ms; NaN if it is not
 * one or names an impossible date/time (2012-02-30, 24:00, 12:60 — no silent roll-over).
 */
export function parseUtc(s: string): number {
  const m = TS_RE.exec(s.replace(/^"|"$/g, ''));
  if (!m) return Number.NaN;
  const [y, mo, d, h, mi, se] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0), Number(m[6] ?? 0)];
  const t = Date.UTC(y, mo - 1, d, h, mi, se);
  const back = new Date(t);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d ||
      back.getUTCHours() !== h || back.getUTCMinutes() !== mi || back.getUTCSeconds() !== se) return Number.NaN;
  return t;
}

/** Split one CSV line on `sep`, honouring double quotes ("" = a literal quote). */
export function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === sep) { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

/**
 * A count-rate cell as a number. '' or text without digits ('null', 'NaN', '-') → NaN (the sample is
 * skipped). Accepted: plain numbers; "6,123.4" thousands commas; with `;` separators also a decimal
 * comma "6357,04" and "6.123,4". Anything else containing digits (e.g. "6,12" in a comma-separated
 * file) is ambiguous and throws — a value is never silently truncated.
 */
export function parseRate(raw: string, sep: string, where: string): number {
  const v = raw.trim().replace(/\s+/g, '');
  if (v === '' || !/\d/.test(v)) return Number.NaN;
  if (/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(v)) return Number(v);
  if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(v) && !(sep === ';' && !v.includes('.'))) return Number(v.replace(/,/g, ''));
  if (sep === ';' && /^[+-]?\d+,\d+$/.test(v)) return Number(v.replace(',', '.'));
  if (sep === ';' && /^[+-]?\d{1,3}(\.\d{3})+,\d+$/.test(v)) return Number(v.replace(/\./g, '').replace(',', '.'));
  throw new Error(`CSV монитора, ${where}: значение «${raw}» не распознано как число однозначно`);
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
 * spaces, underscores), quoted cells, thousands separators and a decimal comma when the separator is
 * `;` (see parseRate). Samples with a missing, non-numeric or non-positive rate, or an impossible
 * timestamp, are skipped; a row with the wrong number of fields or an ambiguous number throws. A rate column in counts/s is converted to counts/min.
 */
export function parseMonitorCsvDetailed(text: string): ParsedMonitorCsv {
  const lines = text.split(/\r?\n/);
  let h = 0;
  while (h < lines.length && (lines[h]!.trim() === '' || lines[h]!.trim().startsWith('#') || !/timestamp|datetime|date|time/i.test(lines[h]!))) h++;
  if (h >= lines.length) throw new Error('CSV монитора: не найдена строка заголовка (нужен столбец Timestamp)');
  const headerLine = lines[h]!;
  const sep = (headerLine.match(/;/g)?.length ?? 0) > (headerLine.match(/,/g)?.length ?? 0) ? ';' : (headerLine.includes(',') ? ',' : (headerLine.includes('\t') ? '\t' : ','));
  const header = splitCsvLine(headerLine, sep);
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
    const cells = splitCsvLine(line, sep);
    if (cells.length !== header.length) {
      throw new Error(`CSV монитора, строка ${i + 1}: полей ${cells.length}, в заголовке ${header.length} — возможно, разделитель «${sep}» внутри числа без кавычек`);
    }
    const t = parseUtc(cells[tCol] ?? '');
    const v = parseRate(cells[rCol] ?? '', sep, `строка ${i + 1}`);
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

export interface WindowCoverage {
  /** UTC days touched by the window, masked days excluded */
  expectedDays: number;
  /** of those, days with at least one sample */
  daysWithData: number;
  fraction: number;
}

/** Day coverage of a window by the record (whole UTC days; a partly covered day counts as covered). */
export function windowCoverage(records: readonly MonitorRecord[], window: MonitorWindow, maskDays: readonly DayRange[] = []): WindowCoverage {
  const a = parseUtc(window.startUtc);
  const b = parseUtc(window.endUtc);
  if (!Number.isFinite(a) || !Number.isFinite(b) || a > b) throw new RangeError(`окно задано неверно: ${window.startUtc} … ${window.endUtc}`);
  const have = new Set<string>();
  for (const r of records) if (r.t >= a && r.t <= b) have.add(r.day);
  let expectedDays = 0;
  let daysWithData = 0;
  for (let d = Date.UTC(new Date(a).getUTCFullYear(), new Date(a).getUTCMonth(), new Date(a).getUTCDate()); d <= b; d += 86_400_000) {
    const day = dayOf(d);
    if (inMask(day, maskDays)) continue;
    expectedDays++;
    if (have.has(day)) daysWithData++;
  }
  return { expectedDays, daysWithData, fraction: expectedDays ? daysWithData / expectedDays : 0 };
}

/** Minimum share of window days with data for a W to be computed (w_from_monitor, benchmarks). */
export const MIN_WINDOW_COVERAGE = 0.9;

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

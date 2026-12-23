/**
 * A5 — from pixel readings of a published figure to rows of the reference table (a5_applicability_map.ts).
 *   npx tsx research/overnight/scripts/a5_digitize.ts <readings.json> [> reference.csv]
 * Two people read the same curve independently, each with their own axis calibration. The script turns
 * pixels into values, adds the reading error to the error of the source, and refuses to average readings
 * that disagree. It holds no reference values and does not call the model.
 * Instruction (Russian): research/overnight/A5_INSTRUCTION_RU.md
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { COLUMNS, parseReference } from './a5_applicability_map.js';

export interface Axis { scale: 'linear' | 'log'; marks: Array<[pixel: number, value: number]> }
export interface Reading { reader: string; date: string; x: Axis; y: Axis; points: Array<{ t: number; px: number; py: number }> }
export interface ReadingsFile {
  source: string; page: string; figure: string;
  quantity: 'D' | 'H' | 'Q'; units: string; material: string; medium: string;
  W: number; W_basis: string; geometry: string; q_definition: string;
  source_rel_sigma: number; source_sigma_basis: string;
  readings: Reading[];
}

/** Largest tolerated relative difference of the two readings. A larger one means a wrong curve or axis. */
export const MAX_READER_DIFF = 0.05;
/** Largest tolerated distance of a reading from its nominal thickness, as a share of the calibrated span. */
export const MAX_T_OFFSET = 0.02;

/** Pixel → value by least squares over ≥ 3 axis marks (in log10 for a log axis); `resid` is the worst mark, in pixels. */
export function calibrate(axis: Axis): { value: (px: number) => number; perPixel: number; resid: number; span: number; log: boolean } {
  const log = axis.scale === 'log';
  if (!log && axis.scale !== 'linear') throw new Error('axis scale must be linear or log');
  if (!Array.isArray(axis.marks) || axis.marks.length < 3) throw new Error('at least 3 axis marks are needed: two cannot show a mistake');
  const P = axis.marks.map((m) => m[0]), V = axis.marks.map((m) => (log ? Math.log10(m[1]) : m[1]));
  if (![...P, ...V].every(Number.isFinite)) throw new Error('axis marks must be numbers (> 0 on a log axis)');
  const n = P.length, mp = P.reduce((a, b) => a + b, 0) / n, mv = V.reduce((a, b) => a + b, 0) / n;
  const pp = P.reduce((a, p) => a + (p - mp) ** 2, 0);
  const slope = P.reduce((a, p, i) => a + (p - mp) * (V[i]! - mv), 0) / pp;
  if (!Number.isFinite(slope) || slope === 0) throw new Error('axis marks coincide');
  const raw = (px: number): number => mv + slope * (px - mp);
  const resid = Math.max(...P.map((p, i) => Math.abs((V[i]! - raw(p)) / slope)));
  if (resid > 3) throw new Error(`axis marks are ${resid.toFixed(1)} px off a straight line: wrong mark or wrong scale (${axis.scale})`);
  return { value: (px) => (log ? 10 ** raw(px) : raw(px)), perPixel: Math.abs(slope), resid, span: Math.max(...V) - Math.min(...V), log };
}

export interface DigitizedPoint { t: number; value: number; sigma: number; readerDiff: number }

export function digitize(f: ReadingsFile): DigitizedPoint[] {
  for (const k of ['source', 'page', 'figure', 'units', 'material', 'medium', 'W_basis', 'geometry', 'q_definition', 'source_sigma_basis'] as const) {
    if (typeof f[k] !== 'string' || f[k].trim() === '') throw new Error(`${k} is empty`);
  }
  if (!Number.isFinite(f.W)) throw new Error('W is not a number');
  if (!(f.source_rel_sigma >= 0 && f.source_rel_sigma < 1)) throw new Error('source_rel_sigma must be a relative error, 0…1');
  if (f.quantity !== 'D' && !/60(?!\d)/.test(f.q_definition)) throw new Error('H and Q are compared only for Q(L) of ICRP 60');
  if (f.readings?.length !== 2) throw new Error('exactly two independent readings are needed');
  const [a, b] = f.readings as [Reading, Reading];
  const who = (r: Reading): string => (r.reader ?? '').trim().toLowerCase();
  if (!who(a) || !who(b) || who(a) === who(b)) throw new Error('the two readings must name two different people');
  for (const r of [a, b]) if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date)) throw new Error(`${r.reader}: date must be YYYY-MM-DD`);
  if (a.points.length === 0 || a.points.map((p) => p.t).join() !== b.points.map((p) => p.t).join()) throw new Error('both readings must list the same thicknesses in the same order');
  if (a.points.some((p, i) => i > 0 && p.t <= a.points[i - 1]!.t)) throw new Error('thicknesses must increase');

  const read = [a, b].map((r) => {
    const X = calibrate(r.x), Y = calibrate(r.y);
    if (X.log) throw new Error('the thickness axis must be linear');
    return r.points.map((p) => {
      const off = X.value(p.px) - p.t;
      if (!(Math.abs(off) <= MAX_T_OFFSET * X.span)) throw new Error(`${r.reader}, t = ${p.t}: the point lies at t = ${X.value(p.px).toFixed(2)}`);
      const v = Y.value(p.py);
      const px = 1 + Y.resid; // one pixel of the click plus the misfit of the axis
      return { v, dv: Y.log ? v * Math.LN10 * Y.perPixel * px : Y.perPixel * px, dt: X.perPixel * (1 + X.resid) + Math.abs(off) };
    });
  }) as [Array<{ v: number; dv: number; dt: number }>, Array<{ v: number; dv: number; dt: number }>];

  const mean = a.points.map((_, i) => (read[0][i]!.v + read[1][i]!.v) / 2);
  return a.points.map(({ t }, i) => {
    const [p, q] = [read[0][i]!, read[1][i]!];
    const value = mean[i]!;
    const readerDiff = Math.abs(p.v - q.v) / value;
    if (!(readerDiff <= MAX_READER_DIFF)) throw new Error(`t = ${t}: the readings differ by ${(100 * readerDiff).toFixed(1)} %, more than ${100 * MAX_READER_DIFF} %; read the point again`);
    // steepest neighbouring slope turns the error in thickness into an error in value
    const slope = Math.max(0, ...[i - 1, i + 1].filter((j) => j >= 0 && j < mean.length).map((j) => Math.abs((mean[j]! - value) / (a.points[j]!.t - t))));
    const reading = Math.max(Math.abs(p.v - q.v) / Math.SQRT2, p.dv, q.dv);
    return { t, value, readerDiff, sigma: Math.hypot(f.source_rel_sigma * value, reading, slope * Math.max(p.dt, q.dt)) };
  });
}

const cell = (s: string): string => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/** Reference table (header + rows); it must pass the same gate as a table typed by hand. */
export function toReferenceCsv(f: ReadingsFile): string {
  const points = digitize(f); // checks the file first
  const [a, b] = f.readings as [Reading, Reading];
  const later = [a.date, b.date].sort()[1]!;
  const rows = points.map((p) => [f.quantity, f.material, p.t, f.W, p.value.toPrecision(4), p.sigma.toPrecision(2), f.units, f.medium, f.source, f.page, f.figure, a.reader, b.reader, later].map((x) => cell(String(x))).join(','));
  const csv = [COLUMNS.join(','), ...rows].join('\n') + '\n';
  parseReference(csv);
  return `# W: ${f.W_basis}\n# geometry: ${f.geometry}\n# Q(L): ${f.q_definition}\n# error of the source: ${f.source_sigma_basis}\n`.replace(/\n(?!#|$)/g, ' ') + csv;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2];
  if (!file) { console.error('usage: a5_digitize.ts <readings.json>  (instruction: research/overnight/A5_INSTRUCTION_RU.md)'); process.exit(2); }
  try { process.stdout.write(toReferenceCsv(JSON.parse(readFileSync(file, 'utf8')) as ReadingsFile)); }
  catch (e) { console.error(`No table: ${(e as Error).message}`); process.exit(1); }
}

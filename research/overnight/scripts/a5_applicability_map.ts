/**
 * A5 — applicability map ε(t, W) of the primaries-mode model against a PUBLISHED reference table.
 *   npx tsx research/overnight/scripts/a5_applicability_map.ts <reference.csv>
 * The reference is typed in by a person. Every row must name who entered it and who checked it, on
 * what date; without that the script stops (exit 1) and prints no map. No reference values are shipped.
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { computeShieldedDose } from '../../../src/dose/shieldedDose.js';
import { splitCsvLine } from '../../../src/validation/monitorW.js';

export const COLUMNS = ['quantity', 'material', 't_gcm2', 'W', 'value', 'sigma', 'units', 'medium', 'source', 'page', 'figure_or_table', 'entered_by', 'checked_by', 'checked_on'] as const;
/** The model's own declared input band (evidence/uq_mc, README) — a stated band, not a tuned threshold. */
export const DECLARED_BAND = 0.205;
const UNITS: Record<string, string> = { D: 'mGy/day', H: 'mSv/day', Q: '1' };

export interface RefRow { quantity: 'D' | 'H' | 'Q'; material: string; t: number; W: number; value: number; sigma: number }
export type Region = 'within band' | 'outside band' | 'inconclusive';

/** Parse and check a reference table; throws with the line number on the first problem. */
export function parseReference(text: string): RefRow[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '' && !l.startsWith('#'));
  const head = splitCsvLine(lines[0] ?? '', ',').map((s) => s.trim());
  if (head.join() !== COLUMNS.join()) throw new Error(`header must be exactly: ${COLUMNS.join(',')}`);
  if (lines.length < 2) throw new Error('no data rows: the reference values must be entered by a person');
  const seen = new Set<string>();
  return lines.slice(1).map((line, i) => {
    const c = splitCsvLine(line, ',').map((s) => s.trim());
    const bad = (m: string): never => { throw new Error(`row ${i + 1}: ${m}`); };
    if (c.length !== COLUMNS.length) bad(`${c.length} fields, expected ${COLUMNS.length}`);
    const r = Object.fromEntries(COLUMNS.map((k, j) => [k, c[j]!])) as Record<(typeof COLUMNS)[number], string>;
    for (const k of COLUMNS) if (r[k] === '') bad(`${k} is empty`);
    if (!(r.quantity in UNITS)) bad('quantity must be D, H or Q');
    if (r.units !== UNITS[r.quantity]) bad(`units of ${r.quantity} must be ${UNITS[r.quantity]}`);
    if (!['water', 'tissue'].includes(r.medium)) bad('medium must be water or tissue; no silicon conversion is applied here');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.checked_on)) bad('checked_on must be YYYY-MM-DD');
    const num = (k: 't_gcm2' | 'W' | 'value' | 'sigma'): number => { const v = Number(r[k]); return Number.isFinite(v) ? v : bad(`${k} is not a number`); };
    const o = { quantity: r.quantity as RefRow['quantity'], material: r.material, t: num('t_gcm2'), W: num('W'), value: num('value'), sigma: num('sigma') };
    if (o.t < 0 || o.W < 0 || o.W > 130) bad('t must be ≥ 0 and W in 0…130');
    if (!(o.value > 0) || !(o.sigma > 0)) bad('value and sigma (including the reading error) must be > 0');
    const key = [o.quantity, o.material, o.t, o.W].join('|');
    if (seen.has(key)) bad('duplicate point');
    seen.add(key);
    return o;
  });
}

/** ε = model/reference − 1 with the reference error, and its region at 2σ against the declared band. */
export function classify(model: number, value: number, sigma: number): { eps: number; sEps: number; region: Region } {
  const eps = model / value - 1;
  const sEps = (model / value) * (sigma / value);
  const lo = Math.abs(eps) - 2 * sEps, hi = Math.abs(eps) + 2 * sEps;
  return { eps, sEps, region: hi < DECLARED_BAND ? 'within band' : lo > DECLARED_BAND ? 'outside band' : 'inconclusive' };
}

export interface MapRow extends RefRow { model: number; eps: number; sEps: number; region: Region; notes: string[] }

export function buildMap(rows: RefRow[]): MapRow[] {
  const out: MapRow[] = rows.map((r) => {
    const m = computeShieldedDose(r.material, r.t, r.W);
    const model = { D: m.absorbedDose_mGy_day, H: m.doseEquivalent_mSv_day, Q: m.meanQ }[r.quantity];
    return { ...r, model, ...classify(model, r.value, r.sigma), notes: [] };
  });
  for (const r of out) {
    const same = out.filter((o) => o.material === r.material && o.W === r.W);
    // Good H from a low D and a high ⟨Q⟩ is cancellation, not accuracy.
    if (r.quantity === 'H' && r.region === 'within band') {
      const D = same.find((o) => o.quantity === 'D' && o.t === r.t), Q = same.find((o) => o.quantity === 'Q' && o.t === r.t);
      if (D && Q && D.eps * Q.eps < 0 && Math.abs(D.eps) > 2 * D.sEps && Math.abs(Q.eps) > 2 * Q.sEps) r.notes.push('errors of D and Q cancel');
    }
    // Wrong direction: the reference rises with t beyond its error while the model falls.
    const prev = same.filter((o) => o.quantity === r.quantity && o.t < r.t).sort((a, b) => b.t - a.t)[0];
    if (prev && r.value - prev.value > 2 * Math.hypot(r.sigma, prev.sigma) && r.model < prev.model) r.notes.push('DO NOT USE: trend has the wrong sign');
  }
  return out.sort((a, b) => a.quantity.localeCompare(b.quantity) || a.material.localeCompare(b.material) || a.W - b.W || a.t - b.t);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2];
  if (!file) { console.error('usage: a5_applicability_map.ts <reference.csv>  (schema: research/overnight/A5_APPLICABILITY_MAP.md)'); process.exit(2); }
  try {
    const map = buildMap(parseReference(readFileSync(file, 'utf8')));
    console.log('quantity,material,W,t_gcm2,reference,model,eps_pct,sigma_eps_pct,region,notes');
    for (const r of map) console.log([r.quantity, r.material, r.W, r.t, r.value, r.model.toPrecision(5), (100 * r.eps).toFixed(1), (100 * r.sEps).toFixed(1), r.region, r.notes.join('; ')].join(','));
  } catch (e) { console.error(`No map: ${(e as Error).message}`); process.exit(1); }
}

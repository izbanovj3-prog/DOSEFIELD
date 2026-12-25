/**
 * The editorial figures (SVG). Every curve, bar and label is read from the Model that main.ts
 * publishes: the worker's curve nodes, its spectrum, its validation summary. No dose value is
 * written in this file. Colours are CSS custom properties (styles.css, `--f-*`), so the light and
 * dark themes and the night sections restyle a figure without redrawing it.
 *
 * Numbers keep a decimal point in both languages, like the rest of the site (ARCHITECTURE.md §10).
 */
import { t, tf } from './i18n.js';
import { qualityFactorICRP60 } from '../physics/qualityFactor.js'; // read-only: the Q(L) the engine uses
import { CURVE_END, MATS, at, cm, isRough, roughFrom } from './model.js';
import type { Mat, Model, Quantity, Slab } from './model.js';
import type { CurveSeries } from './dose.worker.js';
import type { SpectrumData } from './spectrum.js';
import type { ValidationSummary } from '../validation/validationSummary.js';

const f = (v: number): string => v.toFixed(2);
export const esc = (s: string | number): string =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const C = {
  bg: 'var(--f-bg)', ink: 'var(--f-ink)', mut: 'var(--f-mut)', faint: 'var(--f-faint)', grid: 'var(--f-grid)',
  hot: 'var(--f-hot)', other: 'var(--f-other)', band: 'var(--f-band)', zone: 'var(--f-zone)',
} as const;

interface TextOpt { c?: string; s?: number; a?: 'start' | 'middle' | 'end'; w?: number; halo?: string }
const tx = (x: number, y: number, s: string | number, o: TextOpt = {}): string =>
  `<text x="${f(x)}" y="${f(y)}" fill="${o.c ?? C.mut}" font-size="${o.s ?? 13}" text-anchor="${o.a ?? 'start'}" font-weight="${o.w ?? 400}"` +
  `${o.halo ? ` paint-order="stroke" stroke="${o.halo}" stroke-width="6" stroke-linejoin="round"` : ''}>${esc(s)}</text>`;
const ln = (x1: number, y1: number, x2: number, y2: number, c: string, w = 1, d = ''): string =>
  `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${c}" stroke-width="${w}"${d ? ` stroke-dasharray="${d}"` : ''}/>`;
type P = [number, number];
const pts = (p: P[]): string => p.map((q) => `${f(q[0])} ${f(q[1])}`).join('L');
const path = (p: P[], c: string, w = 1.5, dash = ''): string =>
  p.length > 1 ? `<path d="M${pts(p)}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>` : '';
function put(el: HTMLElement, body: string, label = ''): void {
  const w = el.clientWidth;
  const h = el.clientHeight;
  el.innerHTML = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}>${body}</svg>`;
}
/** Push labels apart so that no two touch, keeping them inside [lo, hi]. */
function spread<T extends { y: number }>(a: T[], gap: number, lo: number, hi: number): T[] {
  a.sort((p, q) => p.y - q.y);
  a.forEach((o, i) => { o.y = Math.max(o.y, i ? a[i - 1]!.y + gap : lo); });
  const n = a.length - 1;
  if (n >= 0 && a[n]!.y > hi) {
    a[n]!.y = hi;
    for (let i = n - 1; i >= 0; i--) a[i]!.y = Math.min(a[i]!.y, a[i + 1]!.y - gap);
  }
  return a;
}

/** Section hatching, one per material, the way a drawing office marks a cut face. */
const HATCH: Record<Mat, { w: number; h: number; r: number; body: string }> = {
  aluminum: { w: 7, h: 7, r: 45, body: `<path d="M0 0V7" stroke="${C.ink}" stroke-width="2.2"/>` },
  polyethylene: { w: 7, h: 7, r: 45, body: `<path d="M0 0V7M0 0H7" stroke="${C.ink}" stroke-width="1.5"/>` },
  water: { w: 9, h: 7, r: 0, body: `<path d="M0 3.5H6" stroke="${C.ink}" stroke-width="1.1"/>` },
  methane: { w: 7, h: 7, r: 0, body: `<circle cx="3.5" cy="3.5" r="1.1" fill="${C.ink}"/>` },
  hydrogen: { w: 10, h: 10, r: 0, body: `<circle cx="5" cy="5" r=".9" fill="${C.ink}"/>` },
};
let nid = 0;
/** One <pattern> per use: the id must be unique in the page, the material key is a constant. */
function hatch(m: Mat): { id: string; def: string } {
  const h = HATCH[m];
  const id = `hatch${nid++}`;
  return {
    id,
    def: `<pattern id="${id}" width="${h.w}" height="${h.h}" patternUnits="userSpaceOnUse"${h.r ? ` patternTransform="rotate(${h.r})"` : ''}><rect width="10" height="10" fill="${C.bg}"/>${h.body}</pattern>`,
  };
}

const name = (m: Mat): string => t(`mat.${m}`);
export const nameOf = (m: Mat): string => t(`mat.of.${m}`);
/** Chemical symbols in both languages; polyethylene's abbreviation is a word (PE / ПЭ). */
export const sym = (m: Mat): string =>
  m === 'polyethylene' ? t('mat.sym.polyethylene') : { aluminum: 'Al', water: 'H₂O', hydrogen: 'H₂', methane: 'CH₄' }[m];
export const decimals = (q: Quantity): number => (q === 'D' ? 3 : 2);
const axis = (q: Quantity): string => t(q === 'H' ? 'fig.axis.H' : q === 'D' ? 'fig.axis.D' : 'fig.axis.Q');

export interface DoseOptions {
  q?: Quantity;
  /** font size; the figure scales its margins with it (projector) */
  fs?: number;
  slab?: number;
  /** draw the marker of a single layer at this areal density while it moves (talk) */
  at?: number;
  /** false: the marker is moving, so no number is written */
  tag?: boolean;
  /** the value belongs to an earlier configuration: an open marker without a number */
  stale?: boolean;
  /** keep this end of the axis while the pointer drags along it */
  xMax?: number;
}
/** Where a pointer lands on the figure: kept on the element, read by the drag handler. */
export interface DoseScale { x0: number; x1: number; max: number }

/**
 * Dose against areal density, with the shield itself drawn as the axis. The curves are the app's
 * single-layer curves; a two-layer stack is one point at its total areal density, because the app
 * calculates that stack and not a curve for it.
 */
export function dose(el: HTMLElement, m: Pick<Model, 'layers' | 'curves' | 'cur' | 'bandRel'>, o: DoseOptions = {}): DoseScale | null {
  const w = el.clientWidth;
  const h = el.clientHeight;
  const c = m.curves;
  if (w < 120 || !c) return null;
  const q = o.q ?? 'H';
  const nar = w < 560;
  const fs = o.fs ?? 13;
  const k = fs / 13;
  const big = fs > 13;
  const slab = o.slab ?? (nar ? 52 : 62);
  const showSlab = slab > 0;
  const two = m.layers.length > 1;
  const l1 = m.layers[0]!;
  const sel = l1.material;
  const tt = o.at ?? m.layers.reduce((a, l) => a + l.thickness, 0);
  const xMax = o.xMax ?? (tt > CURVE_END ? 2 * CURVE_END : CURVE_END);
  const x0 = (nar && q !== 'D' ? 26 : 34) * k;
  const x1 = w - (nar ? 42 : 106) * k;
  const top = 26 * k;
  const y0 = h - (slab + 44 * k);
  const peak = Math.max(...MATS.map((x) => c[x]!.reduce((a, p) => Math.max(a, p[q]), 0))) * (q === 'H' ? 1 + m.bandRel : 1);
  const [nominal, step] = { H: [3.6, 1], D: [0.6, 0.2], Q: [7, 2] }[q] as [number, number];
  const max = Math.max(nominal, peak * 1.02);
  const X = (v: number): number => x0 + (v / xMax) * (x1 - x0);
  const Y = (v: number): number => y0 - (v / max) * (y0 - top);
  const V = (x: Mat, v: number): number => at(c[x]!, v, q);
  const seg = (x: Mat, a: number, b: number): P[] =>
    [a, ...c[x]!.map((p) => p.t).filter((v) => v > a && v < b), b].map((v) => [X(v), Y(V(x, v))] as P);

  let s = '';
  for (let v = 0; v <= max + 1e-9; v += step) {
    s += ln(x0, Y(v), x1, Y(v), v ? C.grid : C.faint) + tx(x0 - 8 * k, Y(v) + 4.5 * k, v.toFixed(q === 'D' ? 1 : 0), { s: fs, a: 'end' });
  }
  s += tx(nar ? 0 : x0, 12 * k, axis(q), { s: fs });
  for (let v = 0; v <= xMax; v += xMax / 4) s += tx(X(v), h - 22 * k, v, { s: fs, a: 'middle' });
  s += tx((x0 + x1) / 2, h - 4, t('fig.axis.t'), { s: fs, a: 'middle' });

  // the input band belongs to the calculated value: along the curve for one layer, a bar for a stack
  if (q === 'H' && m.bandRel > 0 && !two) {
    const e = (g: number): P[] => c[sel]!.map((p) => [X(p.t), Y(p.H * g)] as P);
    s += `<path d="M${pts([...e(1 + m.bandRel), ...e(1 - m.bandRel).reverse()])}Z" fill="${C.band}"/>`;
  }
  const inStack = (x: Mat): boolean => m.layers.some((l) => l.material === x);
  for (const x of MATS) {
    if (!two && x === sel) continue;
    const mine = two && inStack(x);
    s += path(seg(x, 0, roughFrom(x)), mine ? C.ink : C.other, mine ? 1.9 : 1.4) + path(seg(x, roughFrom(x), CURVE_END), mine ? C.ink : C.other, mine ? 1.9 : 1.4, '3 4');
  }
  if (!two) s += path(seg(sel, 0, roughFrom(sel)), C.hot, big ? 3.2 : 2.6) + path(seg(sel, roughFrom(sel), CURVE_END), C.hot, big ? 3.2 : 2.6, '7 5');
  for (const e of spread(MATS.map((x) => ({ x, y: Y(V(x, CURVE_END)) + 4 * k })), fs + 3.5, top + 8, y0 + 2)) {
    const on = two ? inStack(e.x) : e.x === sel;
    // on the longer axis of a thick stack the names move to the margin, clear of its marker
    if (xMax > CURVE_END) s += path([[X(CURVE_END) + 3, Y(V(e.x, CURVE_END))], [x1 + 5, e.y - 4 * k]], C.faint, 1);
    s += tx(x1 + 9, e.y, nar ? sym(e.x) : name(e.x), { c: on ? (two ? C.ink : C.hot) : C.mut, s: fs, w: on ? 600 : 400 });
  }

  // the shield, hatched by material, on the same areal-density scale as the axis
  const cx = X(tt);
  const sy = y0 + 1;
  const sh = slab - 8;
  if (showSlab) {
    s += `<rect x="${f(x0)}" y="${f(sy)}" width="${f(x1 - x0)}" height="${f(sh)}" fill="none" stroke="${C.faint}" stroke-dasharray="2 3"/>`;
    let from = 0;
    const slabs: Slab[] = o.at !== undefined ? [{ material: sel, thickness: o.at }] : m.layers;
    for (const l of slabs) {
      if (l.thickness > 0) {
        const p = hatch(l.material);
        const a = X(from);
        const b = X(from + l.thickness);
        s += `<defs>${p.def}</defs><rect x="${f(a)}" y="${f(sy)}" width="${f(b - a)}" height="${f(sh)}" fill="url(#${p.id})" stroke="${C.ink}" stroke-width="1.3"/>`;
        const lab = tf('fig.cmOf', { cm: cm(l.material, l.thickness).toFixed(2), mat: nameOf(l.material) });
        const lw = lab.length * fs * 0.56 + 16;
        if (o.tag !== false && b - a > lw + 10) {
          s += `<rect x="${f((a + b - lw) / 2)}" y="${f(sy + sh / 2 - fs * 0.85)}" width="${f(lw)}" height="${f(fs * 1.7)}" fill="${C.bg}"/>` + tx((a + b) / 2, sy + sh / 2 + fs * 0.36, lab, { c: C.ink, s: fs, a: 'middle' });
        }
      }
      from += l.thickness;
    }
  }
  if (!two) {
    const lx = X(roughFrom(sel));
    s += ln(lx, y0 - 7 * k, lx, y0, C.hot, 1.4);
    if (!nar && o.tag !== false) s += tx(cx > lx - 4 && cx < lx + fs * 8 ? cx + 8 : lx + 5, y0 - 7 * k, t('fig.rough'), { s: fs, halo: C.bg });
  }

  // the calculated point
  const val = o.at !== undefined || !two ? V(sel, tt) : m.cur ? m.cur[q] : null;
  if (val !== null) {
    const cy = Y(val);
    if (two && q === 'H' && m.bandRel > 0) s += ln(cx, Y(val * (1 + m.bandRel)), cx, Y(val * (1 - m.bandRel)), C.band, 12);
    s += ln(cx, cy, cx, showSlab ? sy + sh : y0, C.hot, 1.4) + `<circle cx="${f(cx)}" cy="${f(cy)}" r="${big ? 7 : 5.5}" fill="${o.stale ? C.bg : C.hot}" stroke="${o.stale ? C.hot : C.bg}" stroke-width="2.5"/>`;
    if (o.tag !== false && !o.stale) {
      const r = cx > w - 90 * k;
      s += tx(cx + (r ? -9 : 9), cy - 13 * k, val.toFixed(decimals(q)), { c: C.ink, s: fs * 1.45, a: r ? 'end' : 'start', w: 600, halo: C.bg });
    }
  }
  const label = val === null ? axis(q) : tf('fig.dose.aria', { axis: axis(q), t: tt.toFixed(1), value: val.toFixed(decimals(q)) });
  put(el, s, label);
  return { x0, x1, max: xMax };
}

/** One small multiple per material; aluminium stays as the dotted reference. */
export function mini(el: HTMLElement, c: CurveSeries, m: Mat, t0: number, hot: boolean): void {
  const w = el.clientWidth;
  const h = el.clientHeight;
  if (w < 30) return;
  const top = Math.max(...MATS.map((x) => c[x]![0]!.H)) * 1.05;
  const X = (v: number): number => 6 + (v / CURVE_END) * (w - 12);
  const Y = (v: number): number => h - 1 - (v / top) * (h - 6);
  const col = hot ? C.hot : C.ink;
  const seg = (x: Mat, a: number, b: number): P[] =>
    [a, ...c[x]!.map((p) => p.t).filter((v) => v > a && v < b), b].map((v) => [X(v), Y(at(c[x]!, v))] as P);
  const k = Math.min(t0, CURVE_END);
  put(
    el,
    ln(0, h - 0.5, w, h - 0.5, C.faint) +
      (m === 'aluminum' ? '' : path(seg('aluminum', 0, CURVE_END), C.other, 1.2, '1.5 3')) +
      path(seg(m, 0, roughFrom(m)), col, 2.2) + path(seg(m, roughFrom(m), CURVE_END), col, 2.2, '5 4') +
      `<circle cx="${f(X(k))}" cy="${f(Y(at(c[m]!, k)))}" r="4.5" fill="${col}" stroke="${C.bg}" stroke-width="2"/>`,
  );
}

/** The same mass of each material, drawn to one scale in centimetres. */
export function depth(el: HTMLElement, c: CurveSeries, t0: number, chosen: Mat | null): void {
  const w = el.clientWidth;
  const h = el.clientHeight;
  if (w < 120) return;
  const nar = w < 620;
  const order = [...MATS].sort((a, b) => cm(a, t0) - cm(b, t0));
  const l = nar ? 0 : 128;
  const rt = nar ? 0 : 92;
  const big = cm(order[4]!, t0) || 1;
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200].find((q) => big / q <= (nar ? 4 : 8)) ?? 200;
  const X = (v: number): number => l + (v / big) * (w - l - rt - (nar ? 6 : 80));
  const top = nar ? 4 : 28;
  const rh = (h - top - 40) / 5;
  const unit = t('ws.unit.cm');
  const perDay = t('unit.mSvDay');
  let s = '';
  for (let v = 0; v <= big + 1e-9; v += step) s += ln(X(v), top, X(v), h - 40, v ? C.grid : C.faint) + tx(X(v), h - 22, v, { a: v || !nar ? 'middle' : 'start' });
  s += tx(l + (nar ? 0 : (X(big) - l) / 2), h - 3, t('fig.depth.cm'), { a: nar ? 'start' : 'middle' });
  if (!nar) s += tx(w, 14, perDay, { a: 'end' });
  order.forEach((m, i) => {
    const p = hatch(m);
    const y = top + rh * i;
    const bh = Math.min(34, rh - (nar ? 26 : 14));
    const by = nar ? y + 22 : y + (rh - bh) / 2;
    const d = cm(m, t0);
    const hot = m === chosen;
    const col = hot ? C.hot : C.ink;
    const H = at(c[m]!, t0).toFixed(2);
    const rough = isRough(m, t0);
    s += `<g><defs>${p.def}</defs>`;
    if (nar) {
      s += tx(0, y + 14, name(m), { c: col, s: 14, w: hot ? 600 : 400 }) + tx(w, y + 14, `${d.toFixed(2)} ${unit} · ${H} ${perDay}`, { c: C.ink, s: 14, a: 'end' });
      if (rough) s += ln(w - 84, y + 19, w, y + 19, C.ink, 1.3, '1.5 2.5');
    } else {
      s += tx(0, by + bh / 2 + 5, name(m), { c: col, s: 16, w: hot ? 600 : 400 }) + tx(X(d) + 10, by + bh / 2 + 5, `${d.toFixed(2)} ${unit}`, { c: C.ink, s: 15, halo: C.bg });
      s += tx(w, by + bh / 2 + 7, H, { c: col, s: 22, a: 'end' });
      if (rough) s += ln(w - 44, by + bh / 2 + 14, w, by + bh / 2 + 14, col, 1.5, '1.5 2.5');
    }
    s += `<rect x="${l}" y="${f(by)}" width="${f(Math.max(1.5, X(d) - l))}" height="${f(bh)}" fill="url(#${p.id})" stroke="${col}" stroke-width="${hot ? 2 : 1.2}"/></g>`;
  });
  put(el, s, order.map((m) => `${name(m)} ${cm(m, t0).toFixed(2)} ${unit}, ${at(c[m]!, t0).toFixed(2)} ${perDay}`).join('; '));
}

/** Where in energy each element adds its dose, before any shield. Colours: the ion tokens of Fig. 3. */
export const ION_COLOR: Record<string, string> = {
  H: 'var(--hydrogen-line)', He: 'var(--methane-line)', C: 'var(--poly-line)', O: 'var(--water-line)', Fe: 'var(--al-line)', rest: C.other,
};
export function ions(el: HTMLElement, d: SpectrumData): void {
  const w = el.clientWidth;
  const h = el.clientHeight;
  if (w < 120) return;
  const l = 34;
  const rt = 12;
  const top = 28;
  const bot = 44;
  const peak = Math.max(...d.total);
  const step = peak > 1 ? 0.5 : peak > 0.5 ? 0.2 : 0.1;
  const max = peak * 1.1;
  const lo = Math.log10(d.T[0]!);
  const hi = Math.log10(d.T[d.T.length - 1]!);
  const X = (e: number): number => l + ((Math.log10(e) - lo) / (hi - lo)) * (w - l - rt);
  const Y = (v: number): number => h - bot - (v / max) * (h - bot - top);
  const line = (a: number[]): P[] => a.map((v, i) => [X(d.T[i]!), Y(v)] as P);
  let s = '';
  for (let v = 0; v <= max; v += step) s += ln(l, Y(v), w - rt, Y(v), v ? C.grid : C.faint) + tx(l - 8, Y(v) + 4.5, v.toFixed(1), { a: 'end' });
  const ticks = (w < 420 ? [10, 1e3, 1e5] : [10, 100, 1e3, 1e4, 1e5]).filter((e) => Math.log10(e) >= lo - 1e-6 && Math.log10(e) <= hi + 1e-6);
  ticks.forEach((e, i) => { s += tx(X(e), h - 22, String(e).replace(/(?=(\d{3})+$)(?!^)/g, '\u2009'), { a: i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle' }); });
  s += tx(0, 12, t('fig.ions.axis')) + tx((l + w - rt) / 2, h - 4, t('fig.ions.energy'), { a: 'middle' });
  for (const [ion, v] of Object.entries(d.perIon)) s += path(line(v), ION_COLOR[ion] ?? C.other, 2.2);
  s += path(line(d.total), C.ink, 2.4);
  s += tx(X(d.peakT), Y(peak) - 9, t('fig.ions.all'), { c: C.ink, a: 'middle', w: 600 });
  put(el, s, t('fig.ions.axis'));
}

/** Model divided by measurement on a log axis; the grey bar is the measurement's own uncertainty. */
export function ratio(el: HTMLElement, d: ValidationSummary, o: { fs?: number; zone?: boolean } = {}): void {
  const w = el.clientWidth;
  const h = el.clientHeight;
  if (w < 120) return;
  const nar = w < 640;
  const fs = o.fs ?? 13;
  const l = nar ? 0 : 250 * (fs / 13); // holds the longest Russian label
  const top = 28 * (fs / 13);
  const bot = 30 * (fs / 13);
  const rh = (h - top - bot) / 3;
  const X = (v: number): number => l + ((Math.log2(v) + 1.12) / 2.24) * (w - l);
  const zone = o.zone !== false;
  const under = zone ? C.zone : C.bg;
  const r = d.rad;
  const rows: { label: string; unit: string; m: number; x: number; e: number; a: number; n: number }[] = [
    { label: t('index.metric.absorbed'), unit: t('unit.mGyDay'), m: r.model.D, x: r.measured.D, e: d.radSigma.D, a: r.ratioD, n: 3 },
    { label: t('fig.doseEq'), unit: t('unit.mSvDay'), m: r.model.H, x: r.measured.H, e: d.radSigma.H, a: r.ratioH, n: 2 },
    { label: t('fig.meanQ'), unit: '', m: r.model.Q, x: r.measured.Q, e: d.radSigma.Q, a: r.ratioQ, n: 2 },
  ];
  let s = '';
  if (zone) s += `<rect x="${f(X(0.5))}" y="${f(top)}" width="${f(X(2) - X(0.5))}" height="${f(h - top - bot)}" fill="${C.zone}"/>`;
  for (const v of nar ? [0.5, 1, 2] : [0.5, 0.75, 1, 1.5, 2]) {
    s += ln(X(v), top, X(v), h - bot, v === 1 ? C.ink : C.faint, v === 1 ? 1.5 : 1, v === 1 ? '' : '2 3') + tx(X(v), h - 9, `${v}×`, { s: fs, a: 'middle' });
  }
  s += tx(X(1), 17 * (fs / 13), t('fig.ratio.rad'), { c: C.ink, s: fs, a: 'middle', w: 600 });
  rows.forEach((q, i) => {
    const y = top + rh * (i + (nar ? 0.72 : 0.58));
    const vs = tf('fig.ratio.vs', { model: q.m.toFixed(q.n), measured: q.x.toFixed(q.n), unit: q.unit }).trim();
    if (nar) {
      s += tx(X(0.5) + 8, top + rh * i + 20, q.label, { c: C.ink, s: 14, w: 600, halo: under }) + tx(X(0.5) + 8, top + rh * i + 37, vs, { s: 13, halo: under });
    } else {
      s += tx(0, y - 2, q.label, { c: C.ink, s: fs * 1.15, w: 600 }) + tx(0, y + 17 * (fs / 13), vs, { s: fs });
    }
    s += `<rect x="${f(X(1 - q.e / q.x))}" y="${f(y - 9)}" width="${f(X(1 + q.e / q.x) - X(1 - q.e / q.x))}" height="18" fill="${C.other}" opacity=".5"/>`;
    s += ln(X(1), y, X(q.a), y, C.hot, 2.2) + `<circle cx="${f(X(q.a))}" cy="${f(y)}" r="7.5" fill="${C.hot}" stroke="${under}" stroke-width="2.5"/>`;
    s += tx(X(q.a), y - (nar ? 14 : 17), `${q.a.toFixed(2)}×`, { c: C.ink, s: nar ? 18 : 20 * (fs / 13), a: 'middle', w: 600, halo: under });
  });
  put(el, s, rows.map((q) => `${q.label} ${q.a.toFixed(2)}×`).join('; '));
}

/** The ICRP-60 quality factor against LET, from the function the dose engine uses. */
export function icrp(el: HTMLElement): void {
  const w = el.clientWidth;
  const h = el.clientHeight;
  if (w < 60) return;
  const Q = Array.from({ length: 121 }, (_, i) => 10 ** (i / 40)).map((L) => ({ L, q: qualityFactorICRP60(L) }));
  const top = Q.reduce((a, p) => (p.q > a.q ? p : a));
  const X = (L: number): number => w * 0.08 + (Math.log10(L) / 3) * w * 0.86;
  put(
    el,
    ln(w * 0.08, h - 14, w * 0.94, h - 14, C.faint) + path(Q.map((p) => [X(p.L), h - 14 - (p.q / 30) * (h - 40)] as P), C.hot, 2.4) +
      tx(X(top.L), 17, `${Math.round(top.q)}×`, { c: C.ink, a: 'middle', s: 15, w: 600 }) + tx(w * 0.08 + 4, h - 24, `${Math.round(Q[0]!.q)}×`, { c: C.ink, s: 15, w: 600 }),
    t('fig.icrp.aria'),
  );
}

/**
 * Section through the current stack, to scale in centimetres: the drawing that stands in for the
 * 3D view when WebGL is not available. One or two layers, any material, always the live state.
 */
export function section(el: HTMLElement, m: Model): void {
  const w = el.clientWidth;
  const h = el.clientHeight;
  if (w < 120) return;
  const nar = w < 560;
  const cms = m.layers.map((l) => cm(l.material, l.thickness));
  const sum = cms.reduce((a, b) => a + b, 0);
  const x0 = nar ? 46 : 110;
  const xT = w - (nar ? 54 : 120);
  const room = (xT - x0) * 0.86;
  const k = sum > 0 ? Math.min(room / sum, 60) : 0;
  const top = 56;
  const bot = h - 74;
  const mid = (top + bot) / 2;
  let s = '';
  for (let i = -2; i <= 2; i++) {
    const y = mid + (i * (bot - top)) / 5.4;
    s += ln(6, y, x0 - 10, y, C.hot, 1.6) + `<path d="M${f(x0 - 16)} ${f(y - 4)}L${f(x0 - 9)} ${f(y)}L${f(x0 - 16)} ${f(y + 4)}" fill="none" stroke="${C.hot}" stroke-width="1.6"/>`;
  }
  s += tx(6, 18, t('fig.section.gcr'), { s: 13 });
  let x = x0;
  m.layers.forEach((l, i) => {
    const d = cms[i]! * k;
    if (d > 0) {
      const p = hatch(l.material);
      s += `<defs>${p.def}</defs><rect x="${f(x)}" y="${top}" width="${f(Math.max(1.5, d))}" height="${f(bot - top)}" fill="url(#${p.id})" stroke="${C.ink}" stroke-width="1.6"/>`;
      const low = i === 1;
      s += tx(x + d / 2, low ? bot + 22 : top - 26, name(l.material), { c: C.ink, s: 14, w: 600, a: 'middle' });
      s += tx(x + d / 2, low ? bot + 39 : top - 10, `${cms[i]!.toFixed(2)} ${t('ws.unit.cm')}`, { s: 13, a: 'middle' });
    }
    x += d;
  });
  s += ln(x + 8, mid, xT - 14, mid, C.hot, 1.4, '3 4');
  s += `<rect x="${f(xT - 7)}" y="${f(mid - 34)}" width="14" height="68" fill="${C.hot}"/>` + tx(xT, mid + 56, t('fig.section.target'), { c: C.ink, s: 13, a: 'middle', w: 600 });
  const title = m.layers.map((l, i) => tf('fig.cmOf', { cm: cms[i]!.toFixed(2), mat: nameOf(l.material) })).join(', ');
  put(el, s, `${t('shield.fallback')} ${title}`);
}

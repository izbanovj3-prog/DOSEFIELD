/**
 * Stand figures «Рис. 1–10» (ARCHITECTURE.md §8): 45 cm column, PNG at 300 dpi (5315 px wide) and
 * SVG with the text converted to paths (print does not depend on fonts; <title>/<desc> carry the
 * title and caption), plus figures/stand/INDEX.md and figures.json.
 *
 *   npm run figures:stand        (tsx src/report/standFigures.ts)
 *   npm run figures:stand-print  (… --print): the print set at the stand column widths, see renderPrintSet
 *
 * Every number on a figure is read from a committed results file, or recomputed here with the
 * existing engine (no new physics) and then asserted equal to the stored value: a mismatch throws
 * and nothing is written. The Monte-Carlo histograms (Рис. 5) are regenerated with the code and
 * seed of evidence/daryn/03_mc_deficit and must reproduce its stored max / p95 / median exactly.
 *
 * Text is at least 100 px at 300 dpi (24 pt in print); `setFont` refuses anything smaller, except
 * subscripts written as «_{…}» (≥ SUB_MIN_PX). A bare «_» in drawn text is refused.
 * Colours and fonts come from palette.ts only; curves use LINE_COLOR, fills MATERIAL_COLOR.
 * `figureData(n)` is the pure data step (files in, plain object out) for tests.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createCanvas, GlobalFonts, PDFDocument, SvgExportFlag, type SKRSContext2D } from '@napi-rs/canvas';
import { PALETTE, MATERIAL_COLOR, LINE_COLOR, ROLE_COLOR, FONT_STACK, canvasFont, firstAvailable, type MaterialKey, type ManifestEntry } from './palette.js';
import { differentialFluxMatthia, W_CRUISE_2012 } from '../../data/gcr/matthia2013.js';
import { computeFreeSpaceDose, E_LO_MEV, E_HI_MEV } from '../dose/doseModel.js';
import { runMonteCarlo, quantile } from '../validation/monteCarlo.js';
import { buildRadMcConfig } from '../validation/mcDeficit.js';

// ───────────────────────────── paths and files ─────────────────────────────

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT_DIR = path.join(REPO_ROOT, 'figures', 'stand');
const COMMAND = 'npm run figures:stand';

const F_P1 = 'evidence/paper1_results_0130722.json';
const F_UQ = 'evidence/uq_mc/results.json';
const F_SHELL = 'evidence/shell_distribution/results.json';
const F_HYP = 'evidence/daryn/hypotheses.json';
const fR = (id: string): string => `evidence/daryn/${id}/results.json`;

// JSON from committed files: shape checked by the accessors below, so `any` stays local.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;
const jsonCache = new Map<string, Json>();
function readJson(rel: string): Json {
  if (!jsonCache.has(rel)) jsonCache.set(rel, JSON.parse(fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8')));
  return jsonCache.get(rel);
}
function readText(rel: string): string {
  return fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
}

function fail(msg: string): never {
  throw new Error(`standFigures: ${msg}`);
}
function num(x: unknown, label: string): number {
  if (typeof x !== 'number' || !Number.isFinite(x)) fail(`${label}: expected a finite number, got ${JSON.stringify(x)}`);
  return x;
}
function bool(x: unknown, label: string): boolean {
  if (typeof x !== 'boolean') fail(`${label}: expected a boolean, got ${JSON.stringify(x)}`);
  return x;
}
function str(x: unknown, label: string): string {
  if (typeof x !== 'string') fail(`${label}: expected a string, got ${JSON.stringify(x)}`);
  return x;
}
/** A recomputed value must equal the stored one (relative tolerance; 0 = bit-identical). */
function same(label: string, got: number, stored: number, relTol = 1e-12): void {
  const d = Math.abs(got - stored);
  if (!(d <= relTol * Math.abs(stored))) fail(`${label}: recomputed ${got} ≠ stored ${stored}`);
}
/** A threshold printed on a figure must be the one written in the committed prereg. */
function preregSays(file: string, phrase: string): void {
  if (!readText(file).includes(phrase)) fail(`${file} no longer contains «${phrase}»`);
}

const summaryOf = (id: string): Record<string, unknown> => readJson(fR(id)).summary;
const tableOf = (id: string, t: string): Record<string, unknown>[] => {
  const rows = readJson(fR(id)).tables?.[t];
  if (!Array.isArray(rows)) fail(`${fR(id)}: no table «${t}»`);
  return rows;
};
const sNum = (id: string, key: string): number => num(summaryOf(id)[key], `${fR(id)} summary.${key}`);
const sBool = (id: string, key: string): boolean => bool(summaryOf(id)[key], `${fR(id)} summary.${key}`);

// ───────────────────────────── formatting (Russian) ─────────────────────────────

/** Decimal comma and a true minus sign: ru(-0.615, 2) → «−0,62». */
function ru(x: number, digits: number): string {
  const s = Math.abs(x).toFixed(digits);
  const neg = x < 0 && Number(s) !== 0;
  return (neg ? '−' : '') + s.replace('.', ',');
}
const pct = (x: number, d = 1): string => `${ru(x, d)} %`;
const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const pow10Label = (e: number): string => (e === 0 ? '1' : e === 1 ? '10' : `10${String(e).split('').map((c) => SUP[c]).join('')}`);
const short = (sha: string): string => sha.slice(0, 7);

const MAT_ORDER: MaterialKey[] = ['aluminum', 'water', 'polyethylene', 'methane', 'hydrogen'];
const MAT_RU: Record<MaterialKey, string> = { aluminum: 'Al', water: 'вода', polyethylene: 'полиэтилен', methane: 'CH₄', hydrogen: 'H₂' };

// ───────────────────────────── drawing primitives ─────────────────────────────

type Ctx = SKRSContext2D;
interface Box { x: number; y: number; w: number; h: number }

const FIG_WIDTH_PX = 5315; // 45 cm at 300 dpi
const DPI = 300;
const MIN_TEXT_PX = 100; // 24 pt at 300 dpi = 100 px
// W, M and SUB_MIN_PX are reassigned only while the print set is drawn (renderPrintSet): there every
// figure is drawn at its own stand width (rknp/stand_layout_135x125.md) with the same pixel sizes, so
// 100 px text stays 24 pt on paper; everywhere else they keep the 45 cm values below.
let W = FIG_WIDTH_PX;
let M = 200; // outer margin
/** true while the print set (figures/stand_print/) is drawn: narrow columns, no caption under the figure */
let PRINT = false;
const MM5 = (DPI / 25.4) * 5; // 5 mm "millimetre paper" step
const SZ = { title: 165, panel: 120, label: 108, tick: 104, small: 100, caption: 112, source: 100 } as const;
const LW = { curve: 12, thin: 7, grid: 4, faint: 2, axis: 5 } as const;

type FontKind = keyof typeof FONT_STACK;
interface TextOpt {
  size?: number;
  weight?: number | 'normal';
  kind?: FontKind;
  color?: string;
  align?: 'left' | 'right' | 'center';
  baseline?: 'alphabetic' | 'top' | 'middle' | 'bottom';
  maxW?: number; // throw if the text is wider (catches overflow while composing)
  /** draw as is: no subscript markup (file paths and JSON keys in the source line keep their «_») */
  literal?: boolean;
}
/**
 * Subscripts: «S_{T}», «D_{изм}» in a drawn string are set as a real subscript (smaller, lowered),
 * never as a literal underscore. A subscript is SUB_SCALE of its line, but not under SUB_MIN_PX
 * (80 px = 19 pt at 300 dpi); every other glyph keeps the 100 px minimum. Captions stored in
 * figures.json carry no markup (they are worded without subscripts), so `_{` appears only in the
 * drawn body of a figure.
 */
let SUB_MIN_PX = 80; // 100 in the print set: every glyph ≥ 24 pt
const SUB_SCALE = 0.75;
const SUB_DROP = 0.2; // of the line's size, below its alphabetic baseline
const subSize = (size: number): number => Math.max(SUB_MIN_PX, Math.round(size * SUB_SCALE));
interface Seg { s: string; sub: boolean }
function segments(s: string, literal = false): Seg[] {
  if (literal) return [{ s, sub: false }];
  const out: Seg[] = [];
  let last = 0;
  for (const m of s.matchAll(/_\{([^{}]*)\}/g)) {
    if (m.index! > last) out.push({ s: s.slice(last, m.index), sub: false });
    out.push({ s: m[1]!, sub: true });
    last = m.index! + m[0].length;
  }
  if (last < s.length) out.push({ s: s.slice(last), sub: false });
  if (out.some((g) => !g.sub && g.s.includes('_'))) fail(`literal underscore in drawn text «${s}» (use _{…} for a subscript)`);
  return out;
}
/** Drawn text with the markup removed: what a reader sees, e.g. for <desc>. */
export const plainText = (s: string): string => s.replace(/_\{([^{}]*)\}/g, '$1');

function setFont(ctx: Ctx, kind: FontKind, size: number, weight: number | 'normal', minPx = MIN_TEXT_PX): void {
  if (size < minPx) fail(`text size ${size} px < ${minPx} px (${Math.round((minPx * 72) / DPI)} pt at 300 dpi)`);
  ctx.font = canvasFont(kind, size, weight);
}
function segWidths(ctx: Ctx, segs: Seg[], kind: FontKind, size: number, weight: number | 'normal'): number[] {
  return segs.map((g) => {
    setFont(ctx, kind, g.sub ? subSize(size) : size, weight, g.sub ? SUB_MIN_PX : MIN_TEXT_PX);
    return ctx.measureText(g.s).width;
  });
}
function measure(ctx: Ctx, s: string, o: TextOpt = {}): number {
  return segWidths(ctx, segments(s, o.literal), o.kind ?? 'ui', o.size ?? SZ.label, o.weight ?? 'normal').reduce((a, b) => a + b, 0);
}
function text(ctx: Ctx, s: string, x: number, y: number, o: TextOpt = {}): number {
  const kind = o.kind ?? 'ui';
  const size = o.size ?? SZ.label;
  const weight = o.weight ?? 'normal';
  const segs = segments(s, o.literal);
  const ws = segWidths(ctx, segs, kind, size, weight);
  const w = ws.reduce((a, b) => a + b, 0);
  if (o.maxW !== undefined && w > o.maxW + 1) fail(`text «${plainText(s)}» is ${Math.round(w)} px wide, room ${Math.round(o.maxW)} px`);
  ctx.fillStyle = o.color ?? PALETTE.text;
  const baseline = o.baseline ?? 'alphabetic';
  if (segs.length === 1 && !segs[0]!.sub) {
    setFont(ctx, kind, size, weight);
    ctx.textAlign = o.align ?? 'left';
    ctx.textBaseline = baseline;
    ctx.fillText(s, x, y);
    return w;
  }
  // with subscripts: lay the runs out left to right on the line's alphabetic baseline
  setFont(ctx, kind, size, weight);
  const capAt = (b: typeof baseline): number => {
    ctx.textBaseline = b;
    return ctx.measureText('H').actualBoundingBoxAscent;
  };
  const yAlpha = y + capAt('alphabetic') - capAt(baseline);
  let cx = o.align === 'right' ? x - w : o.align === 'center' ? x - w / 2 : x;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  segs.forEach((g, i) => {
    setFont(ctx, kind, g.sub ? subSize(size) : size, weight, g.sub ? SUB_MIN_PX : MIN_TEXT_PX);
    ctx.fillText(g.s, cx, g.sub ? yAlpha + SUB_DROP * size : yAlpha);
    cx += ws[i]!;
  });
  return w;
}
function wrap(ctx: Ctx, s: string, maxW: number, o: TextOpt = {}): string[] {
  const words = s.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const wd of words) {
    const t = cur ? `${cur} ${wd}` : wd;
    if (cur && measure(ctx, t, o) > maxW) {
      lines.push(cur);
      cur = wd;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  for (const l of lines) if (measure(ctx, l, o) > maxW + 1) fail(`word «${l}» does not fit ${Math.round(maxW)} px`);
  return lines;
}
/** Wrapped paragraph; returns the y below the last line. */
function para(ctx: Ctx, s: string, x: number, y: number, maxW: number, lh: number, o: TextOpt = {}): number {
  const lines = wrap(ctx, s, maxW, o);
  lines.forEach((l, i) => text(ctx, l, x, y + i * lh, { ...o, baseline: 'alphabetic' }));
  return y + lines.length * lh;
}
function rgba(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}
function line(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, color: string, width: number, dash: number[] = []): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}
function polyline(ctx: Ctx, pts: [number, number][], color: string, width: number, dash: number[] = []): void {
  if (pts.length < 2) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = dash.length ? 'butt' : 'round';
  ctx.setLineDash(dash);
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();
  ctx.restore();
}
function dot(ctx: Ctx, x: number, y: number, r: number, fill: string, stroke?: string, sw = 5): void {
  ctx.save();
  ctx.beginPath();
  // a 36-gon, not arc(): Skia's SVG export writes an arc as ~150 quadratic segments (6 kB a dot)
  for (let k = 0; k < 36; k++) {
    const a = (k / 36) * 2 * Math.PI;
    if (k === 0) ctx.moveTo(x + r * Math.cos(a), y + r * Math.sin(a));
    else ctx.lineTo(x + r * Math.cos(a), y + r * Math.sin(a));
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = sw;
    ctx.stroke();
  }
  ctx.restore();
}
function diamond(ctx: Ctx, x: number, y: number, r: number, fill: string, stroke: string): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();
}
function rect(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string | null, stroke?: string, sw = 5, dash: number[] = []): void {
  ctx.save();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = sw;
    ctx.setLineDash(dash);
    ctx.strokeRect(x, y, w, h);
  }
  ctx.restore();
}
function arrowHead(ctx: Ctx, x: number, y: number, angle: number, size: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-size, -size * 0.55);
  ctx.lineTo(-size, size * 0.55);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}
function arrow(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, color: string, width: number, head = 60): void {
  const a = Math.atan2(y2 - y1, x2 - x1);
  line(ctx, x1, y1, x2 - Math.cos(a) * head * 0.8, y2 - Math.sin(a) * head * 0.8, color, width);
  arrowHead(ctx, x2, y2, a, head, color);
}
/** Diagonal hatching inside a rectangle. */
function hatch(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, step = 44, width = 5): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  for (let k = -h; k < w; k += step) line(ctx, x + k, y + h, x + k + h, y, color, width);
  ctx.restore();
}
/** Light "millimetre paper": faint lines every 5 mm of print. */
function mmGrid(ctx: Ctx, b: Box): void {
  for (let x = b.x; x <= b.x + b.w + 0.5; x += MM5) line(ctx, x, b.y, x, b.y + b.h, PALETTE.gridFaint, LW.faint);
  for (let y = b.y + b.h; y >= b.y - 0.5; y -= MM5) line(ctx, b.x, y, b.x + b.w, y, PALETTE.gridFaint, LW.faint);
}
/** Push labels apart vertically (sorted by wanted y), keep inside [lo, hi]. */
function spread<T extends { y: number }>(items: T[], gap: number, lo: number, hi: number): T[] {
  const s = [...items].sort((a, b) => a.y - b.y);
  for (let i = 1; i < s.length; i++) if (s[i]!.y < s[i - 1]!.y + gap) s[i]!.y = s[i - 1]!.y + gap;
  if (s.length && s[s.length - 1]!.y > hi) {
    s[s.length - 1]!.y = hi;
    for (let i = s.length - 2; i >= 0; i--) if (s[i]!.y > s[i + 1]!.y - gap) s[i]!.y = s[i + 1]!.y - gap;
  }
  if (s.length && s[0]!.y < lo) fail('labels do not fit');
  return s;
}

interface Axis { min: number; max: number; log?: boolean }
class Plot {
  constructor(readonly b: Box, readonly xa: Axis, readonly ya: Axis) {}
  private f(a: Axis, v: number): number {
    return a.log ? (Math.log10(v) - Math.log10(a.min)) / (Math.log10(a.max) - Math.log10(a.min)) : (v - a.min) / (a.max - a.min);
  }
  X(v: number): number {
    return this.b.x + this.f(this.xa, v) * this.b.w;
  }
  Y(v: number): number {
    return this.b.y + this.b.h - this.f(this.ya, v) * this.b.h;
  }
  clip(ctx: Ctx): void {
    ctx.save();
    ctx.beginPath();
    ctx.rect(this.b.x, this.b.y, this.b.w, this.b.h);
    ctx.clip();
  }
}
/** Linear ticks with a 1–2–2,5–5 step. */
function niceTicks(lo: number, hi: number, target = 6): { min: number; max: number; ticks: number[]; digits: number } {
  const raw = (hi - lo) / target;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw)!;
  const min = Math.floor(lo / step + 1e-9) * step;
  const max = Math.ceil(hi / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let v = min; v <= max + step * 1e-6; v += step) ticks.push(Math.round(v / step) * step);
  let digits = 0;
  while (digits < 6 && Math.abs(Math.round(step * 10 ** digits) - step * 10 ** digits) > 1e-6) digits++;
  return { min, max, ticks, digits };
}
interface AxesOpt {
  xTicks: number[];
  yTicks: number[];
  xFmt: (v: number) => string;
  yFmt: (v: number) => string;
  xLabel?: string;
  yLabel?: string;
  /** x of the y label (left-aligned, above the plot); default: plot left minus the tick column */
  yLabelX?: number;
  xTickLabels?: boolean;
}
function drawAxes(ctx: Ctx, p: Plot, o: AxesOpt): void {
  const b = p.b;
  mmGrid(ctx, b);
  for (const v of o.xTicks) line(ctx, p.X(v), b.y, p.X(v), b.y + b.h, PALETTE.grid, LW.grid);
  for (const v of o.yTicks) line(ctx, b.x, p.Y(v), b.x + b.w, p.Y(v), PALETTE.grid, LW.grid);
  line(ctx, b.x, b.y + b.h, b.x + b.w, b.y + b.h, PALETTE.dim, LW.axis);
  line(ctx, b.x, b.y, b.x, b.y + b.h, PALETTE.dim, LW.axis);
  if (o.xTickLabels !== false)
    for (const v of o.xTicks) text(ctx, o.xFmt(v), p.X(v), b.y + b.h + 40, { size: SZ.tick, color: PALETTE.body, align: 'center', baseline: 'top' });
  let maxYW = 0;
  for (const v of o.yTicks) maxYW = Math.max(maxYW, text(ctx, o.yFmt(v), b.x - 36, p.Y(v), { size: SZ.tick, color: PALETTE.body, align: 'right', baseline: 'middle' }));
  if (o.xLabel) text(ctx, o.xLabel, b.x + b.w / 2, b.y + b.h + 190, { size: SZ.label, color: PALETTE.text, align: 'center', baseline: 'top' });
  if (o.yLabel) text(ctx, o.yLabel, o.yLabelX ?? b.x - 36 - maxYW, b.y - 70, { size: SZ.label, color: PALETTE.text });
}
function logTicks(a: Axis): number[] {
  const t: number[] = [];
  for (let e = Math.round(Math.log10(a.min)); e <= Math.round(Math.log10(a.max)); e++) t.push(10 ** e);
  return t;
}
const logFmt = (v: number): string => pow10Label(Math.round(Math.log10(v)));
function panelTitle(ctx: Ctx, s: string, x: number, y: number, maxW: number, color: string = PALETTE.ink): void {
  text(ctx, s, x, y, { size: SZ.panel, weight: 700, color, maxW });
}
/** Legend sample: a short line (with optional dash) and a label; returns the x after it. */
function legendLine(ctx: Ctx, x: number, y: number, color: string, label: string, dash: number[] = [], width: number = LW.curve): number {
  line(ctx, x, y, x + 170, y, color, width, dash);
  return x + 200 + text(ctx, label, x + 200, y, { size: SZ.small, color: PALETTE.body, baseline: 'middle' }) + 110;
}
function legendSwatch(ctx: Ctx, x: number, y: number, fill: string, label: string, stroke?: string): number {
  rect(ctx, x, y - 45, 90, 90, fill, stroke, 5);
  return x + 120 + text(ctx, label, x + 120, y, { size: SZ.small, color: PALETTE.body, baseline: 'middle' }) + 110;
}
/** A legend entry for `legendFlow`. */
type LegendItem =
  | { kind: 'line'; color: string; label: string; dash?: number[]; width?: number }
  | { kind: 'swatch'; color: string; label: string; stroke?: string }
  | { kind: 'dot'; color: string; label: string }
  | { kind: 'diamond'; color: string; label: string };
/**
 * Legend entries left to right from x0, starting a new row (rowH below) when the next entry would
 * pass W − M; an entry wider than a whole row is refused. Returns the y of the last row.
 */
function legendFlow(ctx: Ctx, items: LegendItem[], x0: number, y0: number, rowH = 150): number {
  let x = x0;
  let y = y0;
  for (const it of items) {
    const w = (it.kind === 'line' ? 200 : 120) + measure(ctx, it.label, { size: SZ.small });
    if (x0 + w > W - M) fail(`legend entry «${plainText(it.label)}» is wider than the figure`);
    if (x > x0 && x + w > W - M) {
      x = x0;
      y += rowH;
    }
    if (it.kind === 'line') x = legendLine(ctx, x, y, it.color, it.label, it.dash ?? [], it.width ?? LW.curve);
    else if (it.kind === 'swatch') x = legendSwatch(ctx, x, y, it.color, it.label, it.stroke);
    else {
      if (it.kind === 'dot') dot(ctx, x + 45, y, 38, it.color);
      else diamond(ctx, x + 45, y, 46, PALETTE.panel, it.color);
      x += 120 + text(ctx, it.label, x + 120, y, { size: SZ.small, color: PALETTE.body, baseline: 'middle' }) + 110;
    }
  }
  return y;
}
/** A wrapped bold title (panel size by default); returns the baseline of its last line. */
function titleLines(ctx: Ctx, s: string, x: number, y: number, maxW: number, size: number = SZ.panel, lh = Math.round(size * 1.2)): number {
  const ls = wrap(ctx, s, maxW, { size, weight: 700 });
  ls.forEach((l, i) => text(ctx, l, x, y + i * lh, { size, weight: 700, color: PALETTE.ink }));
  return y + (ls.length - 1) * lh;
}

// ───────────────────────────── figure specification ─────────────────────────────

interface Source { file: string; keys: string }
interface FigureSpec<D> {
  n: number;
  name: string; // file stem after figNN_
  title: string;
  /** one sentence under the figure */
  caption: (d: D) => string;
  /** the site figure showing the same quantity, if any */
  site?: string;
  /** numbers printed on the figure that no committed JSON stores (computed while rendering), and how */
  unstored?: (d: D) => string;
  sources: Source[];
  data: () => D;
  /** draws the body into the box (height free); returns the y below the last mark */
  draw: (ctx: Ctx, d: D, top: number) => number;
}

// ═════════════════════════════ Рис. 1 — model scheme ═════════════════════════════

function fig01Data() {
  return {
    eLoMeV: E_LO_MEV,
    eHiMeV: E_HI_MEV,
    steps: [
      { t: '1. Галактические космические лучи (ГКЛ)', d: 'Модель Matthiä et al. (2013): 28 ядер от H до Ni; солнечная модуляция задаётся параметром W.' },
      { t: '2. Спектр по группам заряда Z', d: `Группы H · He · Li–B · C–O · Z 9–28; энергия от ${E_LO_MEV}\u00a0МэВ/нуклон до ${E_HI_MEV / 1000}\u00a0ГэВ/нуклон.` },
      { t: '3. Защита: перенос «прямо вперёд» (1-D)', d: 'Слой t г/см² (Al, полиэтилен, вода, H₂, CH₄); ядро непрерывно теряет энергию (CSDA) и не отклоняется.' },
      { t: '4. Тонкая водная мишень', d: 'Доза — через тормозную способность воды S(E); ЛПЭ даёт коэффициент качества Q(L) по ICRP-60.' },
      { t: '5. Результат', d: 'D — поглощённая доза, мГр/сут; ⟨Q⟩ — средний коэффициент качества; H = ⟨Q⟩ · D, мЗв/сут.' },
    ],
    notModelled: [
      'Вторичные частицы из защиты и мишени: нейтроны, ядра отдачи, продукты расщепления протонов.',
      'Рассеяние и отклонение частиц: путь только прямой.',
      'Реальная трёхмерная геометрия корабля: одна равномерная толщина.',
    ],
    optional:
      'Режим «с фрагментацией» (по выбору): ядро-снаряд с вероятностью 1 − exp(−t/λ) распадается на более лёгкие ядра с той же энергией на нуклон.',
  };
}
type Fig01 = ReturnType<typeof fig01Data>;
function drawFig01(ctx: Ctx, d: Fig01, top: number): number {
  // print set: the chain takes the full width and the two side boxes go under it
  const colW = PRINT ? W - 2 * M : 3050;
  const x0 = M;
  const pad = 70;
  let y = top;
  const arrowGap = 150;
  d.steps.forEach((s, i) => {
    const lines = wrap(ctx, s.d, colW - 2 * pad, { size: SZ.label });
    const h = pad + 120 + 40 + lines.length * 145 + pad - 20;
    rect(ctx, x0, y, colW, h, rgba(PALETTE.accent, 0.05), ROLE_COLOR.model, 7);
    text(ctx, s.t, x0 + pad, y + pad + 100, { size: SZ.panel, weight: 700, color: PALETTE.ink, maxW: colW - 2 * pad });
    lines.forEach((l, k) => text(ctx, l, x0 + pad, y + pad + 120 + 40 + 100 + k * 145, { size: SZ.label, color: PALETTE.body }));
    y += h;
    if (i < d.steps.length - 1) {
      arrow(ctx, x0 + colW / 2, y + 10, x0 + colW / 2, y + arrowGap - 10, ROLE_COLOR.model, 12, 70);
      y += arrowGap;
    }
  });
  const bottom = y;
  // right column: what is not modelled, and the optional mode
  const rx = PRINT ? M : x0 + colW + 220;
  const rw = W - M - rx;
  let ry = PRINT ? bottom + 150 : top;
  const notLines = d.notModelled.map((s) => wrap(ctx, `— ${s}`, rw - 2 * pad, { size: SZ.label }));
  const nh = pad + 180 + notLines.reduce((a, l) => a + l.length * 140 + 40, 0) + pad - 40;
  rect(ctx, rx, ry, rw, nh, PALETTE.panel, PALETTE.ink, 7, [40, 26]);
  text(ctx, 'Не моделируется', rx + pad, ry + pad + 100, { size: SZ.panel, weight: 700, color: PALETTE.ink, maxW: rw - 2 * pad });
  let yy = ry + pad + 180 + 100;
  for (const ls of notLines) {
    ls.forEach((l, k) => text(ctx, l, rx + pad, yy + k * 140, { size: SZ.label, color: PALETTE.body }));
    yy += ls.length * 140 + 40;
  }
  ry += nh + 120;
  const optLines = wrap(ctx, d.optional, rw - 2 * pad, { size: SZ.label });
  const oh = pad + optLines.length * 140 + pad - 20;
  rect(ctx, rx, ry, rw, oh, rgba(PALETTE.accent, 0.05), ROLE_COLOR.model, 5, [18, 14]);
  optLines.forEach((l, k) => text(ctx, l, rx + pad, ry + pad + 100 + k * 140, { size: SZ.label, color: PALETTE.body }));
  return Math.max(bottom, ry + oh);
}

// ═════════════════════════════ Рис. 2 — GCR spectrum and Z-group shares ═════════════════════════════

const SPEC_IONS = [
  { sym: 'H', Z: 1, mat: 'hydrogen' as MaterialKey },
  { sym: 'He', Z: 2, mat: 'methane' as MaterialKey },
  { sym: 'C', Z: 6, mat: 'polyethylene' as MaterialKey },
  { sym: 'O', Z: 8, mat: 'water' as MaterialKey },
  { sym: 'Fe', Z: 26, mat: 'aluminum' as MaterialKey },
]; // same ion → colour mapping as the site's spectrum (src/ui/main.ts SPEC_VAR)
const Z_GROUPS = [
  { key: 'H', label: 'H', lo: 1, hi: 1 },
  { key: 'He', label: 'He', lo: 2, hi: 2 },
  { key: 'LiB', label: 'Li–B', lo: 3, hi: 5 },
  { key: 'CO', label: 'C–O', lo: 6, hi: 8 },
  { key: 'Z9_28', label: 'Z 9–28', lo: 9, hi: 28 },
] as const;

function fig02Data() {
  const p1 = readJson(F_P1);
  const Wmsl = num(p1.W.headline, `${F_P1} W.headline`);
  same('W of the MSL cruise (W_CRUISE_2012 vs W.headline)', W_CRUISE_2012, Wmsl, 0);
  // free space at W = 0: recompute and check against the frozen results
  const fs0 = computeFreeSpaceDose(0);
  const stored0: Json[] = p1.freeSpace.W0.perSpecies;
  if (stored0.length !== fs0.perSpecies.length) fail('free-space species count changed');
  fs0.perSpecies.forEach((s, i) => same(`free space W=0, ${s.symbol} H`, s.doseEq_mSv_day, num(stored0[i].doseEq_mSv_day, 'doseEq')));
  same('free space W=0 H', fs0.doseEquivalent_mSv_day, num(p1.freeSpace.W0.H, 'freeSpace.W0.H'));
  const shareOf = (per: { Z: number; doseEqFraction: number }[], lo: number, hi: number): number =>
    100 * per.filter((s) => s.Z >= lo && s.Z <= hi).reduce((t, s) => t + s.doseEqFraction, 0);
  const shares0 = Z_GROUPS.map((g) => {
    const stored = num(p1.speciesShares_W0_pct[g.key], `speciesShares_W0_pct.${g.key}`);
    same(`share of H, group ${g.label}, W=0`, shareOf(fs0.perSpecies, g.lo, g.hi), stored);
    return stored;
  });
  const fsM = computeFreeSpaceDose(Wmsl); // not stored in the frozen file: shown as computed here
  const sharesM = Z_GROUPS.map((g) => shareOf(fsM.perSpecies, g.lo, g.hi));
  const nE = 121;
  const E = Array.from({ length: nE }, (_, i) => E_LO_MEV * (E_HI_MEV / E_LO_MEV) ** (i / (nE - 1)));
  const spectra = SPEC_IONS.map((io) => ({
    ...io,
    J0: E.map((e) => differentialFluxMatthia(io.Z, e, 0)),
    JM: E.map((e) => differentialFluxMatthia(io.Z, e, Wmsl)),
  }));
  return { Wmsl, E, spectra, groups: Z_GROUPS.map((g) => g.label), shares0, sharesM, H0: fs0.doseEquivalent_mSv_day, HM: fsM.doseEquivalent_mSv_day };
}
type Fig02 = ReturnType<typeof fig02Data>;
function drawFig02(ctx: Ctx, d: Fig02, top: number): number {
  // (a) spectra
  // print set: panel (б) goes under (а), the legend wraps
  const pa: Box = PRINT ? { x: M + 330, y: top + 690, w: W - 2 * M - 330 - 200, h: 1800 } : { x: M + 330, y: top + 540, w: 2500, h: 2100 };
  const all = d.spectra.flatMap((s) => [...s.J0, ...s.JM]).filter((v) => v > 0);
  const ya: Axis = { min: 10 ** Math.floor(Math.log10(Math.min(...all))), max: 10 ** Math.ceil(Math.log10(Math.max(...all))), log: true };
  const p = new Plot(pa, { min: E_LO_MEV, max: E_HI_MEV, log: true }, ya);
  panelTitle(ctx, 'а) Спектр ГКЛ', M, top + 110, PRINT ? W - 2 * M : 2800);
  if (PRINT)
    legendFlow(
      ctx,
      [
        { kind: 'line', color: PALETTE.body, label: 'W = 0 (солнечный минимум)' },
        { kind: 'line', color: PALETTE.body, label: `W = ${ru(d.Wmsl, 2)} (перелёт MSL)`, dash: [36, 24] },
      ],
      M,
      top + 230,
    );
  else {
    let lx = M;
    lx = legendLine(ctx, lx, top + 230, PALETTE.body, 'W = 0 (солнечный минимум)');
    legendLine(ctx, lx, top + 230, PALETTE.body, `W = ${ru(d.Wmsl, 2)} (перелёт MSL)`, [36, 24]);
  }
  const yt = logTicks(ya).filter((_, i, a) => a.length < 9 || i % 2 === 0);
  drawAxes(ctx, p, {
    xTicks: logTicks(p.xa),
    yTicks: yt,
    xFmt: logFmt,
    yFmt: logFmt,
    xLabel: 'Энергия, МэВ/нуклон',
    yLabel: 'Поток J, 1/(см²·с·ср·МэВ/нуклон)',
  });
  p.clip(ctx);
  for (const s of d.spectra) {
    polyline(ctx, d.E.map((e, i) => [p.X(e), p.Y(s.J0[i]!)] as [number, number]), LINE_COLOR[s.mat], LW.curve);
    polyline(ctx, d.E.map((e, i) => [p.X(e), p.Y(s.JM[i]!)] as [number, number]), LINE_COLOR[s.mat], LW.curve, [36, 24]);
  }
  ctx.restore();
  const labels = spread(
    d.spectra.map((s) => ({ y: p.Y(s.J0[s.J0.length - 1]!), s })),
    115,
    pa.y,
    pa.y + pa.h,
  );
  for (const l of labels) text(ctx, l.s.sym, pa.x + pa.w + 40, l.y, { size: SZ.label, weight: 700, color: LINE_COLOR[l.s.mat], baseline: 'middle' });

  // (b) shares of H by Z group
  const bx = PRINT ? M : M + 3250;
  const bw = W - M - bx;
  const btop = PRINT ? pa.y + pa.h + 420 : top;
  panelTitle(ctx, 'б) Доля групп Z в H, %', bx, btop + 110, bw);
  text(ctx, 'свободное пространство', bx, btop + 230, { size: SZ.small, color: PALETTE.body, baseline: 'middle', maxW: bw });
  let sx = bx;
  sx = legendSwatch(ctx, sx, btop + 360, PALETTE.body, 'W = 0');
  legendSwatch(ctx, sx, btop + 360, PALETTE.accent, `W = ${ru(d.Wmsl, 2)}`);
  const pb: Box = PRINT ? { x: bx + 400, y: btop + 540, w: bw - 400 - 330, h: 1500 } : { x: bx + 400, y: pa.y, w: bw - 400 - 330, h: pa.h };
  const xb = niceTicks(0, Math.max(...d.shares0, ...d.sharesM), 4);
  const q = new Plot(pb, { min: 0, max: xb.max }, { min: 0, max: 1 });
  drawAxes(ctx, q, { xTicks: xb.ticks, yTicks: [], xFmt: (v) => ru(v, 0), yFmt: () => '', xLabel: '% от H' });
  const rowH = pb.h / d.groups.length;
  d.groups.forEach((g, i) => {
    const yc = pb.y + rowH * (i + 0.5);
    text(ctx, g, pb.x - 40, yc, { size: SZ.label, weight: 700, color: PALETTE.ink, align: 'right', baseline: 'middle' });
    const bh = 120;
    for (const [k, v, c] of [
      [0, d.shares0[i]!, PALETTE.body],
      [1, d.sharesM[i]!, PALETTE.accent],
    ] as const) {
      const y0 = yc - bh - 12 + k * (bh + 24);
      rect(ctx, q.X(0), y0, q.X(v) - q.X(0), bh, c);
      text(ctx, ru(v, 1), q.X(v) + 24, y0 + bh / 2, { size: SZ.small, color: PALETTE.ink, baseline: 'middle' });
    }
  });
  return Math.max(pa.y + pa.h, pb.y + pb.h) + 330;
}

// ═════════════════════════════ Рис. 3 — PSTAR residuals ═════════════════════════════

function fig03Data() {
  const id = '01_pstar_stats';
  const pts = tableOf(id, 'points');
  const p1 = readJson(F_P1);
  const frozen: Json[] = p1.pstar;
  // the 01 table must be the frozen PSTAR comparison, point by point
  for (const r of pts) {
    const f = frozen.find((x) => x.material === r.material && x.T_MeV === r.E_MeV);
    if (!f) fail(`01 point ${r.material} ${r.E_MeV} MeV not in ${F_P1}`);
    same(`δ ${r.material} ${r.E_MeV} MeV (01 vs frozen)`, num(r.dev_pct, 'dev_pct'), num(f.dev_pct, 'frozen dev_pct'));
  }
  const maxGe10 = sNum(id, 'maxAbsPct_ge10');
  const maxAll = sNum(id, 'maxAbsPct_all');
  same('max |δ| ≥ 10 MeV (01 vs frozen nistSummary)', maxGe10, num(p1.nistSummary.maxSolidPct, 'maxSolidPct'));
  same('max |δ| all (01 vs frozen nistSummary)', maxAll, num(p1.nistSummary.maxAllPct, 'maxAllPct'));
  const mats = MAT_ORDER.map((m) => ({
    m,
    slope: sNum(id, `${m}_slope`),
    slopeHi: sNum(id, `${m}_slopeHi`),
    intercept: sNum(id, `${m}_intercept`),
    points: pts.filter((r) => r.material === m).map((r) => ({ E: num(r.E_MeV, 'E'), dev: num(r.dev_pct, 'dev') })),
  })).map((x) => ({ ...x, eMin: Math.min(...x.points.map((q) => q.E)), eMax: Math.max(...x.points.map((q) => q.E)) }));
  preregSays('prereg/01_pstar_stats.md', 'по всем 10 точкам — регрессия δ = a + b·ln(E / 1 МэВ)');
  return {
    mats,
    maxGe10,
    maxAll,
    maxGe10E: sNum(id, 'maxEnergyMeV_ge10'),
    maxAllE: sNum(id, 'maxEnergyMeV_all'),
    maxGe10Mat: str(summaryOf(id).maxMaterial_ge10, 'maxMaterial_ge10') as MaterialKey,
    maxAllMat: str(summaryOf(id).maxMaterial_all, 'maxMaterial_all') as MaterialKey,
    slopeNegativeAll: sBool(id, 'slopeNegativeAll'),
    allCiBelowZero: mats.every((x) => x.slopeHi < 0),
  };
}
type Fig03 = ReturnType<typeof fig03Data>;
function drawFig03(ctx: Ctx, d: Fig03, top: number): number {
  // print set: short direct labels («ПЭ −0,62», the slope b named above them); the two maxima are
  // marked «1» and «2» on the plot and explained under it
  const b: Box = PRINT ? { x: M + 300, y: top + 200, w: W - 2 * M - 300 - 640, h: 1900 } : { x: M + 300, y: top + 200, w: 3300, h: 2200 };
  const devs = d.mats.flatMap((m) => m.points.map((p) => p.dev));
  const yt = niceTicks(Math.min(0, ...devs) - 0.2, Math.max(...devs) + 0.3, 6);
  const p = new Plot(b, { min: 0.8, max: 1250, log: true }, { min: yt.min, max: yt.max });
  // the model's working range E ≥ 10 MeV
  rect(ctx, p.X(10), b.y, p.X(1250) - p.X(10), b.h, rgba(PALETTE.accent, 0.07));
  drawAxes(ctx, p, {
    xTicks: [1, 10, 100, 1000],
    yTicks: yt.ticks,
    xFmt: (v) => ru(v, 0),
    yFmt: (v) => ru(v, yt.digits),
    xLabel: 'Энергия протона E, МэВ (логарифмическая шкала)',
    yLabel: 'δ = (S_{модель} − S_{PSTAR}) / S_{PSTAR}, %',
  });
  line(ctx, b.x, p.Y(0), b.x + b.w, p.Y(0), PALETTE.dim, LW.axis);
  text(ctx, 'E ≥ 10 МэВ', b.x + b.w - 40, b.y + 130, { size: SZ.label, color: ROLE_COLOR.model, weight: 700, align: 'right' });
  p.clip(ctx);
  // the pre-registered fit δ = a + b·ln E, drawn only over the energies of its own points (thin,
  // dashed: it is there for the sign of the slope, the points do not lie on a straight line)
  for (const m of d.mats) {
    const xs = [m.eMin, m.eMax];
    polyline(ctx, xs.map((e) => [p.X(e), p.Y(m.intercept + m.slope * Math.log(e))] as [number, number]), LINE_COLOR[m.m], LW.grid + 1, [26, 18]);
  }
  for (const m of d.mats) for (const q of m.points) dot(ctx, p.X(q.E), p.Y(q.dev), 26, MATERIAL_COLOR[m.m], LINE_COLOR[m.m], 6);
  ctx.restore();
  // annotations of the two maxima
  const maxAllText = `${pct(d.maxAll, 3)} — макс. |δ| при 1–1000 МэВ (${MAT_RU[d.maxAllMat]}, ${ru(d.maxAllE, 0)} МэВ)`;
  const maxGe10Text = `${pct(d.maxGe10, 3)} — макс. |δ| при 10–1000 МэВ (${MAT_RU[d.maxGe10Mat]}, ${ru(d.maxGe10E, 0)} МэВ)`;
  if (PRINT) {
    (
      [
        [d.maxAllE, d.maxAll, '1'],
        [d.maxGe10E, d.maxGe10, '2'],
      ] as const
    ).forEach(([e, v, k]) => {
      dot(ctx, p.X(e), p.Y(v), 44, 'rgba(0,0,0,0)', PALETTE.ink, 7);
      text(ctx, k, p.X(e) + 60, p.Y(v) - 60, { size: SZ.label, weight: 700, color: PALETTE.ink });
    });
  } else {
    const aAll = { x: p.X(d.maxAllE), y: p.Y(d.maxAll) };
    dot(ctx, aAll.x, aAll.y, 44, 'rgba(0,0,0,0)', PALETTE.ink, 7);
    const tyAll = p.Y(d.maxAll + (yt.max - d.maxAll) * 0.55);
    line(ctx, aAll.x + 30, aAll.y - 35, aAll.x + 150, tyAll + 30, PALETTE.ink, 5);
    text(ctx, maxAllText, aAll.x + 170, tyAll, {
      size: SZ.label,
      color: PALETTE.ink,
      baseline: 'middle',
    });
    const a10 = { x: p.X(d.maxGe10E), y: p.Y(d.maxGe10) };
    dot(ctx, a10.x, a10.y, 44, 'rgba(0,0,0,0)', PALETTE.ink, 7);
    const ty = p.Y(d.maxGe10 + (yt.max - d.maxGe10) * 0.45);
    line(ctx, a10.x + 30, a10.y - 35, a10.x + 260, ty + 30, PALETTE.ink, 5);
    text(ctx, maxGe10Text, a10.x + 280, ty, {
      size: SZ.label,
      color: PALETTE.ink,
      baseline: 'middle',
    });
  }
  // direct labels: material and slope b of δ = a + b·ln E
  const labels = spread(
    d.mats.map((m) => ({ y: p.Y(m.intercept + m.slope * Math.log(m.eMax)), m })),
    125,
    b.y + 60,
    b.y + b.h,
  );
  if (PRINT) text(ctx, 'наклон b', b.x + b.w + 50, b.y - 70, { size: SZ.label, color: PALETTE.text });
  const slopeLabel = (m: MaterialKey, b: number): string => {
    const v = ru(b, m === 'hydrogen' ? 3 : 2);
    return PRINT ? `${m === 'polyethylene' ? 'ПЭ' : MAT_RU[m]} ${v}` : `${MAT_RU[m]}: b = ${v}`;
  };
  for (const l of labels)
    text(ctx, slopeLabel(l.m.m, l.m.slope), b.x + b.w + 50, l.y, {
      size: SZ.label,
      weight: 700,
      color: LINE_COLOR[l.m.m],
      baseline: 'middle',
      maxW: W - M - (b.x + b.w + 50),
    });
  const eLo = Math.min(...d.mats.map((m) => m.eMin));
  const eHi = Math.max(...d.mats.map((m) => m.eMax));
  const note = `Затенено — рабочая область модели (E ≥ 10 МэВ). Штриховые линии — заранее заявленная (пререг 01) регрессия δ = a + b · ln E по ${d.mats[0]!.points.length} точкам ${ru(eLo, 0)}–${ru(eHi, 0)} МэВ; показана только ради знака наклона. Наклон b\u00a0<\u00a00 и верхняя граница 95\u00a0% ДИ\u00a0<\u00a00 у всех пяти материалов: ${d.slopeNegativeAll && d.allCiBelowZero ? 'да' : 'нет'}.`;
  if (PRINT) {
    let y = b.y + b.h + 470;
    y = para(ctx, `1 — ${maxAllText}.`, M, y, W - 2 * M, 140, { size: SZ.label, color: PALETTE.ink, weight: 700 });
    y = para(ctx, `2 — ${maxGe10Text}.`, M, y, W - 2 * M, 140, { size: SZ.label, color: PALETTE.ink, weight: 700 });
    return para(ctx, note, M, y + 40, W - 2 * M, 140, { size: SZ.label, color: PALETTE.body }) - 60;
  }
  return para(ctx, note, b.x, b.y + b.h + 470, W - M - b.x, 140, { size: SZ.label, color: PALETTE.body }) - 60;
}

// ═════════════════════════════ Рис. 4 — RAD comparison ═════════════════════════════

function fig04Data() {
  const p1 = readJson(F_P1);
  const uq = readJson(F_UQ);
  const hyp = readJson(F_HYP);
  const h0 = (hyp as Json[]).find((h) => h.id === 'H0');
  if (!h0) fail('H0 missing in hypotheses.json');
  const qs = [
    { key: 'D', ratioKey: 'ratioD', sigma: 'doseRate_sigma', title: 'D — поглощённая доза', unit: 'мГр/сут', digits: 3 },
    { key: 'H', ratioKey: 'ratioH', sigma: 'doseEquivalent_sigma', title: 'H — эквивалентная доза', unit: 'мЗв/сут', digits: 2 },
    { key: 'Q', ratioKey: 'ratioQ', sigma: 'meanQ_sigma', title: '⟨Q⟩ — коэфф. качества', unit: 'безразмерный', digits: 2 },
  ] as const;
  const out = qs.map((q) => {
    const model = num(p1.rad.model[q.key], `rad.model.${q.key}`);
    const measured = num(p1.rad.measured[q.key], `rad.measured.${q.key}`);
    const ratio = num(p1.rad[q.ratioKey], `rad.${q.ratioKey}`);
    same(`ratio ${q.key} (rad vs hypotheses H0)`, ratio, num(h0.details[q.ratioKey], `H0.details.${q.ratioKey}`));
    same(`ratio ${q.key} = model / measured`, model / measured, ratio);
    same(`model ${q.key} (rad vs uq_mc headline)`, num(uq.headline[q.key], `uq headline ${q.key}`), model);
    const mc = (['correlated', 'independent'] as const).map((s) => {
      const x = uq.scenarios[s][q.key];
      return { scen: s, p2_5: num(x.p2_5, 'p2_5'), p16: num(x.p16, 'p16'), median: num(x.median, 'median'), p84: num(x.p84, 'p84'), p97_5: num(x.p97_5, 'p97_5') };
    });
    return { ...q, model, measured, sigma: num(p1.radMeasured[q.sigma], `radMeasured.${q.sigma}`), ratio, mc };
  });
  return { q: out, W: num(p1.rad.model.W, 'rad.model.W'), t: num(p1.rad.model.shielding, 'rad.model.shielding'), n: num(uq.config.n, 'uq n'), seed: num(uq.config.seed, 'uq seed') };
}
type Fig04 = ReturnType<typeof fig04Data>;
function drawFig04(ctx: Ctx, d: Fig04, top: number): number {
  // print set: three narrow panels titled by the quantity, the ratio as «отношение …» (explained in
  // the legend), narrower model bands, one legend entry per row
  const gap = PRINT ? 120 : 200;
  const pw = (W - 2 * M - 2 * gap) / 3;
  const plotH = PRINT ? 1400 : 1700;
  const PRINT_TITLE: Record<string, string> = { D: 'Доза D', H: 'Доза H', Q: '⟨Q⟩' };
  d.q.forEach((q, i) => {
    const px = M + i * (pw + gap);
    panelTitle(ctx, PRINT ? PRINT_TITLE[q.key]! : q.title, px, top + 110, pw);
    const ratio = PRINT ? `отношение ${ru(q.ratio, 2)}` : `модель / измерено = ${ru(q.ratio, 2)}`;
    text(ctx, ratio, px, top + 250, { size: SZ.label, color: PALETTE.ink, weight: 700, maxW: pw });
    const b: Box = PRINT ? { x: px + 250, y: top + 520, w: pw - 260, h: plotH } : { x: px + 280, y: top + 520, w: pw - 300, h: plotH };
    const lo = Math.min(q.measured - q.sigma, ...q.mc.map((m) => m.p2_5), q.model);
    const hi = Math.max(q.measured + q.sigma, ...q.mc.map((m) => m.p97_5), q.model);
    const yt = niceTicks(lo - (hi - lo) * 0.08, hi + (hi - lo) * 0.08, 5);
    const p = new Plot(b, { min: 0, max: 1 }, { min: yt.min, max: yt.max });
    drawAxes(ctx, p, { xTicks: [], yTicks: yt.ticks, xFmt: () => '', yFmt: (v) => ru(v, yt.digits), yLabel: q.unit, yLabelX: px });
    // measured
    line(ctx, b.x, p.Y(q.measured), b.x + b.w, p.Y(q.measured), ROLE_COLOR.measurement, 4, [24, 18]);
    const xm = p.X(0.22);
    line(ctx, xm, p.Y(q.measured - q.sigma), xm, p.Y(q.measured + q.sigma), ROLE_COLOR.measurement, 9);
    for (const v of [q.measured - q.sigma, q.measured + q.sigma]) line(ctx, xm - 50, p.Y(v), xm + 50, p.Y(v), ROLE_COLOR.measurement, 9);
    dot(ctx, xm, p.Y(q.measured), 38, ROLE_COLOR.measurement);
    // model: MC bands, then the central value
    const half = PRINT ? 50 : 70;
    q.mc.forEach((m, k) => {
      const xc = p.X(PRINT ? 0.55 + k * 0.3 : 0.58 + k * 0.24);
      rect(ctx, xc - 30, p.Y(m.p97_5), 60, p.Y(m.p2_5) - p.Y(m.p97_5), rgba(ROLE_COLOR.model, 0.25));
      rect(ctx, xc - half, p.Y(m.p84), 2 * half, p.Y(m.p16) - p.Y(m.p84), rgba(ROLE_COLOR.model, 0.6));
      line(ctx, xc - half, p.Y(m.median), xc + half, p.Y(m.median), ROLE_COLOR.model, 6);
      text(ctx, k === 0 ? 'К' : 'Н', xc, b.y + b.h + 40, { size: SZ.tick, color: PALETTE.body, align: 'center', baseline: 'top' });
    });
    diamond(ctx, p.X(0.7), p.Y(q.model), PRINT ? 40 : 46, PALETTE.panel, ROLE_COLOR.model);
    text(ctx, 'изм.', xm, b.y + b.h + 40, { size: SZ.tick, color: PALETTE.body, align: 'center', baseline: 'top' });
    text(ctx, 'модель', p.X(0.7), b.y + b.h + 170, { size: SZ.tick, color: PALETTE.body, align: 'center', baseline: 'top' });
  });
  // legend
  if (PRINT) {
    let y = top + 520 + plotH + 420;
    legendFlow(ctx, [{ kind: 'dot', color: ROLE_COLOR.measurement, label: 'измерено MSL/RAD ± 1σ' }], M, y);
    y += 150;
    legendFlow(ctx, [{ kind: 'diamond', color: ROLE_COLOR.model, label: `модель: W = ${ru(d.W, 2)}, Al ${ru(d.t, 0)} г/см²` }], M, y);
    y += 150;
    const sw: LegendItem[] = [
      { kind: 'swatch', color: rgba(ROLE_COLOR.model, 0.6), label: '68 % выборок МК' },
      { kind: 'swatch', color: rgba(ROLE_COLOR.model, 0.25), label: '95 %' },
    ];
    y = legendFlow(ctx, sw, M, y) + 130;
    for (const s of [
      'D — поглощённая доза, H — эквивалентная, ⟨Q⟩ — средний коэффициент качества.',
      `Отношение = модель / измерено; модель — первичные ядра; ${ru(d.n, 0)} выборок входов Монте-Карло, seed ${d.seed}.`,
      'К — поток ГКЛ коррелирован по группам Z, Н — независим по группам.',
    ])
      y = para(ctx, s, M, y + 40, W - 2 * M, 135, { size: SZ.small, color: PALETTE.body });
    return y - 60;
  }
  let y = top + 520 + plotH + 420;
  let x = M;
  dot(ctx, x + 45, y, 38, ROLE_COLOR.measurement);
  x += 120 + text(ctx, 'измерено MSL/RAD ± 1σ', x + 120, y, { size: SZ.small, color: PALETTE.body, baseline: 'middle' }) + 110;
  diamond(ctx, x + 45, y, 46, PALETTE.panel, ROLE_COLOR.model);
  x += 120 + text(ctx, `модель: W = ${ru(d.W, 2)}, Al ${ru(d.t, 0)} г/см², первичные ядра`, x + 120, y, { size: SZ.small, color: PALETTE.body, baseline: 'middle' }) + 110;
  y += 170;
  x = M;
  x = legendSwatch(ctx, x, y, rgba(ROLE_COLOR.model, 0.6), '68 % выборок МК');
  x = legendSwatch(ctx, x, y, rgba(ROLE_COLOR.model, 0.25), '95 %');
  text(ctx, `(${ru(d.n, 0)} выборок входов Монте-Карло, seed ${d.seed})`, x, y, { size: SZ.small, color: PALETTE.body, baseline: 'middle', maxW: W - M - x });
  y += 170;
  text(ctx, 'К — поток ГКЛ коррелирован по группам Z, Н — независим по группам', M, y, { size: SZ.small, color: PALETTE.body, baseline: 'middle', maxW: W - 2 * M });
  return y + 80;
}

// ═════════════════════════════ Рис. 5 — MC histograms (03, both flux scenarios) ═════════════════════════════

function fig05Data() {
  const id = '03_mc_deficit';
  const seed = sNum(id, 'seed');
  const n = sNum(id, 'n');
  const mc = runMonteCarlo(buildRadMcConfig(seed, n));
  const measuredD = sNum(id, 'measuredD');
  const p1 = readJson(F_P1);
  const measuredH = num(p1.rad.measured.H, 'rad.measured.H');
  const sigmaH = num(p1.radMeasured.doseEquivalent_sigma, 'doseEquivalent_sigma');
  const scen = (['correlated', 'independent'] as const).map((s) => {
    const D = [...mc[s].D].sort((a, b) => a - b);
    const H = [...mc[s].H].sort((a, b) => a - b);
    // the regenerated samples must be the stored run, exactly
    same(`03 maxD ${s}`, D[D.length - 1]!, sNum(id, `maxD_mc_${s}`), 0);
    same(`03 p95D ${s}`, quantile(D, 0.95), sNum(id, `p95D_mc_${s}`), 0);
    same(`03 medianD ${s}`, quantile(D, 0.5), sNum(id, `medianD_mc_${s}`), 0);
    const nAbove = D.filter((v) => v >= measuredD).length;
    same(`03 samples ≥ measured, ${s}`, nAbove, sNum(id, `nAtOrAboveMeasured_mc_${s}`), 0);
    return { scen: s, D, H, maxD: D[D.length - 1]!, nAbove, fracH_ge: H.filter((v) => v >= measuredH).length / H.length };
  });
  const hist = (xs: number[], lo: number, hi: number, k: number): number[] => {
    const c = new Array<number>(k).fill(0);
    for (const v of xs) {
      const i = Math.floor(((v - lo) / (hi - lo)) * k);
      if (i < 0 || i >= k) fail(`histogram range [${lo}, ${hi}] misses ${v}`);
      c[i]!++;
    }
    return c;
  };
  const D = { lo: 0.075, hi: 0.475, k: 64 }; // bins of 0,00625 mGy/day
  const H = { lo: 0.2, hi: 2.6, k: 60 }; // bins of 0,04 mSv/day
  return {
    n,
    seed,
    measuredD,
    measuredH,
    sigmaH,
    centralD: sNum(id, 'centralD'),
    centralH: num(p1.rad.model.H, 'rad.model.H'),
    D,
    H,
    scen: scen.map((s) => ({
      scen: s.scen,
      maxD: s.maxD,
      nAbove: s.nAbove,
      fracH_ge: s.fracH_ge,
      histD: hist(s.D, D.lo, D.hi, D.k),
      histH: hist(s.H, H.lo, H.hi, H.k),
    })),
  };
}
type Fig05 = ReturnType<typeof fig05Data>;
const SCEN_STYLE = {
  correlated: { color: ROLE_COLOR.model, dash: [] as number[], ru: 'поток коррелирован по группам Z' },
  independent: { color: PALETTE.body, dash: [34, 22], ru: 'поток независим по группам Z' },
};
function drawFig05(ctx: Ctx, d: Fig05, top: number): number {
  // print set: the two panels one under the other, full width; the legend wraps
  const gap = 300;
  const pw = PRINT ? W - 2 * M : (W - 2 * M - gap) / 2;
  let legendY = top + 60;
  if (PRINT)
    legendY = legendFlow(
      ctx,
      [
        { kind: 'line', color: SCEN_STYLE.correlated.color, label: SCEN_STYLE.correlated.ru },
        { kind: 'line', color: SCEN_STYLE.independent.color, label: SCEN_STYLE.independent.ru, dash: SCEN_STYLE.independent.dash },
      ],
      M,
      top + 60,
    );
  else {
    let lx = M;
    lx = legendLine(ctx, lx, top + 60, SCEN_STYLE.correlated.color, SCEN_STYLE.correlated.ru);
    legendLine(ctx, lx, top + 60, SCEN_STYLE.independent.color, SCEN_STYLE.independent.ru, SCEN_STYLE.independent.dash);
  }
  const panels = [
    { key: 'D' as const, title: 'а) Поглощённая доза D', unit: 'D, мГр/сут', ax: d.D },
    { key: 'H' as const, title: 'б) Эквивалентная доза H', unit: 'H, мЗв/сут', ax: d.H },
  ];
  // head-room above the histograms holds one label row per reference line
  const peak = Math.max(...d.scen.flatMap((s) => [...s.histD, ...s.histH]));
  const yt = niceTicks(0, peak * 1.8, 5);
  const rowY = (b: Box, r: number): number => b.y + 120 + r * 135;
  let bottom = 0;
  panels.forEach((pn, i) => {
    const px = PRINT ? M : M + i * (pw + gap);
    const ptop = PRINT ? (i === 0 ? legendY - 60 : bottom + 80) : top;
    panelTitle(ctx, pn.title, px, ptop + 260, pw);
    const b: Box = { x: px + 300, y: ptop + 560, w: pw - 320, h: PRINT ? 1250 : 1800 };
    const xt = niceTicks(pn.ax.lo, pn.ax.hi, 5);
    const p = new Plot(b, { min: pn.ax.lo, max: pn.ax.hi }, { min: 0, max: yt.max });
    drawAxes(ctx, p, {
      xTicks: xt.ticks.filter((v) => v >= pn.ax.lo - 1e-9 && v <= pn.ax.hi + 1e-9),
      yTicks: yt.ticks,
      xFmt: (v) => ru(v, xt.digits),
      yFmt: (v) => ru(v, 0),
      xLabel: pn.unit,
      yLabel: 'выборок на интервал',
      yLabelX: px,
    });
    const step = (pn.ax.hi - pn.ax.lo) / pn.ax.k;
    p.clip(ctx);
    if (pn.key === 'H') rect(ctx, p.X(d.measuredH - d.sigmaH), b.y, p.X(d.measuredH + d.sigmaH) - p.X(d.measuredH - d.sigmaH), b.h, rgba(PALETTE.ink, 0.06));
    for (const s of d.scen) {
      const c = pn.key === 'D' ? s.histD : s.histH;
      const pts: [number, number][] = [[p.X(pn.ax.lo), p.Y(0)]];
      c.forEach((v, k) => {
        pts.push([p.X(pn.ax.lo + k * step), p.Y(v)]);
        pts.push([p.X(pn.ax.lo + (k + 1) * step), p.Y(v)]);
      });
      pts.push([p.X(pn.ax.hi), p.Y(0)]);
      polyline(ctx, pts, SCEN_STYLE[s.scen].color, LW.thin + 2, SCEN_STYLE[s.scen].dash);
    }
    ctx.restore();
    const meas = pn.key === 'D' ? d.measuredD : d.measuredH;
    const central = pn.key === 'D' ? d.centralD : d.centralH;
    const digits = pn.key === 'D' ? 3 : 2;
    // measured: full-height line, label in row 0 to its left
    line(ctx, p.X(meas), b.y, p.X(meas), b.y + b.h, ROLE_COLOR.measurement, 10);
    const measLabel = pn.key === 'D' ? `измерено ${ru(meas, digits)}` : `измерено ${ru(meas, digits)} ± ${ru(d.sigmaH, 2)}`;
    text(ctx, measLabel, p.X(meas) - 30, rowY(b, 0), { size: SZ.label, color: ROLE_COLOR.measurement, weight: 700, align: 'right', maxW: p.X(meas) - 30 - b.x });
    let row = 1;
    if (pn.key === 'D') {
      for (const s of d.scen) {
        const x = p.X(s.maxD);
        const st = SCEN_STYLE[s.scen];
        text(ctx, `макс. ${ru(s.maxD, 3)}`, x - 30, rowY(b, row), { size: SZ.label, color: st.color, weight: 700, align: 'right' });
        line(ctx, x, rowY(b, row) - 60, x, b.y + b.h - 110, st.color, 5, [12, 10]);
        arrowHead(ctx, x, b.y + b.h - 30, Math.PI / 2, 70, st.color);
        row++;
      }
    }
    // model: dotted line up to its own row, label to its left
    line(ctx, p.X(central), rowY(b, row) + 50, p.X(central), b.y + b.h, ROLE_COLOR.model, 6, [12, 14]);
    text(ctx, `модель ${ru(central, digits)}`, p.X(central) - 30, rowY(b, row), { size: SZ.label, color: ROLE_COLOR.model, weight: 700, align: 'right' });
    // counts above the measurement, under the axis
    const note =
      pn.key === 'D'
        ? `D ≥ ${ru(d.measuredD, 3)}: ${d.scen.reduce((a, s) => a + s.nAbove, 0)} из ${ru(2 * d.n, 0)} выборок`
        : `H ≥ ${ru(d.measuredH, 2)}: ${d.scen.map((s) => `${pct(100 * s.fracH_ge, 1)} (${s.scen === 'correlated' ? 'коррел.' : 'незав.'})`).join(', ')}`;
    if (PRINT) bottom = para(ctx, note, px, b.y + b.h + 450, pw, 140, { size: SZ.label, weight: 700, color: PALETTE.ink }) - 100;
    else {
      text(ctx, note, px, b.y + b.h + 450, { size: SZ.label, weight: 700, color: PALETTE.ink, maxW: pw });
      bottom = b.y + b.h + 490;
    }
  });
  return bottom;
}

// ═════════════════════════════ Рис. 6 — Sobol indices for H ═════════════════════════════

const SOBOL_RU: Record<string, string> = { flux: 'поток ГКЛ', tissue: 'S ткани', shield: 'S защиты', W: 'модуляция W', t: 'толщина t' };
function fig06Data() {
  const id = '04_sobol';
  const rows = tableOf(id, 'indices').filter((r) => r.output === 'H');
  const inputs = ['flux', 'tissue', 'shield', 'W', 't'];
  preregSays('prereg/04_sobol.md', 'ΣS_i для H в пределах 1,0 ± 0,1');
  preregSays('prereg/04_sobol.md', 'его S_T наибольший и > 0,7');
  const scen = (['correlated', 'independent'] as const).map((s) => {
    const idx = inputs.map((inp) => {
      const r = rows.find((x) => x.fluxScenario === s && x.input === inp);
      if (!r) fail(`04 indices: no row ${s}/H/${inp}`);
      const v = {
        input: inp,
        S: num(r.S, 'S'),
        S_lo: num(r.S_lo, 'S_lo'),
        S_hi: num(r.S_hi, 'S_hi'),
        ST: num(r.ST, 'ST'),
        ST_lo: num(r.ST_lo, 'ST_lo'),
        ST_hi: num(r.ST_hi, 'ST_hi'),
      };
      same(`04 ${s} S_${inp} (table vs summary)`, v.S, sNum(id, `${s}_H_S_${inp}`), 0);
      same(`04 ${s} ST_${inp} (table vs summary)`, v.ST, sNum(id, `${s}_H_ST_${inp}`), 0);
      return v;
    });
    const sumS = sNum(id, `${s}_H_sumS`);
    same(`04 ${s} ΣS (sum of table vs summary)`, idx.reduce((a, x) => a + x.S, 0), sumS, 1e-12);
    return { scen: s, idx, sumS, sumInBand: Math.abs(sumS - 1) <= 0.1 };
  });
  const band = { lo: 0.9, hi: 1.1 };
  // printed on panel (в): point estimates relative to the band, not a pass/fail
  const sumLabels = scen.map(
    (x) =>
      `${x.scen === 'correlated' ? 'коррел.' : 'незав.'}: ${ru(x.sumS, 3)} (точечная оценка, ${x.sumInBand ? 'внутри' : 'вне'} ${ru(band.lo, 1)}–${ru(band.hi, 1)})`,
  );
  return {
    sumLabels,
    N: sNum(id, 'N'),
    nBoot: sNum(id, 'nBoot'),
    scen,
    band,
    stThreshold: 0.7,
    predictionNotFalsified: sBool(id, 'predictionNotFalsified'),
    predictionAllPartsHold: sBool(id, 'predictionAllPartsHold'),
  };
}
type Fig06 = ReturnType<typeof fig06Data>;
function drawFig06(ctx: Ctx, d: Fig06, top: number): number {
  // print set: the legend and the panel titles wrap, shorter bars, a narrower column of input names
  const gap = PRINT ? 200 : 260;
  const pw = (W - 2 * M - gap) / 2;
  let legendBottom = top + 60;
  if (PRINT)
    legendBottom = legendFlow(
      ctx,
      [
        { kind: 'swatch', color: rgba(ROLE_COLOR.model, 0.35), label: 'S_{i} — первого порядка', stroke: ROLE_COLOR.model },
        { kind: 'swatch', color: ROLE_COLOR.model, label: 'S_{T} — полный' },
        { kind: 'line', color: PALETTE.ink, label: '95 % ДИ (бутстреп)', width: 7 },
      ],
      M,
      top + 60,
    );
  else {
    let lx = M;
    lx = legendSwatch(ctx, lx, top + 60, rgba(ROLE_COLOR.model, 0.35), 'S_{i} — первого порядка', ROLE_COLOR.model);
    lx = legendSwatch(ctx, lx, top + 60, ROLE_COLOR.model, 'S_{T} — полный');
    legendLine(ctx, lx, top + 60, PALETTE.ink, '95 % ДИ (бутстреп)', [], 7);
  }
  const xa = { min: -0.2, max: 1.2 };
  const plotH = PRINT ? 1500 : 1900;
  const labelW = PRINT ? 780 : 820;
  const titles = d.scen.map((s) => (s.scen === 'correlated' ? 'а) Поток коррелирован по группам Z' : 'б) Поток независим по группам Z'));
  let plotTop = top + 380;
  if (PRINT) plotTop = Math.max(...titles.map((t, i) => titleLines(ctx, t, M + i * (pw + gap), legendBottom + 210, pw) + 190));
  d.scen.forEach((s, i) => {
    const px = M + i * (pw + gap);
    if (!PRINT) panelTitle(ctx, titles[i]!, px, top + 270, pw);
    const b: Box = { x: px + labelW, y: plotTop, w: pw - labelW - 20, h: plotH };
    const p = new Plot(b, xa, { min: 0, max: 1 });
    drawAxes(ctx, p, { xTicks: [0, 0.5, 1], yTicks: [], xFmt: (v) => ru(v, 1), yFmt: () => '', xLabel: PRINT ? 'индекс для H' : 'индекс Соболя для H' });
    line(ctx, p.X(0), b.y, p.X(0), b.y + b.h, PALETTE.dim, LW.axis);
    line(ctx, p.X(d.stThreshold), b.y, p.X(d.stThreshold), b.y + b.h, PALETTE.dim, 5, [20, 16]);
    text(ctx, `S_{T} > ${ru(d.stThreshold, 1)}`, p.X(d.stThreshold) + (PRINT ? 0 : 20), PRINT ? b.y - 30 : b.y + b.h - 40, { size: SZ.small, color: PALETTE.dim, align: PRINT ? 'center' : 'left' });
    const rowH = b.h / s.idx.length;
    s.idx.forEach((r, k) => {
      const yc = b.y + rowH * (k + 0.5);
      text(ctx, SOBOL_RU[r.input]!, b.x - 40, yc, { size: SZ.label, weight: 700, color: PALETTE.ink, align: 'right', baseline: 'middle', maxW: labelW - 40 });
      const bh = PRINT ? 95 : 105;
      const bars = [
        { v: r.S, lo: r.S_lo, hi: r.S_hi, y0: yc - bh - 12, fill: rgba(ROLE_COLOR.model, 0.35) },
        { v: r.ST, lo: r.ST_lo, hi: r.ST_hi, y0: yc + 12, fill: ROLE_COLOR.model },
      ];
      for (const bar of bars) {
        const x0 = p.X(Math.min(0, bar.v));
        rect(ctx, x0, bar.y0, Math.abs(p.X(bar.v) - p.X(0)), bh, bar.fill, ROLE_COLOR.model, 4);
        const yy = bar.y0 + bh / 2;
        line(ctx, p.X(bar.lo), yy, p.X(bar.hi), yy, PALETTE.ink, 7);
        for (const v of [bar.lo, bar.hi]) line(ctx, p.X(v), yy - 30, p.X(v), yy + 30, PALETTE.ink, 7);
      }
    });
  });
  // ΣS_i against the prediction 1,0 ± 0,1
  const sTitle = 'в) Сумма ΣS_{i} для H (точечная оценка) и прогноз пререга 04: 1,0 ± 0,1';
  let sy = plotTop + plotH + 560;
  if (PRINT) sy = titleLines(ctx, sTitle, M, sy, W - 2 * M);
  else panelTitle(ctx, sTitle, M, sy, W - 2 * M);
  const sb: Box = { x: M + 300, y: sy + 190, w: W - 2 * M - 600, h: 260 };
  const sxa = { min: 0.5, max: 1.2 };
  const sp = new Plot(sb, sxa, { min: 0, max: 1 });
  const st = niceTicks(sxa.min, sxa.max, 7);
  drawAxes(ctx, sp, { xTicks: st.ticks, yTicks: [], xFmt: (v) => ru(v, 1), yFmt: () => '' });
  rect(ctx, sp.X(d.band.lo), sb.y, sp.X(d.band.hi) - sp.X(d.band.lo), sb.h, rgba(PALETTE.ok, 0.14), PALETTE.ok, 4);
  text(ctx, 'прогноз', sp.X(1), sb.y - 30, { size: SZ.small, color: PALETTE.ok, align: 'center', weight: 700 });
  // each point carries its short tag; the full labels are listed under the axis, one row each, with
  // a marker of the point's colour (no leader lines: they would cross the other label)
  const tag = (x: (typeof d.scen)[number]): string => (x.scen === 'correlated' ? 'коррел.' : 'незав.');
  d.sumLabels.forEach((lab, k) => {
    const s = d.scen[k]!;
    const c = s.sumInBand ? PALETTE.ink : ROLE_COLOR.warning;
    const x = sp.X(s.sumS);
    dot(ctx, x, sb.y + sb.h / 2, 46, c);
    text(ctx, tag(s), x + 70, sb.y + sb.h / 2, { size: SZ.small, weight: 700, color: c, baseline: 'middle' });
    const ly = sb.y + sb.h + 300 + k * 150;
    dot(ctx, M + 40, ly, 32, c);
    if (PRINT) para(ctx, lab, M + 110, ly + 38, W - 2 * M - 110, 135, { size: SZ.label, weight: 700, color: c });
    else text(ctx, lab, M + 110, ly, { size: SZ.label, weight: 700, color: c, baseline: 'middle', maxW: W - 2 * M - 110 });
  });
  return sb.y + sb.h + 300 + 150 * (d.sumLabels.length - 1) + 80;
}

// ═════════════════════════════ Рис. 7 — thickness-distribution family ═════════════════════════════

function fig07Data() {
  const id = '03_mc_deficit';
  const fam = tableOf(id, 'family');
  const shell = readJson(F_SHELL);
  same('family W (03 vs shell_distribution)', sNum(id, 'familyW'), num(shell.W, 'shell W'), 0);
  const modes = (['primaries', 'fragmentation'] as const).map((mode) => {
    const members = (shell.modes[mode].members as Json[]).map((m) => {
      const r = fam.find((x) => x.mode === mode && x.f === m.f && x.tL === m.tL);
      if (!r) fail(`03 family: no row ${mode} f=${m.f} tL=${m.tL}`);
      same(`D ${mode} f=${m.f} tL=${m.tL} (03 vs shell_distribution)`, num(r.D, 'D'), num(m.D, 'shell D'), 1e-12);
      return { f: num(m.f, 'f'), tL: num(m.tL, 'tL'), D: num(m.D, 'D'), H: num(m.H, 'H') };
    });
    return {
      mode,
      members,
      uniformD: num(shell.modes[mode].uniform16.D, 'uniform16 D'),
      uniformH: num(shell.modes[mode].uniform16.H, 'uniform16 H'),
    };
  });
  same('uniform 16 primaries D (03 vs shell)', sNum(id, 'uniform16D_primaries'), modes[0]!.uniformD, 0);
  same('family max D primaries', Math.max(...modes[0]!.members.map((m) => m.D)), sNum(id, 'maxD_family_primaries'), 0);
  same('family max D fragmentation', Math.max(...modes[1]!.members.map((m) => m.D)), sNum(id, 'maxD_family_fragmentation'), 0);
  return {
    W: num(shell.W, 'W'),
    modes,
    measuredD: num(shell.measured.D, 'measured D'),
    measuredH: num(shell.measured.H, 'measured H'),
    nAbove: sNum(id, 'nFamilyAtOrAboveMeasured'),
  };
}
type Fig07 = ReturnType<typeof fig07Data>;
const MODE_STYLE = {
  primaries: { color: ROLE_COLOR.model, ru: 'первичные' },
  fragmentation: { color: PALETTE.body, ru: 'с фрагментацией' },
};
function drawFig07(ctx: Ctx, d: Fig07, top: number): number {
  // print set: the legend and the panel titles wrap
  const gap = PRINT ? 200 : 260;
  const pw = (W - 2 * M - gap) / 2;
  let pTop = top;
  if (PRINT) {
    const ly = legendFlow(
      ctx,
      [
        { kind: 'line', color: MODE_STYLE.primaries.color, label: 'первичные, t_{L} = 1 г/см²' },
        { kind: 'line', color: MODE_STYLE.primaries.color, label: 't_{L} = 5', dash: [34, 22] },
        { kind: 'line', color: MODE_STYLE.fragmentation.color, label: 'с фрагментацией, t_{L} = 1' },
        { kind: 'line', color: MODE_STYLE.fragmentation.color, label: 't_{L} = 5', dash: [34, 22] },
        { kind: 'line', color: MODE_STYLE.primaries.color, label: 'равномерно 16 г/см²: первичные', dash: [8, 18], width: 8 },
        { kind: 'line', color: MODE_STYLE.fragmentation.color, label: 'с фрагментацией', dash: [8, 18], width: 8 },
        { kind: 'line', color: ROLE_COLOR.measurement, label: 'измерено MSL/RAD', width: 10 },
      ],
      M,
      top + 60,
    );
    pTop = ly - 200;
  } else {
    let lx = M;
    lx = legendLine(ctx, lx, top + 60, MODE_STYLE.primaries.color, 'первичные, t_{L} = 1 г/см²');
    lx = legendLine(ctx, lx, top + 60, MODE_STYLE.primaries.color, 't_{L} = 5', [34, 22]);
    lx = legendLine(ctx, lx, top + 60, MODE_STYLE.fragmentation.color, 'с фрагментацией, t_{L} = 1');
    legendLine(ctx, lx, top + 60, MODE_STYLE.fragmentation.color, 't_{L} = 5', [34, 22]);
    let lx2 = M;
    lx2 = legendLine(ctx, lx2, top + 200, MODE_STYLE.primaries.color, 'равномерно 16 г/см²: первичные', [8, 18], 8);
    lx2 = legendLine(ctx, lx2, top + 200, MODE_STYLE.fragmentation.color, 'с фрагментацией', [8, 18], 8);
    legendLine(ctx, lx2, top + 200, ROLE_COLOR.measurement, 'измерено MSL/RAD', [], 10);
  }
  const plotH = PRINT ? 1400 : 1700;
  const panels = [
    { key: 'D' as const, title: 'а) Поглощённая доза D, мГр/сут', meas: d.measuredD, digits: 3 },
    { key: 'H' as const, title: 'б) Эквивалентная доза H, мЗв/сут', meas: d.measuredH, digits: 2 },
  ];
  let plotTop = pTop + 560;
  if (PRINT) plotTop = Math.max(...panels.map((pn, i) => titleLines(ctx, pn.title, M + i * (pw + gap), pTop + 420, pw) + 140));
  panels.forEach((pn, i) => {
    const px = M + i * (pw + gap);
    if (!PRINT) panelTitle(ctx, pn.title, px, top + 420, pw);
    const b: Box = { x: px + 300, y: plotTop, w: pw - 560, h: plotH };
    const vals = d.modes.flatMap((m) => [...m.members.map((x) => x[pn.key]), pn.key === 'D' ? m.uniformD : m.uniformH]);
    const yt = niceTicks(Math.min(...vals) * 0.92, pn.meas * 1.06, 6);
    const p = new Plot(b, { min: 0.45, max: 0.95 }, { min: yt.min, max: yt.max });
    drawAxes(ctx, p, {
      xTicks: [0.5, 0.6, 0.7, 0.8, 0.9],
      yTicks: yt.ticks,
      xFmt: (v) => ru(v, 1),
      yFmt: (v) => ru(v, yt.digits),
      xLabel: PRINT ? 'доля f лёгкой части' : 'доля f лёгкой части телесного угла',
    });
    line(ctx, b.x, p.Y(pn.meas), b.x + b.w, p.Y(pn.meas), ROLE_COLOR.measurement, 10);
    text(ctx, `измерено ${ru(pn.meas, pn.digits)}`, b.x + 30, p.Y(pn.meas) - 40, { size: SZ.label, weight: 700, color: ROLE_COLOR.measurement });
    for (const m of d.modes) {
      const st = MODE_STYLE[m.mode];
      const u = pn.key === 'D' ? m.uniformD : m.uniformH;
      line(ctx, b.x, p.Y(u), b.x + b.w, p.Y(u), st.color, 8, [8, 18]);
      text(ctx, ru(u, pn.digits), b.x + b.w + 30, p.Y(u), { size: SZ.small, color: st.color, weight: 700, baseline: 'middle' });
      for (const tL of [1, 5]) {
        const ms = m.members.filter((x) => x.tL === tL).sort((a, c) => a.f - c.f);
        polyline(ctx, ms.map((x) => [p.X(x.f), p.Y(x[pn.key])] as [number, number]), st.color, LW.curve, tL === 5 ? [34, 22] : []);
        for (const x of ms) dot(ctx, p.X(x.f), p.Y(x[pn.key]), 22, PALETTE.panel, st.color, 7);
      }
    }
  });
  return plotTop + plotH + 330;
}

// ═════════════════════════════ Рис. 8 — deficit waterfall ═════════════════════════════

function fig08Data() {
  const id = '06_deficit_budget';
  const wf = tableOf(id, 'waterfall');
  const steps = wf.map((r) => ({ step: str(r.step, 'step'), value: num(r.value, 'value'), cumulative: num(r.cumulative, 'cumulative') }));
  const s = (k: string): number => sNum(id, k);
  const p1 = readJson(F_P1);
  same('06 model D (vs frozen headline)', s('model'), num(p1.summary.headline.D, 'headline.D'), 0);
  same('06 measured (vs frozen RAD)', s('measured'), num(p1.rad.measured.D, 'rad.measured.D'), 0);
  same('06 deficit = measured − model', s('measured') - s('model'), s('deficit'), 1e-12);
  same('06 inputs = p95 D (03, correlated) − model', sNum('03_mc_deficit', 'p95D_mc_correlated') - s('model'), s('mcP95Increment'), 1e-12);
  same('06 geometry = family max D − uniform 16 (03)', sNum('03_mc_deficit', 'maxD_family_primaries') - sNum('03_mc_deficit', 'uniform16D_primaries'), s('geometryIncrement'), 1e-12);
  same('06 waterfall ends at the measurement', steps[steps.length - 1]!.cumulative, s('measured'), 1e-12);
  preregSays('prereg/06_deficit_budget.md', 'остаток > 50 % дефицита');
  return {
    steps,
    deficit: s('deficit'),
    measured: s('measured'),
    sigma: s('measuredSigma'),
    residualShare: s('residualShareOfDeficit'),
    residualHolds: sBool(id, 'residualHolds'),
    neutronMeasured: s('neutronMeasured'),
    variantNeutron: { residual: s('variantNeutronMeasured_residual'), share: s('variantNeutronMeasured_residualShareOfDeficit') },
    variantMinus1: { target: s('variantMeasuredMinus1Sigma_target'), residual: s('variantMeasuredMinus1Sigma_residual'), share: s('variantMeasuredMinus1Sigma_residualShareOfDeficit') },
  };
}
type Fig08 = ReturnType<typeof fig08Data>;
/**
 * The measured D is RAD's silicon dose times a silicon-to-water factor, so every share of the deficit
 * depends on that factor. Published factors: 1.38 (RAD, Guo et al. 2015, section 2, used here), 1.33 (CRaTER,
 * Schwadron et al. 2012, eq. B1), 1.30 (LND, Zhang et al. 2020), 1.24 (HERA, George et al. 2024, Methods),
 * 1.21 (Geant4, Matthiä & Berger 2024, Table 3); 1.45 = 0.481 / 0.332, the first published RAD dose over the
 * silicon dose. The terms 2–4 do not change, only the measured D and with it the deficit. Only 1.38 belongs to
 * this comparison; the others come from different studies, detectors, fields and conditions and serve as a
 * sensitivity check. Their spread is not the uncertainty of the RAD factor.
 */
const SI_WATER = { used: 1.38, lo: 1.21, hi: 1.45 };
const residualShareAt = (d: Fig08, factor: number): number => {
  const gap = (d.measured * factor) / SI_WATER.used - d.steps[0]!.cumulative;
  return 1 - d.deficit * (1 - d.residualShare) / gap;
};
/** print set: the number under each column of Рис. 8 and the list entry it refers to */
const STEP_NO: Record<string, string> = { model: '1', neutrons: '2', inputs: '3', geometry: '4', residual: '5' };
const STEP_RU: Record<string, string> = {
  model: 'Модель (1-D, первичные)',
  neutrons: '+ нейтроны',
  inputs: '+ входы (МК, 95-й процентиль)',
  geometry: '+ геометрия (семейство толщин)',
  residual: 'Остаток (не объяснено)',
};
function drawFig08(ctx: Ctx, d: Fig08, top: number): number {
  const b: Box = { x: M + 300, y: top + 200, w: W - 2 * M - 300, h: PRINT ? 1700 : 1900 };
  const yt = niceTicks(0, d.measured * 1.12, 6);
  const p = new Plot(b, { min: 0, max: 1 }, { min: 0, max: yt.max });
  drawAxes(ctx, p, { xTicks: [], yTicks: yt.ticks, xFmt: () => '', yFmt: (v) => ru(v, yt.digits), yLabel: 'D, мГр/сут', yLabelX: M });
  const cols = d.steps.length + 1;
  const cw = b.w / cols;
  const bw = cw * 0.56;
  let prev = 0;
  d.steps.forEach((st, i) => {
    const xc = b.x + cw * (i + 0.5);
    const y0 = st.step === 'model' ? 0 : prev;
    const y1 = st.cumulative;
    const yTop = p.Y(Math.max(y0, y1));
    const hh = Math.abs(p.Y(y0) - p.Y(y1));
    if (st.step === 'model') rect(ctx, xc - bw / 2, yTop, bw, hh, ROLE_COLOR.model);
    else if (st.step === 'residual') {
      rect(ctx, xc - bw / 2, yTop, bw, hh, PALETTE.panel);
      hatch(ctx, xc - bw / 2, yTop, bw, hh, PALETTE.body);
      rect(ctx, xc - bw / 2, yTop, bw, hh, null, PALETTE.body, 6);
    } else rect(ctx, xc - bw / 2, yTop, bw, Math.max(hh, 6), rgba(ROLE_COLOR.model, 0.35), ROLE_COLOR.model, 5);
    if (i < d.steps.length - 1) line(ctx, xc + bw / 2, p.Y(y1), xc + cw - bw / 2, p.Y(y1), PALETTE.dim, 4, [14, 12]);
    const share = st.step === 'model' ? '' : ` (${pct((100 * st.value) / d.deficit, 1)})`;
    const lab = st.step === 'model' ? ru(st.value, 3) : st.step === 'residual' ? ru(st.value, 3) : `+${ru(st.value, 3)}`;
    // the model's value sits inside its bar: the deficit bracket uses the space above it
    if (st.step === 'model') text(ctx, lab, xc, yTop + 150, { size: SZ.label, weight: 700, color: PALETTE.panel, align: 'center' });
    else text(ctx, lab, xc, yTop - 150, { size: SZ.label, weight: 700, color: PALETTE.ink, align: 'center' });
    if (share) text(ctx, share.trim(), xc, yTop - 40, { size: SZ.small, color: PALETTE.body, align: 'center' });
    if (PRINT) text(ctx, STEP_NO[st.step] ?? fail(`Рис. 8: no number for step ${st.step}`), xc, b.y + b.h + 50, { size: SZ.label, weight: 700, color: PALETTE.text, align: 'center', baseline: 'top' });
    else {
      const ls = wrap(ctx, STEP_RU[st.step] ?? st.step, cw - 40, { size: SZ.small });
      ls.forEach((l, k) => text(ctx, l, xc, b.y + b.h + 50 + k * 125, { size: SZ.small, color: PALETTE.text, align: 'center', baseline: 'top' }));
    }
    prev = y1;
  });
  // measured column
  const xc = b.x + cw * (cols - 0.5);
  rect(ctx, xc - bw / 2, p.Y(d.measured), bw, p.Y(0) - p.Y(d.measured), ROLE_COLOR.measurement);
  line(ctx, xc, p.Y(d.measured - d.sigma), xc, p.Y(d.measured + d.sigma), PALETTE.dim, 8);
  for (const v of [d.measured - d.sigma, d.measured + d.sigma]) line(ctx, xc - 50, p.Y(v), xc + 50, p.Y(v), PALETTE.dim, 8);
  text(ctx, ru(d.measured, 3), xc, p.Y(d.measured + d.sigma) - 50, { size: SZ.label, weight: 700, color: PALETTE.ink, align: 'center' });
  if (PRINT) text(ctx, '6', xc, b.y + b.h + 50, { size: SZ.label, weight: 700, color: PALETTE.text, align: 'center', baseline: 'top' });
  else
    wrap(ctx, 'Измерено MSL/RAD (±\u00a01σ)', cw - 40, { size: SZ.small }).forEach((l, k) =>
      text(ctx, l, xc, b.y + b.h + 50 + k * 125, { size: SZ.small, color: PALETTE.text, align: 'center', baseline: 'top' }),
    );
  // deficit bracket above the model bar: from the model to the measurement
  const bx = b.x + cw * 0.5;
  const ya = p.Y(d.steps[0]!.cumulative) - 14;
  const yb = p.Y(d.measured);
  line(ctx, bx, ya, bx, yb, PALETTE.ink, 6);
  for (const yy of [ya, yb]) line(ctx, bx - 40, yy, bx + 40, yy, PALETTE.ink, 6);
  line(ctx, bx + 40, yb, xc - bw / 2 - 20, yb, PALETTE.dim, 4, [14, 12]);
  text(ctx, `дефицит ${ru(d.deficit, 3)} = 100 %`, bx - bw / 2, yb - 60, { size: SZ.small, weight: 700, color: PALETTE.ink });
  // the condition of every percentage, in the free area under the steps (columns 2–5)
  const nx = b.x + cw + (cw - bw) / 2;
  const nw = 4 * cw - (cw - bw);
  const ny = para(ctx, `Все доли — при множителе «кремний → вода» ${ru(SI_WATER.used, 2)} (RAD).`, nx, p.Y(d.steps[0]!.cumulative) + 190, nw, 125, { size: SZ.small, weight: 700, color: PALETTE.ink });
  para(ctx, `Проверка чувствительности: при множителях других работ, ${ru(SI_WATER.lo, 2)}–${ru(SI_WATER.hi, 2)}, остаток — ${ru(100 * residualShareAt(d, SI_WATER.lo), 0)}–${pct(100 * residualShareAt(d, SI_WATER.hi), 0)} дефицита. Это не доверительный интервал.`, nx, ny + 20, nw, 125, { size: SZ.small, color: PALETTE.text });
  if (PRINT) {
    const names = [...d.steps.map((st) => `${STEP_NO[st.step]} — ${STEP_RU[st.step] ?? st.step}`), '6 — измерено MSL/RAD (±\u00a01σ)'];
    const colW = (W - 2 * M - 120) / 2;
    const rows = Math.ceil(names.length / 2);
    const ends = [0, 1].map((col) =>
      names.slice(col * rows, (col + 1) * rows).reduce((y, n) => para(ctx, n, M + col * (colW + 120), y, colW, 135, { size: SZ.small, color: PALETTE.text }) + 10, b.y + b.h + 330),
    );
    return Math.max(...ends) - 110;
  }
  return b.y + b.h + 330;
}

// ═════════════════════════════ Рис. 9 — H(t) and the P1 check ═════════════════════════════

function fig09Data() {
  const p1 = readJson(F_P1);
  const sweep: Json[] = p1.sweep;
  const band = num(p1.unc.total, 'unc.total');
  same('band (unc.total vs summary.uncertainty.total)', band, num(p1.summary.uncertainty.total, 'summary.uncertainty.total'), 0);
  const curves = MAT_ORDER.map((m) => {
    const pts = sweep.filter((r) => r.material === m).sort((a, b) => a.t - b.t);
    if (pts.length < 10) fail(`sweep: too few points for ${m}`);
    return { m, t: pts.map((r) => num(r.t, 't')), Hprim: pts.map((r) => num(r.H_prim, 'H_prim')), Hfrag: pts.map((r) => num(r.H_frag, 'H_frag')) };
  });
  const id = '02_ranking_robustness';
  const pres = tableOf(id, 'preserved');
  const flips = tableOf(id, 'pairFlips');
  const series = (stop: string, flux: string) =>
    pres.filter((r) => r.stopScenario === stop && r.fluxScenario === flux).map((r) => ({ t: num(r.t, 't'), v: num(r.preserved, 'preserved') }));
  const pIndCorr = series('independent', 'correlated');
  const pIndInd = series('independent', 'independent');
  const pCommon = series('common', 'correlated');
  const minInd = Math.min(...pIndCorr.map((x) => x.v), ...pIndInd.map((x) => x.v));
  same('P1 min preserved (table vs summary)', minInd, sNum(id, 'minPreservedFraction_independent'), 0);
  const hyp = (readJson(F_HYP) as Json[]).find((h) => h.id === 'P1');
  same('P1 min preserved (hypotheses.json vs 02)', num(hyp.details.minPreservedFraction_independent, 'P1 details'), minInd, 0);
  const worstPair = str(summaryOf(id).worstPair_independent, 'worstPair_independent');
  const flip = (flux: string) =>
    flips
      .filter((r) => r.stopScenario === 'independent' && r.fluxScenario === flux && r.pair === worstPair)
      .map((r) => ({ t: num(r.t, 't'), v: num(r.flipped, 'flipped') }));
  // the verdict scenario (independent S of the shield), both flux scenarios: the range printed on (б)
  const indAll = [...pIndCorr, ...pIndInd].map((x) => x.v);
  const loInd = Math.min(...indAll);
  const hiInd = Math.max(...indAll);
  same('P1 range low = min preserved', loInd, minInd, 0);
  const n = sNum(id, 'n');
  const threshold = sNum(id, 'threshold');
  const statement = `П1 опровергнута: доля выборок с сохранённым порядком ${ru(loInd, 3)}–${ru(hiInd, 3)} < ${ru(threshold, 2)}`;
  // solid (correlated flux) and dashed (independent flux) lines of (б): largest gap at equal t
  const gap = (a: { t: number; v: number }[], b: { t: number; v: number }[]): number =>
    Math.max(...a.map((x) => Math.abs(x.v - (b.find((y) => y.t === x.t) ?? fail(`02: no t = ${x.t} in the other flux scenario`)).v)));
  const flipCorr = flip('correlated');
  const flipInd = flip('independent');
  const scenarioGap = Math.max(gap(pIndCorr, pIndInd), gap(flipCorr, flipInd));
  // «≤ x» must hold: round the gap up to the printed 3 decimals
  const scenarioGapUp = Math.ceil(scenarioGap * 1000 - 1e-9) / 1000;
  if (scenarioGapUp > 0.01) fail(`Рис. 9б says the two flux scenarios coincide, but they differ by ${scenarioGap}`);
  return {
    W: 0,
    curves,
    band,
    p1: {
      lo: loInd,
      hi: hiInd,
      statement,
      scenarioGap,
      scenarioNote: `линии двух сценариев потока совпадают (разница ≤ ${ru(scenarioGapUp, 3)})`,
      n,
      threshold,
      holds: sBool(id, 'p1Holds'),
      minInd,
      worstPair,
      indCorr: pIndCorr,
      indInd: pIndInd,
      common: pCommon,
      flipCorr,
      flipInd,
    },
  };
}
type Fig09 = ReturnType<typeof fig09Data>;
function drawFig09(ctx: Ctx, d: Fig09, top: number): number {
  // (a) H(t), full width
  const aTitle = `а) Эквивалентная доза за защитой, W = ${ru(d.W, 0)} (солнечный минимум)`;
  let aTop = top;
  if (PRINT) aTop = titleLines(ctx, aTitle, M, top + 110, W - 2 * M) - 110;
  else panelTitle(ctx, aTitle, M, top + 110, W - 2 * M);
  let legendBottom = aTop + 230;
  if (PRINT)
    legendBottom = legendFlow(
      ctx,
      [
        { kind: 'line', color: PALETTE.body, label: 'первичные ядра' },
        { kind: 'line', color: PALETTE.body, label: 'с фрагментацией (Al и ПЭ)', dash: [34, 22] },
        { kind: 'swatch', color: rgba(MATERIAL_COLOR.aluminum, 0.22), label: `± ${ru(100 * d.band, 1)} % — неопределённость модели (для Al)` },
      ],
      M,
      aTop + 230,
    );
  const b: Box = PRINT ? { x: M + 300, y: legendBottom + 330, w: W - 2 * M - 300 - 720, h: 1700 } : { x: M + 300, y: top + 560, w: W - 2 * M - 300 - 720, h: 2000 };
  const all = d.curves.flatMap((c) => [...c.Hprim.map((v) => v * (1 + d.band)), ...c.Hfrag]);
  const yt = niceTicks(Math.min(...d.curves.flatMap((c) => c.Hfrag)) * 0.9, Math.max(...all), 6);
  const p = new Plot(b, { min: 0, max: 40 }, { min: yt.min, max: yt.max });
  drawAxes(ctx, p, {
    xTicks: [0, 5, 10, 15, 20, 25, 30, 35, 40],
    yTicks: yt.ticks,
    xFmt: (v) => ru(v, 0),
    yFmt: (v) => ru(v, yt.digits),
    xLabel: 'толщина защиты t, г/см²',
    yLabel: 'H, мЗв/сут',
    yLabelX: M,
  });
  if (!PRINT) {
    let lx = M;
    lx = legendLine(ctx, lx, top + 230, PALETTE.body, 'первичные ядра');
    lx = legendLine(ctx, lx, top + 230, PALETTE.body, 'с фрагментацией (Al и ПЭ)', [34, 22]);
    legendSwatch(ctx, lx, top + 230, rgba(MATERIAL_COLOR.aluminum, 0.22), `± ${ru(100 * d.band, 1)} % — неопределённость модели (для Al)`);
  }
  p.clip(ctx);
  const al = d.curves.find((c) => c.m === 'aluminum')!;
  ctx.save();
  ctx.beginPath();
  al.t.forEach((t, i) => (i === 0 ? ctx.moveTo(p.X(t), p.Y(al.Hprim[i]! * (1 + d.band))) : ctx.lineTo(p.X(t), p.Y(al.Hprim[i]! * (1 + d.band)))));
  for (let i = al.t.length - 1; i >= 0; i--) ctx.lineTo(p.X(al.t[i]!), p.Y(al.Hprim[i]! * (1 - d.band)));
  ctx.closePath();
  ctx.fillStyle = rgba(MATERIAL_COLOR.aluminum, 0.22);
  ctx.fill();
  ctx.restore();
  const FRAG: MaterialKey[] = ['aluminum', 'polyethylene'];
  for (const c of d.curves) {
    if (FRAG.includes(c.m)) polyline(ctx, c.t.map((t, i) => [p.X(t), p.Y(c.Hfrag[i]!)] as [number, number]), LINE_COLOR[c.m], LW.thin + 2, [34, 22]);
  }
  for (const c of d.curves) polyline(ctx, c.t.map((t, i) => [p.X(t), p.Y(c.Hprim[i]!)] as [number, number]), LINE_COLOR[c.m], LW.curve);
  ctx.restore();
  const items = [
    ...d.curves.map((c) => ({ y: p.Y(c.Hprim[c.Hprim.length - 1]!), s: MAT_RU[c.m], m: c.m })),
    ...d.curves.filter((c) => FRAG.includes(c.m)).map((c) => ({ y: p.Y(c.Hfrag[c.Hfrag.length - 1]!), s: `${c.m === 'polyethylene' ? 'ПЭ' : MAT_RU[c.m]}, фрагм.`, m: c.m })),
  ];
  for (const l of spread(items, 118, b.y + 50, b.y + b.h - 20))
    text(ctx, l.s, b.x + b.w + 30, l.y, { size: SZ.label, weight: 700, color: LINE_COLOR[l.m], baseline: 'middle', maxW: 690 });

  // (b) the P1 check, full width below
  if (d.p1.holds) fail('Рис. 9 text assumes P1 falsified, but 02 says p1Holds = true');
  let by = b.y + b.h + 520;
  const bTitle = 'б) Проверка П1: сохраняется ли порядок H₂ < CH₄ < ПЭ < вода < Al';
  let qTop = by + 420;
  if (PRINT) {
    by = titleLines(ctx, bTitle, M, by, W - 2 * M);
    qTop = para(ctx, d.p1.statement, M, by + 150, W - 2 * M, 140, { size: SZ.label, weight: 700, color: ROLE_COLOR.warning }) + 130;
  } else {
    panelTitle(ctx, bTitle, M, by, W - 2 * M);
    text(ctx, d.p1.statement, M, by + 150, {
      size: SZ.label,
      weight: 700,
      color: ROLE_COLOR.warning,
      maxW: W - 2 * M,
    });
  }
  const qb: Box = PRINT ? { x: M + 300, y: qTop, w: W - 2 * M - 300 - 150, h: 1400 } : { x: M + 300, y: by + 420, w: W - 2 * M - 300 - 1950, h: 1500 };
  const q = new Plot(qb, { min: 0, max: 45 }, { min: 0, max: 1.05 });
  drawAxes(ctx, q, {
    xTicks: [0, 5, 10, 20, 30, 40],
    yTicks: [0, 0.2, 0.4, 0.6, 0.8, 1],
    xFmt: (v) => ru(v, 0),
    yFmt: (v) => ru(v, 1),
    xLabel: 'толщина защиты t, г/см²',
    yLabel: `доля из ${ru(d.p1.n, 0)} выборок при каждом t`,
    yLabelX: M,
  });
  line(ctx, qb.x, q.Y(d.p1.threshold), qb.x + qb.w, q.Y(d.p1.threshold), ROLE_COLOR.warning, 7, [26, 16]);
  const pl = (s: { t: number; v: number }[]) => s.map((x) => [q.X(x.t), q.Y(x.v)] as [number, number]);
  polyline(ctx, pl(d.p1.common), PALETTE.dim, LW.thin, [10, 14]);
  polyline(ctx, pl(d.p1.indCorr), PALETTE.ink, LW.curve);
  polyline(ctx, pl(d.p1.indInd), PALETTE.ink, LW.thin, [30, 20]);
  for (const x of d.p1.indCorr) dot(ctx, q.X(x.t), q.Y(x.v), 20, PALETTE.ink);
  polyline(ctx, pl(d.p1.flipCorr), LINE_COLOR.water, LW.curve);
  polyline(ctx, pl(d.p1.flipInd), LINE_COLOR.water, LW.thin, [30, 20]);
  const ic = d.p1.indCorr;
  const fl = d.p1.flipCorr;
  const lx2 = qb.x + qb.w + 40;
  if (PRINT) {
    // the four series named under the plot, each with a marker of its colour
    const named = [
      { s: 'общий S защиты: 1,000 (точечный пунктир)', c: PALETTE.dim },
      { s: `порог ${ru(d.p1.threshold, 2)} (красный пунктир)`, c: ROLE_COLOR.warning },
      { s: `независимый S: от ${ru(ic[0]!.v, 3)} до ${ru(ic[ic.length - 1]!.v, 3)}`, c: PALETTE.ink },
      { s: `вода < ПЭ (доля выборок с перестановкой): от ${ru(fl[0]!.v, 3)} до ${ru(fl[fl.length - 1]!.v, 3)}`, c: LINE_COLOR.water },
    ];
    let y = qb.y + qb.h + 460;
    for (const n of named) {
      dot(ctx, M + 40, y - 36, 30, n.c);
      y = para(ctx, n.s, M + 110, y, W - 2 * M - 110, 135, { size: SZ.small, weight: 700, color: n.c }) + 15;
    }
    y = legendFlow(
      ctx,
      [
        { kind: 'line', color: PALETTE.ink, label: 'поток ГКЛ коррелирован по группам Z' },
        { kind: 'line', color: PALETTE.ink, label: 'независим', dash: [30, 20], width: LW.thin },
      ],
      M,
      y + 40,
    );
    return para(ctx, `${d.p1.scenarioNote[0]!.toUpperCase()}${d.p1.scenarioNote.slice(1)}.`, M, y + 190, W - 2 * M, 135, { size: SZ.small, color: PALETTE.body }) - 60;
  }
  const lab = spread(
    [
      { y: q.Y(1), s: 'общий S защиты: 1,000', c: PALETTE.dim },
      { y: q.Y(d.p1.threshold), s: `порог ${ru(d.p1.threshold, 2)}`, c: ROLE_COLOR.warning },
      { y: q.Y(ic[ic.length - 1]!.v), s: `независимый S: от ${ru(ic[0]!.v, 3)} до ${ru(ic[ic.length - 1]!.v, 3)}`, c: PALETTE.ink },
      { y: q.Y(fl[fl.length - 1]!.v), s: `вода < ПЭ: от ${ru(fl[0]!.v, 3)} до ${ru(fl[fl.length - 1]!.v, 3)}`, c: LINE_COLOR.water },
    ],
    125,
    qb.y,
    qb.y + qb.h,
  );
  for (const l of lab) text(ctx, l.s, lx2, l.y, { size: SZ.label, weight: 700, color: l.c, baseline: 'middle', maxW: W - M - lx2 });
  let lx3 = M;
  lx3 = legendLine(ctx, lx3, qb.y + qb.h + 380, PALETTE.ink, 'поток ГКЛ коррелирован по группам Z');
  legendLine(ctx, lx3, qb.y + qb.h + 380, PALETTE.ink, 'независим', [30, 20], LW.thin);
  text(ctx, `${d.p1.scenarioNote[0]!.toUpperCase()}${d.p1.scenarioNote.slice(1)}.`, M, qb.y + qb.h + 530, { size: SZ.small, color: PALETTE.body, baseline: 'middle', maxW: W - 2 * M });
  return qb.y + qb.h + 590;
}

// ═════════════════════════════ Рис. 10 — hypotheses and verdicts ═════════════════════════════

type Verdict = 'confirmed' | 'falsified' | 'no-data' | 'partial';
/** «Intel(R) Xeon(R) Processor @ 2.30GHz» → «Intel Xeon, 2,30 ГГц»: the model name verbatim, the clock in Russian. */
export function cpuRu(cpu: string): string {
  return cpu
    .replace(/\((R|TM)\)/g, '')
    .replace(/\s+(CPU|Processor)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\s*@\s*(\d+)(?:\.(\d+))?\s*GHz/, (_, a: string, b?: string) => `, ${a}${b ? `,${b}` : ''}\u00a0ГГц`);
}
interface Fig10Row {
  id: string;
  claim: string;
  result: string;
  verdict: Verdict;
  verdictRu: string;
  /** a post-hoc observation: verdict drawn in a neutral colour */
  posthoc?: boolean;
  /** neutral qualification under the verdict */
  note?: string;
  /** a part of the prediction that was not met: red, under the verdict */
  unmet?: string;
  prereg: string;
}
function fig10Data() {
  const hyp = readJson(F_HYP) as Json[];
  const H = (id: string): Json => hyp.find((h) => h.id === id) ?? fail(`hypotheses.json: no ${id}`);
  const h0 = H('H0');
  const p1 = H('P1');
  const p2 = H('P2');
  const p3 = H('P3');
  // the hypotheses' numbers must be the analyses' numbers
  same('P2 max D MC (hyp vs 03)', num(p2.details.maxD_mc_correlated, 'P2'), sNum('03_mc_deficit', 'maxD_mc_correlated'), 0);
  same('P2 family max (hyp vs 03)', num(p2.details.maxD_family_primaries, 'P2'), sNum('03_mc_deficit', 'maxD_family_primaries'), 0);
  if (bool(p1.details.p1Holds, 'P1 p1Holds') !== sBool('02_ranking_robustness', 'p1Holds')) fail('P1 verdict differs from 02');
  const vOf = (h: Json): Verdict => {
    const v = str(h.verdict, `${h.id}.verdict`);
    if (v !== 'confirmed' && v !== 'falsified' && v !== 'no-data') fail(`unknown verdict ${v}`);
    return v;
  };
  const hypRows: Fig10Row[] = [
    {
      id: 'H0',
      claim: 'Замечена после расчёта: D/D_{изм} < H/H_{изм} < 1 < ⟨Q⟩/⟨Q⟩_{изм} для MSL/RAD',
      result: str(h0.value, 'H0.value'),
      verdict: vOf(h0),
      verdictRu: str(h0.verdictRu, 'H0'),
      // not a prediction: its verdict is drawn in a neutral colour, never the green of a confirmed prediction
      posthoc: bool(h0.posthoc, 'H0.posthoc'),
      note: 'апостериорная, не прогноз',
      prereg: '—',
    },
    {
      id: 'П1',
      claim: 'Порядок H₂ < CH₄ < ПЭ < вода < Al сохраняется не менее чем в 95 % выборок при t = 5–40 г/см²',
      result: `мин. ${ru(num(p1.details.minPreservedFraction_independent, 'P1'), 3)} (t = ${p1.details.worstT_independent} г/см², ПЭ/вода) < 0,95`,
      verdict: vOf(p1),
      verdictRu: str(p1.verdictRu, 'P1'),
      prereg: short(str(p1.preregCommit, 'P1 prereg')),
    },
    {
      id: 'П2',
      claim: 'Ни одна выборка МК (2 × 4000) и ни один из 20 расчётов семейства толщин не даёт D\u00a0≥\u00a00,458\u00a0мГр/сут',
      result: `макс. D: ${ru(Math.max(num(p2.details.maxD_mc_correlated, 'P2'), num(p2.details.maxD_mc_independent, 'P2')), 3)} (МК), ${ru(Math.max(num(p2.details.maxD_family_primaries, 'P2'), num(p2.details.maxD_family_fragmentation, 'P2')), 3)} (толщины)`,
      verdict: vOf(p2),
      verdictRu: str(p2.verdictRu, 'P2'),
      // P2 tests only that inputs and geometry do not close the gap; the secondaries are not computed
      note: 'вклад вторичных частиц не рассчитан',
      prereg: short(str(p2.preregCommit, 'P2 prereg')),
    },
    {
      id: 'П3',
      claim: 'На втором измерении: D_{мод}/D_{изм} ∈ [0,50; 0,70] и ⟨Q⟩_{мод}/⟨Q⟩_{изм} > 1',
      result: 'второго измерения пока нет',
      verdict: vOf(p3),
      verdictRu: str(p3.verdictRu, 'P3'),
      prereg: short(str(p3.preregCommit, 'P3 prereg')),
    },
  ];
  // per-analysis predictions (preregs 01, 04–07): verdicts from the committed summaries
  const pc = (id: string): string => short(str(readJson(fR(id)).preregCommit, `${id} preregCommit`));
  const slopesNeg = sBool('01_pstar_stats', 'slopeNegativeAll') && MAT_ORDER.every((m) => sNum('01_pstar_stats', `${m}_slopeHi`) < 0);
  const slopes = MAT_ORDER.map((m) => sNum('01_pstar_stats', `${m}_slope`));
  const sumC = sNum('04_sobol', 'correlated_H_sumS');
  const sumI = sNum('04_sobol', 'independent_H_sumS');
  const sobolMain = sBool('04_sobol', 'predictionNotFalsified');
  const sobolAll = sBool('04_sobol', 'predictionAllPartsHold');
  const rep = sBool('05_repeatability', 'allChecksHold');
  const res06 = sBool('06_deficit_budget', 'residualHolds');
  const curve = sNum('07_perf_bench', 'curve_median_ms');
  const under1s = sBool('07_perf_bench', 'curveUnder1s');
  preregSays('prereg/07_perf_bench.md', 'медиана времени кривой < 1 с');
  if (under1s !== curve < 1000) fail('07: curveUnder1s disagrees with curve_median_ms');
  const anaRows: Fig10Row[] = [
    {
      id: '01',
      claim: 'PSTAR: отклонение δ убывает с энергией: наклон b < 0 у всех 5 материалов, 95 % ДИ < 0',
      result: `b от ${ru(Math.min(...slopes), 2)} до ${ru(Math.max(...slopes), 3)}; ДИ < 0 у всех`,
      verdict: (slopesNeg ? 'confirmed' : 'falsified') as Verdict,
      verdictRu: slopesNeg ? 'подтверждён' : 'опровергнут',
      prereg: pc('01_pstar_stats'),
    },
    {
      id: '04',
      claim: 'Индексы Соболя: для H главный вход — поток (S_{T} > 0,7), второй — S ткани; ΣS_{i} = 1,0 ± 0,1',
      result: `S_{T} потока ${ru(sNum('04_sobol', 'correlated_H_ST_flux'), 2)} и ${ru(sNum('04_sobol', 'independent_H_ST_flux'), 2)}; ΣS_{i} ${ru(sumC, 3)} (коррел.), ${ru(sumI, 3)} (незав.), точечные оценки`,
      verdict: (sobolMain ? (sobolAll ? 'confirmed' : 'partial') : 'falsified') as Verdict,
      verdictRu: sobolMain ? (sobolAll ? 'подтверждён' : 'не опровергнут') : 'опровергнут',
      unmet: sobolMain && !sobolAll ? 'часть ΣS_{i} не выполнена' : undefined,
      prereg: pc('04_sobol'),
    },
    {
      id: '05',
      claim: 'Повторяемость: воспроизведение, seed, N и сетка: 4 проверки с заданными допусками',
      result: `${rep ? 'все 4 выполнены' : 'не все выполнены'}; разброс медианы H по seed ${pct(sNum('05_repeatability', 'medianH_relSpreadPct'), 2)}`,
      verdict: (rep ? 'confirmed' : 'falsified') as Verdict,
      verdictRu: rep ? 'подтверждён' : 'опровергнут',
      prereg: pc('05_repeatability'),
    },
    {
      id: '06',
      claim: 'Бюджет дефицита: остаток дефицита D после нейтронов, входов и геометрии > 50 %',
      result: `${pct(100 * sNum('06_deficit_budget', 'residualShareOfDeficit'), 1)}; при D_{изм} − 1σ: ${pct(100 * sNum('06_deficit_budget', 'variantMeasuredMinus1Sigma_residualShareOfDeficit'), 1)}. Множитель «кремний → вода» ${ru(SI_WATER.used, 2)}`,
      verdict: (res06 ? 'confirmed' : 'falsified') as Verdict,
      verdictRu: res06 ? 'подтверждён' : 'опровергнут',
      prereg: pc('06_deficit_budget'),
    },
    {
      id: '07',
      claim: 'Скорость: медиана времени кривой H(t) (как График 1 сайта) < 1 с',
      result: `${ru(curve / 1000, 2)} с (IQR ${ru(sNum('07_perf_bench', 'curve_iqr_ms') / 1000, 3)} с; ${cpuRu(str(summaryOf('07_perf_bench').cpu, 'cpu'))})`,
      verdict: (under1s ? 'confirmed' : 'falsified') as Verdict,
      verdictRu: under1s ? 'подтверждён' : 'опровергнут',
      prereg: pc('07_perf_bench'),
    },
  ];
  return { hypRows, anaRows };
}
type Fig10 = ReturnType<typeof fig10Data>;
const VERDICT_COLOR: Record<Verdict, string> = { confirmed: PALETTE.ok, falsified: ROLE_COLOR.warning, 'no-data': PALETTE.dim, partial: PALETTE.ok };
function drawFig10(ctx: Ctx, d: Fig10, top: number): number {
  const cols = [
    { h: '', w: 320 },
    { h: 'Прогноз', w: 1650 },
    { h: 'Результат', w: 1550 },
    { h: 'Вердикт', w: 860 },
    { h: 'Пререг', w: 0 },
  ];
  cols[4]!.w = Math.max(0, W - 2 * M - cols.slice(0, 4).reduce((a, c) => a + c.w, 0));
  const xs: number[] = [];
  cols.reduce((x, c) => (xs.push(x), x + c.w), M);
  const pad = 40;
  const lh = 132;
  let y = top;
  const header = (title: string): void => {
    rect(ctx, M, y, W - 2 * M, 200, PALETTE.bg);
    text(ctx, title, M + pad, y + 135, { size: SZ.panel, weight: 700, color: PALETTE.ink, maxW: W - 2 * M - 2 * pad });
    y += 200;
    cols.forEach((c, i) => c.h && text(ctx, c.h, xs[i]! + pad, y + 110, { size: SZ.label, weight: 700, color: PALETTE.body }));
    y += 160;
    line(ctx, M, y, W - M, y, PALETTE.dim, 5);
  };
  const row = (r: Fig10Row): void => {
    // each cell is a list of segments with their own colour and weight; the verdict cell holds the
    // verdict (green / red / grey; neutral for a post-hoc observation), then an unmet part (red)
    // and a neutral note
    interface Part { s: string; color: string; weight: number | 'normal' }
    const plain = (s: string, color: string = PALETTE.text): Part[] => [{ s, color, weight: 'normal' }];
    const verdict: Part[] = [{ s: r.verdictRu, color: r.posthoc ? PALETTE.ink : VERDICT_COLOR[r.verdict], weight: 700 }];
    if (r.unmet) verdict.push({ s: r.unmet, color: ROLE_COLOR.warning, weight: 700 });
    if (r.note) verdict.push({ s: r.note, color: PALETTE.dim, weight: 'normal' });
    const cells: Part[][] = [[{ s: r.id, color: PALETTE.ink, weight: 700 }], plain(r.claim), plain(r.result), verdict, plain(r.prereg)];
    const kinds: FontKind[] = ['ui', 'ui', 'ui', 'ui', 'mono'];
    const wrapped = cells.map((parts, i) =>
      parts.flatMap((pt) => wrap(ctx, pt.s, cols[i]!.w - 2 * pad, { size: i === 0 ? SZ.label : SZ.small, kind: kinds[i], weight: pt.weight }).map((l) => ({ l, pt }))),
    );
    const h = Math.max(...wrapped.map((l) => l.length)) * lh + 2 * pad + 20;
    wrapped.forEach((ls, i) =>
      ls.forEach(({ l, pt }, k) =>
        text(ctx, l, xs[i]! + pad, y + pad + 100 + k * lh, { size: i === 0 ? SZ.label : SZ.small, kind: kinds[i], weight: pt.weight, color: pt.color }),
      ),
    );
    y += h;
    line(ctx, M, y, W - M, y, PALETTE.grid, 4);
  };
  const block = (r: Fig10Row): void => {
    const x = M + pad;
    const wd = W - 2 * M - 2 * pad;
    let yy = y + pad + 110;
    const idW = text(ctx, r.id, x, yy, { size: SZ.panel, weight: 700, color: PALETTE.ink });
    const vx = x + idW + 50;
    const vparts = [
      { s: r.verdictRu, color: r.posthoc ? PALETTE.ink : VERDICT_COLOR[r.verdict], weight: 700 as const },
      ...(r.unmet ? [{ s: r.unmet, color: ROLE_COLOR.warning, weight: 700 as const }] : []),
      ...(r.note ? [{ s: r.note, color: PALETTE.dim, weight: 'normal' as const }] : []),
    ];
    vparts.forEach((pt, k) => {
      yy = para(ctx, pt.s, k === 0 ? vx : x, yy, k === 0 ? wd - (vx - x) : wd, lh, { size: SZ.label, weight: pt.weight, color: pt.color }) + (k === 0 ? 10 : 0);
    });
    yy = para(ctx, `Прогноз: ${r.claim}`, x, yy + 20, wd, lh, { size: SZ.small, color: PALETTE.text });
    yy = para(ctx, `Результат: ${r.result}`, x, yy + 20, wd, lh, { size: SZ.small, color: PALETTE.text });
    yy = para(ctx, `Пререг: ${r.prereg}`, x, yy + 20, wd, lh, { size: SZ.small, color: PALETTE.dim });
    y = yy - lh + pad + 60;
    line(ctx, M, y, W - M, y, PALETTE.grid, 4);
  };
  if (PRINT) {
    const head = (title: string): void => {
      const tl = wrap(ctx, title, W - 2 * M - 2 * pad, { size: SZ.panel, weight: 700 });
      const hh = 70 + tl.length * 150;
      rect(ctx, M, y, W - 2 * M, hh, PALETTE.bg);
      titleLines(ctx, title, M + pad, y + 135, W - 2 * M - 2 * pad, SZ.panel, 150);
      y += hh;
      line(ctx, M, y, W - M, y, PALETTE.dim, 5);
    };
    head('Гипотезы работы (evidence/daryn/hypotheses.json)');
    d.hypRows.forEach(block);
    y += 120;
    head('Прогнозы отдельных анализов (пререги 01, 04–07)');
    d.anaRows.forEach(block);
    return y;
  }
  header('Гипотезы работы (evidence/daryn/hypotheses.json)');
  d.hypRows.forEach(row);
  y += 120;
  header('Прогнозы отдельных анализов (пререги 01, 04–07)');
  d.anaRows.forEach(row);
  return y;
}

// ───────────────────────────── the ten figures ─────────────────────────────

const SRC = {
  p1: (keys: string): Source => ({ file: F_P1, keys }),
  r: (id: string, keys: string): Source => ({ file: fR(id), keys }),
};
export const FIGURES = [
  {
    n: 1,
    name: 'model',
    title: 'Рис. 1. Схема модели',
    caption: () =>
      'Спектр ГКЛ по группам заряда проходит слой защиты по прямой (одномерно, с непрерывной потерей энергии) и даёт дозу в тонкой водной мишени; вторичные частицы не переносятся. Поглощённая доза модели ниже измеренной (Рис. 4); по методу исключения (Рис. 8) оставшийся дефицит совместим с вкладом непереносимых вторичных частиц, но сам этот вклад здесь не рассчитан.',
    sources: [
      { file: 'src/dose/shieldedDose.ts', keys: 'computeShieldedDose (схема, без чисел)' },
      { file: 'src/dose/fragmentedDose.ts', keys: 'режим с фрагментацией' },
      { file: 'src/dose/doseModel.ts', keys: 'E_LO_MEV, E_HI_MEV' },
    ],
    data: fig01Data,
    draw: drawFig01,
  } satisfies FigureSpec<Fig01>,
  {
    n: 2,
    name: 'gcr_spectrum',
    title: 'Рис. 2. Спектр ГКЛ и вклад групп ядер в эквивалентную дозу',
    unstored: (d: Fig02) =>
      `кривые потока на панели а (\`differentialFluxMatthia(Z, E, W)\` при W = 0 и W = ${ru(d.Wmsl, 2)}) и доли групп Z в H при W = ${ru(d.Wmsl, 2)} (панель б: ${d.groups.map((g, i) => `${g} ${pct(d.sharesM[i]!, 1)}`).join(', ')}) — \`computeFreeSpaceDose(W_CRUISE_2012)\`; доли при W = 0 сверены с замороженным \`${F_P1}\``,
    caption: (d: Fig02) =>
      `Поток ядер ГКЛ при солнечном минимуме (W = 0) и в период перелёта MSL (W = ${ru(d.Wmsl, 2)}) и доли групп Z в H в свободном пространстве: ядра Z 9–28 дают ${pct(d.shares0[4]!, 1)} H при W = 0, хотя их поток на порядки ниже протонного (а).`,
    site: 'График 3 (спектр без защиты, вклад в H по энергии)',
    sources: [
      SRC.p1('W.headline; freeSpace.W0.perSpecies, freeSpace.W0.H; speciesShares_W0_pct (пересчёт computeFreeSpaceDose(0) сверен)'),
      { file: 'data/gcr/matthia2013.ts', keys: `differentialFluxMatthia(Z, E, W); доли при W = 47,50 — computeFreeSpaceDose(W_CRUISE_2012), в JSON не хранятся` },
    ],
    data: fig02Data,
    draw: drawFig02,
  } satisfies FigureSpec<Fig02>,
  {
    n: 3,
    name: 'pstar_residuals',
    title: 'Рис. 3. Отклонение тормозной способности от NIST PSTAR',
    caption: (d: Fig03) =>
      `Отклонение δ(E) для пяти материалов на 10 выбранных энергиях: в рабочей области 10–1000 МэВ |δ| не больше ${pct(d.maxGe10, 3)}, при 1–1000 МэВ — до ${pct(d.maxAll, 3)} (${MAT_RU[d.maxAllMat]}, ${ru(d.maxAllE, 0)} МэВ). Штриховая линия — заранее заявленная линейная регрессия δ по ln E; точки на прямой не лежат, линия показывает только знак наклона: у всех материалов δ убывает с энергией.`,
    sources: [
      SRC.r('01_pstar_stats', 'tables.points; summary.maxAbsPct_ge10, maxAbsPct_all, <mat>_slope, <mat>_intercept, <mat>_slopeHi, slopeNegativeAll'),
      SRC.p1('pstar[].dev_pct, nistSummary.maxSolidPct, maxAllPct (сверка)'),
    ],
    data: fig03Data,
    draw: drawFig03,
  } satisfies FigureSpec<Fig03>,
  {
    n: 4,
    name: 'rad_comparison',
    title: 'Рис. 4. Модель и измерения MSL/RAD на перелёте к Марсу',
    caption: (d: Fig04) =>
      `Модель занижает D (отношение ${ru(d.q[0]!.ratio, 2)}) и H (${ru(d.q[1]!.ratio, 2)}) и завышает ⟨Q⟩ (${ru(d.q[2]!.ratio, 2)}); неточность входов не объясняет разрыв по D — верхняя граница полосы 95 % (${ru(Math.max(...d.q[0]!.mc.map((m) => m.p97_5)), 3)}) ниже измеренных ${ru(d.q[0]!.measured, 3)} мГр/сут, а измеренная H лежит у верхнего края полосы 95 %.`,
    sources: [
      SRC.p1('rad.model.{D,H,Q,W,shielding}, rad.measured, rad.ratioD/ratioH/ratioQ, radMeasured.*_sigma'),
      { file: F_UQ, keys: 'scenarios.{correlated,independent}.{D,H,Q}.{p2_5,p16,median,p84,p97_5}; config.n, config.seed' },
      { file: F_HYP, keys: 'H0.details (сверка отношений)' },
    ],
    data: fig04Data,
    draw: drawFig04,
  } satisfies FigureSpec<Fig04>,
  {
    n: 5,
    name: 'mc_histograms',
    title: 'Рис. 5. Неточность входов: распределения D и H (Монте-Карло)',
    unstored: (d: Fig05) =>
      `доля выборок с H ≥ ${ru(d.measuredH, 2)} мЗв/сут (панель б): ${d.scen.map((s) => `${pct(100 * s.fracH_ge, 1)} (${SCEN_STYLE[s.scen].ru})`).join(', ')} — по выборкам H, пересчитанным \`runMonteCarlo(buildRadMcConfig(seed, n))\` с seed и n из 03 (их D сверены с 03 точно), из ${ru(d.n, 0)} в каждом сценарии; в results.json 03 хранятся только величины по D`,
    caption: (d: Fig05) =>
      `${ru(d.n, 0)} выборок входов в каждом из двух сценариев потока (seed ${d.seed}): самая большая D — ${ru(Math.max(...d.scen.map((s) => s.maxD)), 3)} мГр/сут, ни одна выборка не достигает измеренных ${ru(d.measuredD, 3)}.`,
    sources: [
      SRC.r('03_mc_deficit', 'summary.seed, n, maxD_mc_*, p95D_mc_*, medianD_mc_*, nAtOrAboveMeasured_mc_*, centralD, measuredD (выборки пересчитаны тем же кодом и seed, совпадение точное)'),
      SRC.p1('rad.measured.H, radMeasured.doseEquivalent_sigma, rad.model.H'),
    ],
    data: fig05Data,
    draw: drawFig05,
  } satisfies FigureSpec<Fig05>,
  {
    n: 6,
    name: 'sobol',
    title: 'Рис. 6. Чувствительность H к входам: индексы Соболя',
    caption: (d: Fig06) =>
      `Главный вход для H в обоих сценариях — поток ГКЛ (полный индекс ${ru(d.scen[0]!.idx[0]!.ST, 2)} и ${ru(d.scen[1]!.idx[0]!.ST, 2)}), второй — S ткани, как предсказано. Сумма индексов первого порядка — точечная оценка: ${ru(d.scen[0]!.sumS, 3)} при коррелированном потоке (${d.scen[0]!.sumInBand ? 'внутри' : 'вне'} 1,0 ± 0,1) и ${ru(d.scen[1]!.sumS, 3)} при независимом (${d.scen[1]!.sumInBand ? 'внутри' : 'вне'})${d.predictionAllPartsHold ? '' : ', эта часть прогноза не выполнена'}. Сами индексы первого порядка известны грубо: 95 % ДИ у потока ${ru(d.scen[0]!.idx[0]!.S_lo, 2)}–${ru(d.scen[0]!.idx[0]!.S_hi, 2)} и ${ru(d.scen[1]!.idx[0]!.S_lo, 2)}–${ru(d.scen[1]!.idx[0]!.S_hi, 2)} (N = ${ru(d.N, 0)}, бутстреп ${ru(d.nBoot, 0)}).`,
    sources: [SRC.r('04_sobol', 'tables.indices (output = H); summary.<scen>_H_S_*, <scen>_H_ST_*, <scen>_H_sumS, predictionNotFalsified, predictionAllPartsHold, N, nBoot'), { file: 'prereg/04_sobol.md', keys: 'прогноз 1,0 ± 0,1 и S_T > 0,7' }],
    data: fig06Data,
    draw: drawFig06,
  } satisfies FigureSpec<Fig06>,
  {
    n: 7,
    name: 'thickness_family',
    title: 'Рис. 7. Неравномерная защита: семейство толщин',
    caption: (d: Fig07) =>
      `Десять распределений толщины по телесному углу в двух режимах против равномерных 16\u00a0г/см²: самая большая D — ${ru(Math.max(...d.modes.flatMap((m) => m.members.map((x) => x.D))), 3)} мГр/сут, ни одно (${d.nAbove} из 20) не достигает измеренных ${ru(d.measuredD, 3)}.`,
    sources: [
      SRC.r('03_mc_deficit', 'tables.family; summary.maxD_family_*, uniform16D_primaries, nFamilyAtOrAboveMeasured, familyW'),
      { file: F_SHELL, keys: 'modes.{primaries,fragmentation}.members[].{f,tL,D,H}, uniform16, measured' },
    ],
    data: fig07Data,
    draw: drawFig07,
  } satisfies FigureSpec<Fig07>,
  {
    n: 8,
    name: 'deficit_waterfall',
    title: 'Рис. 8. Бюджет дефицита поглощённой дозы',
    unstored: (d: Fig08) =>
      `доля остатка при других множителях «кремний → вода» (${[1.21, 1.24, 1.3, 1.33, 1.45].map((f) => `${ru(f, 2)}: ${pct(100 * residualShareAt(d, f), 1)}`).join(', ')}) — пересчёт ступеней 06 при D = ${ru(d.measured, 3)} × множитель / ${ru(SI_WATER.used, 2)}; источники множителей — \`evidence/free_space_check_2026-12/RESULTS.md\`, раздел F`,
    caption: (d: Fig08) =>
      `Нейтроны, неточность входов и геометрия вместе закрывают ${pct(100 * (1 - d.residualShare), 1)} дефицита ${ru(d.deficit, 3)} мГр/сут; остаток ${pct(100 * d.residualShare, 1)} они не объясняют — по методу исключения он совместим с вкладом непереносимых вторичных частиц (сам вклад не рассчитан). Все доли относятся к опубликованной D в воде, то есть к множителю «кремний → вода» ${ru(SI_WATER.used, 2)}, который принят для RAD. Проверка чувствительности: с множителями других работ, от ${ru(SI_WATER.lo, 2)} до ${ru(SI_WATER.hi, 2)} (другие детекторы, поля излучения и условия), остаток составляет ${ru(100 * residualShareAt(d, SI_WATER.lo), 0)}–${pct(100 * residualShareAt(d, SI_WATER.hi), 0)} своего дефицита; это не доверительный интервал. Если взять измеренную D минус 1σ (${ru(d.variantMinus1.target, 3)}), остаток ${ru(d.variantMinus1.residual, 3)} (${pct(100 * d.variantMinus1.share, 1)}), с измеренным вкладом нейтронов ${ru(d.neutronMeasured, 4)} — ${ru(d.variantNeutron.residual, 3)} (${pct(100 * d.variantNeutron.share, 1)}).`,
    sources: [
      SRC.r('06_deficit_budget', 'tables.waterfall; summary.deficit, residualShareOfDeficit, variantMeasuredMinus1Sigma_*, variantNeutronMeasured_*, neutronMeasured, measuredSigma'),
      SRC.r('03_mc_deficit', 'p95D_mc_correlated, maxD_family_primaries, uniform16D_primaries (сверка ступеней)'),
    ],
    data: fig08Data,
    draw: drawFig08,
  } satisfies FigureSpec<Fig08>,
  {
    n: 9,
    name: 'shielding_curves',
    title: 'Рис. 9. Эквивалентная доза за защитой и проверка П1',
    caption: (d: Fig09) =>
      `При равной толщине лёгкие материалы защищают лучше (а), но при независимой неточности S защиты порядок H₂ < CH₄ < ПЭ < вода < Al сохраняется лишь в ${ru(100 * d.p1.lo, 1)}–${pct(100 * d.p1.hi, 1)} из ${ru(d.p1.n, 0)} выборок, ниже порога ${pct(100 * d.p1.threshold, 0)}: П1 опровергнута; чаще всего меняются местами полиэтилен и вода (б); ${d.p1.scenarioNote}.`,
    site: 'График 1 (доза от толщины, при выбранном W)',
    sources: [
      SRC.p1('sweep[].{material,t,H_prim,H_frag} (W = 0); unc.total'),
      SRC.r('02_ranking_robustness', 'tables.preserved, tables.pairFlips (polyethylene<water); summary.minPreservedFraction_independent, threshold, p1Holds, n'),
    ],
    data: fig09Data,
    draw: drawFig09,
  } satisfies FigureSpec<Fig09>,
  {
    n: 10,
    name: 'hypotheses',
    title: 'Рис. 10. Гипотезы, прогнозы и вердикты',
    caption: () =>
      'Прогнозы П1–П3 и анализов 01, 04–07 закоммичены до расчёта (коммит пререга — в правом столбце), H0 замечена после расчёта и прогнозом не считается (её вердикт — нейтральным цветом); вердикты взяты из закоммиченных результатов без правки, включая опровергнутые П1 и прогноз 07 и невыполненную часть прогноза 04. «Подтверждена» у П2 значит только, что неточность входов и геометрия разрыв по D не закрывают; вклад вторичных частиц не рассчитан, и это не доказательство его величины.',
    sources: [
      { file: F_HYP, keys: 'H0, P1, P2, P3: value, verdict, verdictRu, preregCommit, details' },
      { file: 'evidence/daryn/01…07/results.json', keys: 'preregCommit; 01 slopeNegativeAll, <mat>_slope(Hi); 04 predictionNotFalsified, predictionAllPartsHold, <scen>_H_sumS; 05 allChecksHold; 06 residualHolds; 07 curve_median_ms, curveUnder1s' },
    ],
    data: fig10Data,
    draw: drawFig10,
  } satisfies FigureSpec<Fig10>,
] as const;

/** Pure data step of figure n (1…10): reads committed files, recomputes and checks; no drawing. */
export function figureData(n: number): unknown {
  const f = FIGURES.find((x) => x.n === n);
  if (!f) fail(`no figure ${n}`);
  return f.data();
}

// ───────────────────────────── rendering ─────────────────────────────

const titleBase = (): number => M + 150;
const bodyTop = (): number => M + 330;
const CAP_LH = 152;
const SRC_LH = 136;

function captionText<D>(f: FigureSpec<D>, d: D): string {
  return f.caption(d) + (f.site ? ` На сайте — ${f.site}.` : '');
}
function sourceText<D>(f: FigureSpec<D>): string {
  return `Источник: ${f.sources.map((s) => `${s.file} (${s.keys})`).join('; ')}. Команда: ${COMMAND}.`;
}
function drawFigure<D>(ctx: Ctx, f: FigureSpec<D>, d: D, height: number): number {
  rect(ctx, 0, 0, W, height, PALETTE.panel);
  text(ctx, f.title, M, titleBase(), { kind: 'serif', size: SZ.title, weight: 700, color: PALETTE.ink, maxW: W - 2 * M });
  const bottom = f.draw(ctx, d, bodyTop());
  let y = bottom + 120;
  line(ctx, M, y, W - M, y, PALETTE.edge, 4);
  y += 170;
  y = para(ctx, captionText(f, d), M, y, W - 2 * M, CAP_LH, { size: SZ.caption, color: PALETTE.text });
  y += 50;
  y = para(ctx, sourceText(f), M, y, W - 2 * M, SRC_LH, { size: SZ.source, color: PALETTE.dim, literal: true });
  return y - SRC_LH + 40 + M;
}

/** PNG with a pHYs chunk (pixels per metre) so print software reads 300 dpi. */
function withDpi(png: Buffer, dpi: number): Buffer {
  const sig = 8;
  const ihdrEnd = sig + 8 + 13 + 4;
  if (png.toString('latin1', 12, 16) !== 'IHDR') fail('not a PNG');
  if (png.indexOf(Buffer.from('pHYs', 'latin1')) !== -1) fail('PNG already has pHYs');
  const ppm = Math.round(dpi / 0.0254);
  const data = Buffer.alloc(9);
  data.writeUInt32BE(ppm, 0);
  data.writeUInt32BE(ppm, 4);
  data.writeUInt8(1, 8); // unit: metre
  const type = Buffer.from('pHYs', 'latin1');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(9, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(Buffer.concat([type, data])) >>> 0, 0);
  return Buffer.concat([png.subarray(0, ihdrEnd), len, type, data, crc, png.subarray(ihdrEnd)]);
}

const xmlEsc = (x: string): string => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/**
 * Skia's SVG with every glyph already a path (SvgExportFlag.ConvertTextToPaths: printing does not
 * depend on fonts; the binding takes one flag, so paths stay absolute and their coordinates are
 * rounded to 0,1 px here). Add a viewBox, role="img", an accessible <title> (number and title) and <desc>
 * (the caption), and renumber clip-path ids from 1 in each file: Skia numbers them per process,
 * so a partial run (`npm run figures:stand 9`) would otherwise write different bytes.
 */
export function finishSvg(svg: string, width: number, height: number, title: string, desc: string, idPrefix = 'fig'): string {
  if (/<text\b/.test(svg)) fail('SVG still has <text> elements: text must be converted to paths');
  const ids = new Map<string, string>();
  for (const m of svg.matchAll(/\bid="([^"]+)"/g)) if (!ids.has(m[1]!)) ids.set(m[1]!, `${idPrefix}-clip${ids.size + 1}`);
  let out = svg.replace(/\bid="([^"]+)"/g, (_, id: string) => `id="${ids.get(id)!}"`).replace(/url\(#([^)]+)\)/g, (_m, id: string) => {
    if (!ids.has(id)) fail(`SVG references an unknown id #${id}`);
    return `url(#${ids.get(id)!})`;
  });
  // glyph outlines make the file large; 0,1 px (0,008 mm at 300 dpi) is far below what print resolves
  const r1 = (v: string): string => {
    const t = (Math.round(Number(v) * 10) / 10).toFixed(1).replace(/\.0$/, '');
    return t === '-0' ? '0' : t;
  };
  out = out.replace(/\b(d|transform)="([^"]*)"/g, (_m, attr: string, val: string) => `${attr}="${val.replace(/-?\d+\.\d+/g, r1)}"`);
  out = out.replace(/<svg ([^>]*?)width="(\d+)" height="(\d+)"/, (_m, pre: string) => `<svg ${pre}width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="${idPrefix}-title ${idPrefix}-desc"`);
  return out.replace(/(<svg [^>]*>)/, `$1\n<title id="${idPrefix}-title">${xmlEsc(title)}</title>\n<desc id="${idPrefix}-desc">${xmlEsc(desc)}</desc>`);
}

// ───────────────────────────── print set (figures/stand_print/) ─────────────────────────────

/**
 * Print set: every figure at the width of its column on the 135 × 125 cm stand
 * (rknp/stand_layout_135x125.md), 300 dpi, with the same pixel sizes as the 45 cm set — so on paper
 * labels are ≥ 24 pt (100 px; subscripts too: SUB_MIN_PX = 100) and titles ≥ 36 pt (165 px = 39,6 pt).
 * The caption is not printed under the figure (the stand's own text carries it); a short source line
 * is. Same data step and the same checks as the 45 cm set: nothing here computes a new number.
 */
export const PRINT_WIDTH_CM: Record<number, number> = { 1: 38, 2: 38, 3: 38, 4: 29.5, 5: 29.5, 6: 29.5, 7: 29.5, 8: 29.5, 9: 29, 10: 29 };
const PRINT_DIR = path.join(REPO_ROOT, 'figures', 'stand_print');
const PRINT_COMMAND = 'npm run figures:stand-print';
const cmToPx = (cm: number): number => Math.round((cm / 2.54) * DPI);

function printSourceText<D>(f: FigureSpec<D>): string {
  return `Источник: ${[...new Set(f.sources.map((s) => s.file))].join('; ')}. Ключи и подпись — figures/stand/INDEX.md. Команда: ${PRINT_COMMAND}.`;
}
function drawFigurePrint<D>(ctx: Ctx, f: FigureSpec<D>, d: D, height: number): number {
  rect(ctx, 0, 0, W, height, PALETTE.panel);
  const last = titleLines(ctx, f.title, M, M + 150, W - 2 * M, SZ.title, 195);
  const bottom = f.draw(ctx, d, last + 180);
  let y = bottom + 100;
  line(ctx, M, y, W - M, y, PALETTE.edge, 4);
  y += 150;
  y = para(ctx, printSourceText(f), M, y, W - 2 * M, SRC_LH, { size: SZ.source, color: PALETTE.dim, literal: true });
  return y - SRC_LH + 40 + M;
}

interface PrintedFigure { n: number; file: string; widthCm: number; widthPx: number; height: number; heightCm: number }
function renderPrintFigure(f: (typeof FIGURES)[number]): PrintedFigure {
  const spec = f as unknown as FigureSpec<unknown>;
  const d = spec.data();
  const probe = createCanvas(W, 10).getContext('2d');
  const height = Math.ceil(drawFigurePrint(probe, spec, d, 10));
  const stem = `fig${String(f.n).padStart(2, '0')}_${f.name}`;
  const png = createCanvas(W, height);
  drawFigurePrint(png.getContext('2d'), spec, d, height);
  fs.writeFileSync(path.join(PRINT_DIR, `${stem}.png`), withDpi(png.toBuffer('image/png'), DPI));
  // vector PDF, page = the printed size (1 px = 72/300 pt); text stays text with embedded fonts
  const pdf = new PDFDocument({ title: f.title, creator: PRINT_COMMAND, producer: 'DOSEFIELD standFigures.ts' });
  const pctx = pdf.beginPage((W * 72) / DPI, (height * 72) / DPI);
  pctx.scale(72 / DPI, 72 / DPI);
  drawFigurePrint(pctx as unknown as Ctx, spec, d, height); // the PDF context draws the same 2-D API
  pdf.endPage();
  fs.writeFileSync(path.join(PRINT_DIR, `${stem}.pdf`), pdf.close());
  return { n: f.n, file: stem, widthCm: PRINT_WIDTH_CM[f.n]!, widthPx: W, height, heightCm: (height / DPI) * 2.54 };
}

/** Renders figures/stand_print/: PNG + PDF per figure and INDEX.md with the printed sizes. */
export function renderPrintSet(only: number[] = []): PrintedFigure[] {
  const saved = { W, M, SUB_MIN_PX };
  fs.mkdirSync(PRINT_DIR, { recursive: true });
  const out: PrintedFigure[] = [];
  try {
    PRINT = true;
    M = 120;
    SUB_MIN_PX = MIN_TEXT_PX;
    for (const f of FIGURES) {
      if (only.length && !only.includes(f.n)) continue;
      W = cmToPx(PRINT_WIDTH_CM[f.n] ?? fail(`no print width for Рис. ${f.n}`));
      out.push(renderPrintFigure(f));
    }
  } finally {
    PRINT = false;
    ({ W, M, SUB_MIN_PX } = saved);
  }
  return out;
}

function printIndexMarkdown(rendered: PrintedFigure[]): string {
  const cm = (x: number): string => ru(x, 1);
  return [
    '# Рисунки стенда для печати (135 × 125 см)',
    '',
    `Сформировано командой \`${PRINT_COMMAND}\` (\`src/report/standFigures.ts\`, \`renderPrintSet\`). Не править вручную.`,
    '',
    'Каждый рисунок нарисован сразу под ширину своей колонки из `rknp/stand_layout_135x125.md`, 300 dpi.',
    `Печатать **в 100 % масштаба** (без подгонки): тогда весь текст не меньше ${MIN_TEXT_PX} px = 24 pt (нижние`,
    `индексы тоже), заголовки рисунков — ${SZ.title} px = ${ru((SZ.title * 72) / DPI, 1)} pt. PNG содержит блок pHYs (300 dpi);`,
    'PDF векторный, размер страницы равен размеру рисунка на стенде.',
    '',
    'Числа — те же, что в `figures/stand/` (тот же шаг данных и те же сверки с закоммиченными файлами);',
    'подписи под рисунками на печатной версии не повторяются, их полный текст и ключи источников — в',
    '`figures/stand/INDEX.md`.',
    '',
    '| № | файлы | ширина, см | высота, см | пиксели |',
    '|---|---|---|---|---|',
    ...rendered.map((r) => `| Рис. ${r.n} | \`${r.file}.png\`, \`${r.file}.pdf\` | ${cm(r.widthCm)} | ${cm(r.heightCm)} | ${r.widthPx} × ${r.height} |`),
    '',
  ].join('\n');
}

interface RenderedFigure { n: number; file: string; height: number; ms: number; caption: string; unstored?: string }
function renderFigure(f: (typeof FIGURES)[number], outDir = OUT_DIR): RenderedFigure {
  const t0 = performance.now();
  const spec = f as unknown as FigureSpec<unknown>;
  const d = spec.data();
  const probe = createCanvas(W, 10).getContext('2d');
  const height = Math.ceil(drawFigure(probe, spec, d, 10));
  const stem = `fig${String(f.n).padStart(2, '0')}_${f.name}`;
  const png = createCanvas(W, height);
  drawFigure(png.getContext('2d'), spec, d, height);
  fs.writeFileSync(path.join(outDir, `${stem}.png`), withDpi(png.toBuffer('image/png'), DPI));
  const svg = createCanvas(W, height, SvgExportFlag.ConvertTextToPaths);
  drawFigure(svg.getContext('2d'), spec, d, height);
  const caption = captionText(spec, d);
  fs.writeFileSync(path.join(outDir, `${stem}.svg`), finishSvg(svg.getContent().toString('utf8'), W, height, f.title, caption, stem));
  return { n: f.n, file: stem, height, ms: performance.now() - t0, caption, unstored: spec.unstored?.(d) };
}

function indexMarkdown(rendered: RenderedFigure[], fonts: Record<FontKind, string>): string {
  const rows = FIGURES.map((f) => {
    const r = rendered.find((x) => x.n === f.n)!;
    const md = (x: string): string => x.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\*/g, '\\*');
    const srcs = f.sources.map((s) => `\`${s.file}\` — ${md(s.keys)}`).join('<br>');
    const site = 'site' in f && f.site ? f.site : '—';
    return `| Рис. ${f.n} | ${f.title.replace(/^Рис\. \d+\. /, '')} | \`${r.file}.svg\`, \`${r.file}.png\` (${W} × ${r.height} px) | ${srcs} | ${site} |`;
  });
  return [
    '# Рисунки стенда',
    '',
    `Сформировано командой \`${COMMAND}\` (\`src/report/standFigures.ts\`). Не править вручную: файл`,
    'перезаписывается вместе с рисунками.',
    '',
    `Формат: ширина 45 см, PNG ${W} px при ${DPI} dpi (в PNG записан блок pHYs), SVG с текстом в кривых`,
    '(каждая буква — контур, печать от шрифтов не зависит; в SVG есть `<title>` — номер и название —',
    `и \`<desc>\` — подпись). Весь текст не меньше ${MIN_TEXT_PX} px = 24 pt при печати, кроме нижних индексов.`,
    'Цвета — `src/report/palette.ts` (кривые — `LINE_COLOR`, заливки — `MATERIAL_COLOR`). Шрифты этого',
    `запуска (ими нарисованы контуры букв): заголовки — ${fonts.serif}, подписи — ${fonts.ui}, хеши — ${fonts.mono}`,
    '(первые доступные из `FONT_STACK`; файлы TTF/OTF из `fonts/`, если папка есть, регистрируются первыми).',
    '',
    'Типографика: десятичная запятая, настоящий минус «−», диапазон через короткое тире с единицей один',
    'раз («82,7–85,5 %»). Нижние индексы (S<sub>T</sub>, S<sub>i</sub>, D<sub>изм</sub>, t<sub>L</sub>) рисуются настоящим индексом:',
    `кегль ${Math.round(SUB_SCALE * 100)} % строки, но не меньше ${SUB_MIN_PX} px = ${Math.round((SUB_MIN_PX * 72) / DPI)} pt, ниже базовой линии на ${ru(SUB_DROP, 1)} кегля строки;`,
    'знак «_» в рисованном тексте генератор не пропускает. Подписи под рисунками (они же в `figures.json`',
    'и на странице Evidence) обходятся без индексов: «полный индекс», «сумма индексов первого порядка»,',
    '«измеренная D». Исключение — строка «Источник»: пути файлов и ключи JSON в ней приведены буквально,',
    'со знаком «_». Модель процессора на Рис. 10 — как в `07_perf_bench` (без «(R)»), частота — «2,30 ГГц».',
    '',
    'Числа на рисунках берутся только из закоммиченных файлов. То, что генератор пересчитывает',
    'движком (свободное пространство при W = 0, выборки Монте-Карло 03), сверяется с сохранённым',
    'значением; при расхождении генератор останавливается и ничего не пишет. Числа на рисунках, которых',
    'нет ни в одном закоммиченном JSON (считаются при отрисовке):',
    '',
    ...FIGURES.flatMap((f) => {
      const r = rendered.find((x) => x.n === f.n)!;
      return r.unstored ? [`- Рис. ${f.n}: ${r.unstored.replace(/</g, '&lt;').replace(/>/g, '&gt;')}.`] : [];
    }),
    '',
    '| № | рисунок | файлы | источник чисел (файл — ключи) | на сайте |',
    '|---|---|---|---|---|',
    ...rows,
    '',
  ].join('\n');
}

function manifest(rendered: RenderedFigure[]): ManifestEntry[] {
  return FIGURES.map((f) => {
    const r = rendered.find((x) => x.n === f.n)!;
    return { n: f.n, file: r.file, title: f.title, caption: r.caption, width: W, height: r.height, sources: [...new Set(f.sources.map((s) => s.file))] };
  });
}

function registerFonts(): Record<FontKind, string> {
  const dir = path.join(REPO_ROOT, 'fonts');
  if (fs.existsSync(dir)) GlobalFonts.loadFontsFromDir(dir);
  const fams = GlobalFonts.families.map((f) => f.family);
  return { serif: firstAvailable('serif', fams), ui: firstAvailable('ui', fams), mono: firstAvailable('mono', fams) };
}

async function main(): Promise<void> {
  const t0 = performance.now();
  const fonts = registerFonts();
  console.log(`fonts: serif → ${fonts.serif}; ui → ${fonts.ui}; mono → ${fonts.mono}`);
  const args = process.argv.slice(2);
  const only = args.map(Number).filter((n) => n >= 1 && n <= 10);
  if (args.includes('--print')) {
    const printed = renderPrintSet(only);
    for (const r of printed) console.log(`${r.file}: ${r.widthPx} × ${r.height} px = ${r.widthCm} × ${r.heightCm.toFixed(1)} cm`);
    if (!only.length) fs.writeFileSync(path.join(PRINT_DIR, 'INDEX.md'), printIndexMarkdown(printed));
    console.log(`total ${((performance.now() - t0) / 1000).toFixed(1)} s → ${path.relative(REPO_ROOT, PRINT_DIR)}/`);
    return;
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const rendered: RenderedFigure[] = [];
  for (const f of FIGURES) {
    if (only.length && !only.includes(f.n)) continue;
    const r = renderFigure(f);
    rendered.push(r);
    console.log(`${r.file}: ${W} × ${r.height} px, ${(r.ms / 1000).toFixed(1)} s`);
  }
  if (!only.length) {
    fs.writeFileSync(path.join(OUT_DIR, 'INDEX.md'), indexMarkdown(rendered, fonts));
    fs.writeFileSync(path.join(OUT_DIR, 'figures.json'), `${JSON.stringify(manifest(rendered), null, 1)}\n`);
  }
  console.log(`total ${((performance.now() - t0) / 1000).toFixed(1)} s → ${path.relative(REPO_ROOT, OUT_DIR)}/`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}

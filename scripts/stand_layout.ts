/**
 * Full-size stand mock-up, 135 × 125 cm (rknp/stand_layout_135x125.md, version 2):
 *
 *   npm run stand:layout   → rknp/stand_135x125.pdf (1 page, 1350 × 1250 mm) and a small preview
 *                            rknp/stand_135x125_preview.png (2 px/mm)
 *
 * Banner (title plate, four numbers, two QR codes), column heads A–D, the six stand figures from
 * figures/stand_print/ at 100 % (placed at their printed size, never scaled), and the text places
 * under the figures. Everything the author must write is a yellow dashed plate «[АВТОР ПИШЕТ САМ]».
 * The four numbers are read from the frozen results (evidence/paper1_results_0130722.json), not
 * typed here. Run `npm run figures:stand-print` and `npm run stand:qr` first.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createCanvas, loadImage, PDFDocument, type Image, type SKRSContext2D } from '@napi-rs/canvas';
import { PALETTE, canvasFont } from '../src/report/palette.js';
import { FIGURES, PRINT_WIDTH_CM } from '../src/report/standFigures.js';
import { QR_CODES } from './stand_qr.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PRINT_DIR = path.join(REPO_ROOT, 'figures', 'stand_print');
const OUT_PDF = path.join(REPO_ROOT, 'rknp', 'stand_135x125.pdf');
const OUT_PREVIEW = path.join(REPO_ROOT, 'rknp', 'stand_135x125_preview.png');

type Ctx = SKRSContext2D;
const PT = 25.4 / 72; // 1 pt in mm (the drawing unit is the millimetre)
const PAGE = { w: 1350, h: 1250 };

/** Geometry in mm (rknp/stand_layout_135x125.md §1). */
export const LAYOUT = {
  margin: 25,
  banner: { y: 25, h: 150 },
  heads: { y: 190, h: 30 },
  body: { y: 225, bottom: 1230 },
  gap: 15,
  columns: [
    { key: 'A', head: 'A. Что считается', w: 380, figures: [1, 3], text: 'Одна формула Бете (как она реализована) и строка «протон 100 МэВ в воде → S, отклонение от NIST PSTAR» (demo_stand_plan.md §3).' },
    { key: 'B', head: 'B. Сравнение с измерением', w: 295, figures: [4, 8], text: '«Что эта модель не делает»: что пропущено; сколько это стоит (0,58× по D); почему структура расхождения согласуется с диагнозом, но не доказывает его (demo_stand_plan.md §6).' },
    { key: 'C', head: 'C. Что получилось', w: 290, figures: [9], text: 'Вывод про водород одной фразой и таблица тумблера «первичные ↔ фрагментация» (demo_stand_plan.md §5). П1 опровергнута — сказать это прямо. Ниже — блок «Кто что сделал»: автор или авторы, руководитель, ИИ-ассистент (состав решает автор; так же, как в таблице «Вклад авторов» работы).' },
    { key: 'D', head: 'D. Гипотезы и вердикты', w: 290, figures: [10], text: 'П3: «не проверена — нет данных», план — evidence/daryn/P3_status.md.' },
  ],
} as const;

const F_P1 = 'evidence/paper1_results_0130722.json';
const ru = (x: number, d: number): string => x.toFixed(d).replace('.', ',');

/** The four banner numbers, read from the frozen results. */
export function bannerNumbers(): { value: string; caption: string; key: string }[] {
  const p1 = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, F_P1), 'utf8'));
  const n = (x: unknown, k: string): number => {
    if (typeof x !== 'number' || !Number.isFinite(x)) throw new Error(`${F_P1}: ${k} is not a number`);
    return x;
  };
  return [
    { value: `${ru(n(p1.nistSummary.maxSolidPct, 'nistSummary.maxSolidPct'), 2)} %`, caption: 'наибольшее отклонение от NIST PSTAR при E ≥ 10 МэВ', key: 'nistSummary.maxSolidPct' },
    { value: `${ru(n(p1.rad.ratioH, 'rad.ratioH'), 2)}×`, caption: 'эквивалентная доза H: модель / MSL/RAD, одно сравнение', key: 'rad.ratioH' },
    { value: `${ru(n(p1.rad.ratioD, 'rad.ratioD'), 2)}×`, caption: 'поглощённая доза D: модель / MSL/RAD — граница модели', key: 'rad.ratioD' },
    { value: `${ru(n(p1.trend.maxBestBenefitPct, 'trend.maxBestBenefitPct'), 1)} %`, caption: 'выигрыш H₂ перед Al по H при 40 г/см²: расчёт модели, только первичные частицы, W = 0', key: 'trend.maxBestBenefitPct' },
  ];
}

const font = (sizePt: number, weight: number | 'normal' = 'normal', kind: 'ui' | 'serif' = 'ui'): string => canvasFont(kind, sizePt * PT, weight);

function wrap(ctx: Ctx, s: string, maxW: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const w of s.split(' ')) {
    const t = cur ? `${cur} ${w}` : w;
    if (cur && ctx.measureText(t).width > maxW) {
      out.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) out.push(cur);
  return out;
}
function para(ctx: Ctx, s: string, x: number, y: number, maxW: number, sizePt: number, color: string, weight: number | 'normal' = 'normal'): number {
  ctx.font = font(sizePt, weight);
  ctx.fillStyle = color;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const lh = sizePt * PT * 1.25;
  wrap(ctx, s, maxW).forEach((l, i) => ctx.fillText(l, x, y + i * lh));
  return y + wrap(ctx, s, maxW).length * lh;
}
/** Author's place: yellow, dashed, impossible to miss in print or on screen. */
function authorPlate(ctx: Ctx, x: number, y: number, w: number, h: number, hint: string, sizePt = 28): void {
  ctx.save();
  ctx.fillStyle = '#fff3b0';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#b07d00';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([8, 5]);
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
  const yy = para(ctx, '[АВТОР ПИШЕТ САМ]', x + 8, y + 8 + sizePt * PT, w - 16, sizePt, '#7a5600', 700);
  if (h > 40) para(ctx, hint, x + 8, yy + 2, w - 16, Math.max(24, sizePt - 4), '#7a5600');
}

export interface Placed { n: number; x: number; y: number; w: number; h: number }
/** Figure positions (mm): each stacked in its column at its printed size. */
export function placeFigures(heightsPx: Record<number, number>): { placed: Placed[]; textTop: Record<string, number> } {
  const placed: Placed[] = [];
  const textTop: Record<string, number> = {};
  let x = LAYOUT.margin;
  for (const c of LAYOUT.columns) {
    let y = LAYOUT.body.y;
    for (const n of c.figures) {
      const w = PRINT_WIDTH_CM[n]! * 10;
      if (Math.abs(w - c.w) > 1e-9) throw new Error(`Рис. ${n} is drawn ${w} mm wide, column ${c.key} is ${c.w} mm`);
      const h = (heightsPx[n]! / 300) * 25.4;
      placed.push({ n, x, y, w, h });
      y += h + LAYOUT.gap;
    }
    if (y - LAYOUT.gap > LAYOUT.body.bottom) throw new Error(`column ${c.key} overflows by ${(y - LAYOUT.gap - LAYOUT.body.bottom).toFixed(1)} mm`);
    textTop[c.key] = y;
    x += c.w + LAYOUT.gap;
  }
  if (x - LAYOUT.gap > PAGE.w - LAYOUT.margin + 1e-9) throw new Error('columns wider than the stand');
  return { placed, textTop };
}

function stemOf(n: number): string {
  const f = FIGURES.find((x) => x.n === n)!;
  return `fig${String(n).padStart(2, '0')}_${f.name}`;
}

function draw(ctx: Ctx, imgs: Map<string, Image>, heightsPx: Record<number, number>): void {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, PAGE.w, PAGE.h);
  const { margin: m, banner } = LAYOUT;

  // ── banner: title plate, four numbers, two QR codes
  authorPlate(ctx, m, banner.y, 420, banner.h, 'Заголовок: предмет и метод (перенос излучения, проверка по измерениям), не «миссия на Марс». Ниже: автор, класс, школа, научный руководитель, секция.', 36);
  const nums = bannerNumbers();
  nums.forEach((b, i) => {
    const x = m + 430 + i * 157;
    const w = 150;
    ctx.fillStyle = PALETTE.bg;
    ctx.fillRect(x, banner.y, w, banner.h);
    let size = 130;
    ctx.font = font(size, 700);
    while (ctx.measureText(b.value).width > w - 12 && size > 90) ctx.font = font(--size, 700);
    ctx.fillStyle = i === 2 ? PALETTE.warn : PALETTE.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(b.value, x + w / 2, banner.y + 62);
    ctx.textAlign = 'left';
    para(ctx, b.caption, x + 6, banner.y + 85, w - 12, 26, PALETTE.text);
  });
  QR_CODES.forEach((q, i) => {
    const x = m + 430 + 4 * 157 + 12 + i * 120;
    ctx.drawImage(imgs.get(q.name)!, x, banner.y, 100, 100);
    para(ctx, q.label, x, banner.y + 112, 112, 24, PALETTE.ink, 700);
    // the address as text, broken after «/» or «.» (it has no spaces to wrap at)
    ctx.font = font(24);
    const parts = q.url.replace(/^https:\/\//, '').split(/(?<=[/.])/);
    const lines: string[] = [];
    for (const t of parts) {
      const last = lines[lines.length - 1];
      if (last !== undefined && ctx.measureText(last + t).width <= 112) lines[lines.length - 1] = last + t;
      else lines.push(t);
    }
    ctx.fillStyle = PALETTE.dim;
    lines.forEach((l, k) => ctx.fillText(l, x, banner.y + 124 + k * 24 * PT * 1.2));
  });

  // ── column heads, figures, text places
  const { placed, textTop } = placeFigures(heightsPx);
  let x = m;
  for (const c of LAYOUT.columns) {
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(x, LAYOUT.heads.y, c.w, LAYOUT.heads.h);
    let size = 60;
    ctx.font = font(size, 700);
    while (ctx.measureText(c.head).width > c.w - 16 && size > 40) ctx.font = font(--size, 700);
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.head, x + 8, LAYOUT.heads.y + LAYOUT.heads.h / 2);
    const top = textTop[c.key]!;
    if (LAYOUT.body.bottom - top > 20) authorPlate(ctx, x, top, c.w, LAYOUT.body.bottom - top, c.text);
    x += c.w + LAYOUT.gap;
  }
  for (const p of placed) {
    ctx.drawImage(imgs.get(stemOf(p.n))!, p.x, p.y, p.w, p.h);
    ctx.strokeStyle = PALETTE.edge;
    ctx.lineWidth = 0.5;
    ctx.strokeRect(p.x, p.y, p.w, p.h);
  }
  ctx.textBaseline = 'alphabetic';
  para(ctx, `Макет: npm run stand:layout · рисунки figures/stand_print/ в 100 % · раскладка rknp/stand_layout_135x125.md · числа баннера: ${F_P1} (${nums.map((b) => b.key).join(', ')})`, m, PAGE.h - 7, PAGE.w - 2 * m, 18, PALETTE.dim);
}

async function main(): Promise<void> {
  const imgs = new Map<string, Image>();
  const heightsPx: Record<number, number> = {};
  for (const c of LAYOUT.columns)
    for (const n of c.figures) {
      const file = path.join(PRINT_DIR, `${stemOf(n)}.png`);
      const im = await loadImage(fs.readFileSync(file));
      imgs.set(stemOf(n), im);
      heightsPx[n] = im.height;
    }
  for (const q of QR_CODES) imgs.set(q.name, await loadImage(fs.readFileSync(path.join(PRINT_DIR, `${q.name}.png`))));

  const pdf = new PDFDocument({ title: 'DOSEFIELD — макет стенда 135 × 125 см', creator: 'npm run stand:layout' });
  const pctx = pdf.beginPage(PAGE.w / PT, PAGE.h / PT);
  pctx.scale(1 / PT, 1 / PT);
  draw(pctx as unknown as Ctx, imgs, heightsPx);
  pdf.endPage();
  fs.writeFileSync(OUT_PDF, pdf.close());

  const k = 2; // preview: 2 px per mm
  const cv = createCanvas(PAGE.w * k, PAGE.h * k);
  const c2 = cv.getContext('2d');
  c2.scale(k, k);
  draw(c2, imgs, heightsPx);
  fs.writeFileSync(OUT_PREVIEW, cv.toBuffer('image/png'));
  const { placed } = placeFigures(heightsPx);
  for (const p of placed) console.log(`Рис. ${p.n}: x ${p.x} мм, y ${p.y} мм, ${p.w} × ${p.h.toFixed(1)} мм`);
  console.log(`→ ${path.relative(REPO_ROOT, OUT_PDF)}, ${path.relative(REPO_ROOT, OUT_PREVIEW)}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}

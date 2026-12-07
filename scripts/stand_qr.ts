/**
 * QR codes for the stand banner (rknp/stand_layout_135x125.md §5): the site's evidence page and the
 * repository, 10 × 10 cm with the quiet zone, error correction M, black on white.
 *
 *   npm run stand:qr      → figures/stand_print/qr_site.{svg,png}, qr_repo.{svg,png}
 *
 * Every file written is decoded back (jsQR on the PNG pixels, and on the SVG rasterised by the
 * canvas) and must give exactly its URL; otherwise nothing is kept and the exit code is 1.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(REPO_ROOT, 'figures', 'stand_print');
const DPI = 300;
const SIDE_CM = 10;
const SIDE_PX = Math.round((SIDE_CM / 2.54) * DPI); // 1181 px

export const SITE_URL = 'https://izbanovj3-prog.github.io/DOSEFIELD/';
/** = REPO_URL of src/ui/provenance.ts (not imported: that module pulls in the DOM types; a test checks they agree) */
export const REPO_URL = 'https://github.com/izbanovj3-prog/DOSEFIELD';
export const QR_CODES = [
  { name: 'qr_site', url: `${SITE_URL}evidence.html`, label: 'Модель и доказательства' },
  { name: 'qr_repo', url: REPO_URL, label: 'Код и данные' },
] as const;

/** PNG with a 300 dpi pHYs chunk inserted after IHDR (print software then reads 10 × 10 cm). */
function withDpi(png: Buffer): Buffer {
  const ihdrEnd = 8 + 8 + 13 + 4;
  const ppm = Math.round(DPI / 0.0254);
  const data = Buffer.alloc(9);
  data.writeUInt32BE(ppm, 0);
  data.writeUInt32BE(ppm, 4);
  data.writeUInt8(1, 8);
  const type = Buffer.from('pHYs', 'latin1');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(9, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlibCrc(Buffer.concat([type, data])), 0);
  return Buffer.concat([png.subarray(0, ihdrEnd), len, type, data, crc, png.subarray(ihdrEnd)]);
}
function zlibCrc(b: Buffer): number {
  let c = ~0;
  for (const x of b) {
    c ^= x;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
}

async function decode(img: Buffer): Promise<string | null> {
  const im = await loadImage(img);
  const c = createCanvas(im.width, im.height);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, im.width, im.height);
  ctx.drawImage(im, 0, 0);
  const px = ctx.getImageData(0, 0, im.width, im.height);
  return jsQR(new Uint8ClampedArray(px.data), im.width, im.height)?.data ?? null;
}

export async function makeQr(url: string): Promise<{ svg: string; png: Buffer; modules: number }> {
  const qr = QRCode.create(url, { errorCorrectionLevel: 'M' });
  const modules = qr.modules.size + 8; // with the 4-module quiet zone on each side
  const opts = { errorCorrectionLevel: 'M' as const, margin: 4, color: { dark: '#000000', light: '#ffffff' } };
  let svg = await QRCode.toString(url, { ...opts, type: 'svg' });
  // physical size for print: 10 × 10 cm, the viewBox keeps the module grid
  svg = svg.replace('<svg ', `<svg width="${SIDE_CM}cm" height="${SIDE_CM}cm" role="img" aria-label="QR: ${url}" `);
  const png = withDpi(await QRCode.toBuffer(url, { ...opts, type: 'png', width: SIDE_PX }));
  return { svg, png, modules };
}

async function main(): Promise<number> {
  fs.mkdirSync(OUT, { recursive: true });
  let ok = true;
  for (const q of QR_CODES) {
    const { svg, png, modules } = await makeQr(q.url);
    const fromPng = await decode(png);
    const fromSvg = await decode(Buffer.from(svg.replace(/width="10cm" height="10cm"/, `width="${SIDE_PX}" height="${SIDE_PX}"`)));
    const good = fromPng === q.url && fromSvg === q.url;
    console.log(`${q.name}: ${q.url} — ${modules} модулей с полем, модуль ${((SIDE_CM * 10) / modules).toFixed(2)} мм; PNG → ${fromPng}; SVG → ${fromSvg} — ${good ? 'OK' : 'НЕ СОВПАДАЕТ'}`);
    if (!good) ok = false;
    else {
      fs.writeFileSync(path.join(OUT, `${q.name}.svg`), svg);
      fs.writeFileSync(path.join(OUT, `${q.name}.png`), png);
    }
  }
  return ok ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().then(
    (code) => process.exit(code),
    (e: unknown) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    },
  );
}

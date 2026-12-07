/**
 * Stand QR codes (figures/stand_print/qr_site.*, qr_repo.*; `npm run stand:qr`): the committed files
 * are decoded back with jsQR (independent of the `qrcode` generator) and must give exactly the
 * evidence page of the site and the repository; the PNG is 10 × 10 cm at 300 dpi.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import jsQR from 'jsqr';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { REPO_ROOT } from '../../src/validation/experimentLog.js';
import { QR_CODES, REPO_URL as QR_REPO_URL } from '../../scripts/stand_qr.js';

const DIR = join(REPO_ROOT, 'figures', 'stand_print');
// the site's repository link (src/ui/provenance.ts), read from the source: importing it pulls in the DOM types
const REPO_URL = /export const REPO_URL = '([^']+)'/.exec(readFileSync(join(REPO_ROOT, 'src', 'ui', 'provenance.ts'), 'utf8'))![1]!;
const WANT = { qr_site: 'https://izbanovj3-prog.github.io/DOSEFIELD/evidence.html', qr_repo: REPO_URL };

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

describe('stand QR codes', () => {
  for (const [name, url] of Object.entries(WANT)) {
    it(`${name}.png decodes to ${url}; 1181 px = 10 cm at 300 dpi`, async () => {
      const png = readFileSync(join(DIR, `${name}.png`));
      expect(png.readUInt32BE(16)).toBe(1181);
      expect(png.readUInt32BE(20)).toBe(1181);
      const phys = png.indexOf(Buffer.from('pHYs', 'latin1'));
      expect(phys).toBeGreaterThan(0);
      expect(png.readUInt32BE(phys + 4)).toBe(Math.round(300 / 0.0254));
      expect(await decode(png)).toBe(url);
    });
    it(`${name}.svg is 10 × 10 cm and decodes to ${url}`, async () => {
      const svg = readFileSync(join(DIR, `${name}.svg`), 'utf8');
      expect(svg).toMatch(/<svg width="10cm" height="10cm"/);
      expect(await decode(Buffer.from(svg.replace('width="10cm" height="10cm"', 'width="1181" height="1181"')))).toBe(url);
    });
  }
  it('the script encodes the same URLs as this test (and the repository URL of the site)', () => {
    expect(QR_REPO_URL).toBe(REPO_URL);
    expect(Object.fromEntries(QR_CODES.map((q) => [q.name, q.url]))).toEqual(WANT);
  });
  it('the site QR points at a page the build produces (evidence.html is a Vite entry)', () => {
    const vite = readFileSync(join(REPO_ROOT, 'vite.config.ts'), 'utf8');
    expect(vite).toMatch(/evidence\.html/);
    expect(vite).toMatch(/'\/DOSEFIELD\/'/);
  });
});

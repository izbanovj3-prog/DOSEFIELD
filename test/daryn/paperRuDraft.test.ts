/**
 * Russian DRAFT of the paper (paper/DOSEFIELD_Daryn_v_next.{md,docx}, `npm run paper:ru`). Checked:
 *   - the source carries the DRAFT banner and the [АВТОР ПИШЕТ САМ] plates;
 *   - Рис. 1–10 are placed in order, each referred to in the text before it appears;
 *   - every reference of the list is cited in the text, and every citation is in the list;
 *   - the committed docx holds the DRAFT header, all ten figures (with the captions of figures.json)
 *     and the numbered sections, i.e. it was built from this source.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { REPO_ROOT } from '../../src/validation/experimentLog.js';

const md = readFileSync(join(REPO_ROOT, 'paper', 'DOSEFIELD_Daryn_v_next.md'), 'utf8');
const figs = JSON.parse(readFileSync(join(REPO_ROOT, 'figures', 'stand', 'figures.json'), 'utf8')) as {
  n: number;
  file: string;
  title: string;
}[];

/** Entries of a zip archive (central directory; stored or deflated). */
function unzip(buf: Buffer): Map<string, Buffer> {
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  const count = buf.readUInt16LE(eocd + 10);
  let pos = buf.readUInt32LE(eocd + 16);
  const out = new Map<string, Buffer>();
  for (let k = 0; k < count; k++) {
    const method = buf.readUInt16LE(pos + 10);
    const size = buf.readUInt32LE(pos + 20);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const local = buf.readUInt32LE(pos + 42);
    const name = buf.toString('utf8', pos + 46, pos + 46 + nameLen);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + size);
    out.set(name, method === 8 ? inflateRawSync(raw) : Buffer.from(raw));
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

describe('paper/DOSEFIELD_Daryn_v_next (Russian DRAFT)', () => {
  const [body, refs] = md.split('# Список литературы');

  it('is marked as a draft, with plates for the author', () => {
    expect(md).toContain('**ЧЕРНОВИК (DRAFT).**');
    expect((md.match(/\[АВТОР ПИШЕТ САМ/g) ?? []).length).toBeGreaterThanOrEqual(4);
  });

  it('places Рис. 1–10 in order, each referred to before it appears', () => {
    const placed = [...md.matchAll(/^\{\{FIG (\d+)\}\}$/gm)].map((m) => Number(m[1]));
    expect(placed).toEqual(figs.map((f) => f.n));
    for (const f of figs) {
      const ref = md.search(new RegExp(`Рис\\. ${f.n}\\b`));
      expect(ref, `Рис. ${f.n}`).toBeGreaterThanOrEqual(0);
      expect(ref, `Рис. ${f.n}`).toBeLessThan(md.indexOf(`{{FIG ${f.n}}}`));
    }
  });

  it('cites every reference of the list and nothing outside it', () => {
    const listed = [...refs!.matchAll(/^(\d+)\. /gm)].map((m) => Number(m[1]));
    expect(listed).toEqual(listed.map((_, i) => i + 1));
    const cited = new Set([...body!.matchAll(/\[(\d{1,2})(?=\]|, табл)/g)].map((m) => Number(m[1])));
    expect([...cited].sort((a, b) => a - b)).toEqual(listed);
  });

  it('the committed docx was built from this source: DRAFT header, ten figures with their captions', () => {
    const z = unzip(readFileSync(join(REPO_ROOT, 'paper', 'DOSEFIELD_Daryn_v_next.docx')));
    const doc = z.get('word/document.xml')!.toString('utf8');
    const headers = [...z.keys()].filter((k) => /^word\/header\d*\.xml$/.test(k));
    expect(headers.length).toBeGreaterThan(0);
    for (const h of headers) expect(z.get(h)!.toString('utf8')).toContain('ЧЕРНОВИК (DRAFT)');
    expect([...z.keys()].filter((k) => k.startsWith('word/media/')).length).toBe(figs.length);
    const text = doc.replace(/<[^>]+>/g, '');
    for (const f of figs) expect(text, f.title).toContain(f.title);
    for (const h of ['Статистический анализ', 'Проверка гипотез П1–П3', 'Воспроизводимость', 'Список литературы'])
      expect(text).toContain(h);
  });
});

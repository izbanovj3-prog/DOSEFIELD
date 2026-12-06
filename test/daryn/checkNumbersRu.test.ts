/**
 * scripts/check_numbers_ru.py (ARCHITECTURE.md §6 «Сверка чисел в .docx»), run with `python3 -I`
 * on tiny documents in a temp dir: the sign of a number counts (a match up to sign is reported
 * separately), and a file that is not a .docx is refused with a message and exit code 0.
 */
import { describe, it, expect, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from '../../src/validation/experimentLog.js';
import { cleanupTempDirs, tempDir } from './tempRepo.js';

afterAll(cleanupTempDirs);

const SCRIPT = join(REPO_ROOT, 'scripts', 'check_numbers_ru.py');

/** Minimal .docx (word/document.xml only), one paragraph per string; built with the Python stdlib. */
const MAKE_DOCX = `
import sys, zipfile
from xml.sax.saxutils import escape
out, paras = sys.argv[1], sys.argv[2:]
W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
body = ''.join(f'<w:p><w:r><w:t xml:space="preserve">{escape(p)}</w:t></w:r></w:p>' for p in paras)
xml = f'<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="{W}"><w:body>{body}</w:body></w:document>'
with zipfile.ZipFile(out, 'w') as z:
    z.writestr('word/document.xml', xml)
`;

function makeDocx(path: string, paragraphs: string[]): void {
  const r = spawnSync('python3', ['-I', '-c', MAKE_DOCX, path, ...paragraphs], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`could not build the test .docx: ${r.stderr}`);
}

function check(docx: string, json: string, evidence: string) {
  return spawnSync('python3', ['-I', SCRIPT, docx, '--json', json, '--evidence', evidence], { cwd: REPO_ROOT, encoding: 'utf8', timeout: 30_000 });
}

/** Count printed in the section header "== <title>…: N". */
const sectionCount = (out: string, title: string): number => {
  const m = new RegExp(`== ${title}[^:\\n]*: (\\d+)`).exec(out);
  return m ? Number(m[1]) : Number.NaN;
};

describe('check_numbers_ru.py', () => {
  const dir = tempDir('daryn-numbers-');
  const evidence = join(dir, 'evidence');
  mkdirSync(evidence);
  const json = join(dir, 'results.json');
  writeFileSync(json, JSON.stringify({ deviation_pct: 42.4, other: 17.25 }));

  it('«−42,4 %» against a positive leaf 42.4 → «совпало по модулю», not «совпало»; a same-sign number → «совпало»', () => {
    const docx = join(dir, 'doc.docx');
    makeDocx(docx, ['Отклонение −42,4 % от расчёта.', 'Значение 17,25 единиц.']);
    const r = check(docx, json, evidence);
    expect(r.status).toBe(0);
    expect(sectionCount(r.stdout, 'совпало по модулю')).toBe(1);
    expect(sectionCount(r.stdout, 'совпало с JSON')).toBe(1);
    const byAbs = r.stdout.slice(r.stdout.indexOf('== совпало по модулю'), r.stdout.indexOf('== расхождение'));
    expect(byAbs).toContain('42,4');
    const matched = r.stdout.slice(r.stdout.indexOf('== совпало с JSON'), r.stdout.indexOf('== совпало по модулю'));
    expect(matched).toContain('17,25');
    expect(matched).not.toContain('42,4');
  });

  it('a file named .docx that is not a zip → refused with a message, exit 0', () => {
    const bad = join(dir, 'not_a_zip.docx');
    writeFileSync(bad, 'Это просто текст, а не .docx: 42,4 %\n');
    const r = check(bad, json, evidence);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('не читается как .docx');
    expect(r.stdout).not.toContain('== совпало');
  });

  it('a plain .md file is refused the same way (the script reads only .docx)', () => {
    const md = join(dir, 'note.md');
    writeFileSync(md, 'Отклонение −42,4 %\n');
    const r = check(md, json, evidence);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('не читается как .docx');
  });
});

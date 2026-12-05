/**
 * The Evidence page (evidence.html + src/ui/evidence.ts): static checks only, nothing is built.
 *   - evidence.ts never writes HTML strings into the DOM and never fetches (comments stripped first);
 *   - evidence.html is a Vite build input and loads src/ui/evidence.ts;
 *   - index.html and methods.html link to ./evidence.html;
 *   - the data comes from build-time imports of evidence/daryn/hypotheses.json and
 *     figures/stand/figures.json, and the SVG URLs are exactly the ten files figures.json names.
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { REPO_ROOT } from '../../src/validation/experimentLog.js';

const rd = (...p: string[]) => readFileSync(join(REPO_ROOT, ...p), 'utf8');
const SRC = join(REPO_ROOT, 'src', 'ui', 'evidence.ts');
const evidenceTs = readFileSync(SRC, 'utf8');

/** Source with comments removed (block comments, then line comments not preceded by ':' as in URLs). */
const stripComments = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const code = stripComments(evidenceTs);

const FORBIDDEN: Array<[string, RegExp]> = [
  ['innerHTML', /\binnerHTML\b/],
  ['outerHTML', /\bouterHTML\b/],
  ['insertAdjacentHTML', /\binsertAdjacentHTML\b/],
  ['document.write', /\bdocument\s*\.\s*write(ln)?\b/],
  ['fetch', /\bfetch\b/],
];

describe('src/ui/evidence.ts: no HTML injection, no network', () => {
  it('the scan sees through comments but catches real uses (sanity check on a snippet)', () => {
    const snippet = stripComments('/* innerHTML */ // fetch(\nel.innerHTML = s; const r = await fetch(u);');
    expect(FORBIDDEN.filter(([, re]) => re.test(snippet)).map(([n]) => n)).toEqual(['innerHTML', 'fetch']);
  });

  it('uses none of innerHTML / outerHTML / insertAdjacentHTML / document.write / fetch', () => {
    const hits = FORBIDDEN.filter(([, re]) => re.test(code)).map(([n]) => n);
    expect(hits).toEqual([]);
  });

  it('no XMLHttpRequest, WebSocket, EventSource or dynamic import() either', () => {
    expect(code).not.toMatch(/\b(XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b/);
    expect(code).not.toMatch(/\bimport\s*\(/);
  });
});

describe('build-time data sources', () => {
  const imports = [...code.matchAll(/^\s*import\s+(?:[\w{}\s,*]+\s+from\s+)?['"]([^'"]+)['"]/gm)].map((m) => m[1]!);
  const json = imports.filter((p) => /\.json(\?raw)?$/.test(p));

  it('imports exactly evidence/daryn/hypotheses.json and figures/stand/figures.json', () => {
    const targets = json.map((p) => resolve(dirname(SRC), p.replace(/\?raw$/, '')));
    expect(targets.sort()).toEqual(
      [join(REPO_ROOT, 'evidence', 'daryn', 'hypotheses.json'), join(REPO_ROOT, 'figures', 'stand', 'figures.json')].sort(),
    );
    for (const t of targets) expect(existsSync(t), t).toBe(true);
  });

  it('the SVG URLs are exactly the ten figNN files of figures.json, all present', () => {
    const figures = JSON.parse(rd('figures', 'stand', 'figures.json')) as Array<{ file: string }>;
    const urls = [...code.matchAll(/new URL\(\s*['"]([^'"]+\.svg)['"]\s*,\s*import\.meta\.url\s*\)/g)].map((m) => m[1]!);
    const targets = urls.map((u) => resolve(dirname(SRC), u));
    expect(targets.sort()).toEqual(figures.map((f) => join(REPO_ROOT, 'figures', 'stand', `${f.file}.svg`)).sort());
    for (const t of targets) expect(existsSync(t), t).toBe(true);
  });
});

describe('page wiring', () => {
  it('evidence.html is a Vite build input', () => {
    const vite = stripComments(rd('vite.config.ts'));
    const input = /rollupOptions\s*:\s*\{[\s\S]*?\binput\s*:\s*\{([\s\S]*?)\}\s*,?\s*\}/.exec(vite);
    expect(input, 'build.rollupOptions.input object').not.toBeNull();
    expect(input![1]).toMatch(/new URL\(\s*['"]\.\/evidence\.html['"]\s*,\s*import\.meta\.url\s*\)/);
    for (const p of ['index.html', 'methods.html']) expect(input![1]).toContain(`./${p}`);
    expect(existsSync(join(REPO_ROOT, 'evidence.html'))).toBe(true);
  });

  it('evidence.html loads src/ui/evidence.ts as a module', () => {
    expect(rd('evidence.html')).toMatch(/<script\s+type="module"\s+src="\/src\/ui\/evidence\.ts"\s*><\/script>/);
  });

  for (const page of ['index.html', 'methods.html']) {
    it(`${page} links to ./evidence.html`, () => {
      expect(rd(page)).toMatch(/<a\s[^>]*href="\.\/evidence\.html"[^>]*>/);
    });
  }
});

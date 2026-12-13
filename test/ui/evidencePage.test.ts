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

describe('Evidence page: headings, language and honest wording', () => {
  const html = rd('evidence.html');
  const htmlNoComments = html.replace(/<!--[\s\S]*?-->/g, '');

  it('has exactly one <h1> (the page title «Evidence» in <main>; the wordmark is not a heading)', () => {
    expect(htmlNoComments.match(/<h1\b/g)).toHaveLength(1);
    expect(htmlNoComments).toMatch(/<main\b[\s\S]*<h1>Evidence<\/h1>/);
    expect(htmlNoComments).toMatch(/<p class="wordmark-name">DOSEFIELD/);
    // styled by the same rule as the dosimeter's <h1> wordmark, so it looks the same without being a heading
    expect(rd('src', 'ui', 'styles.css')).toMatch(/\.wordmark h1,\s*\.wordmark \.wordmark-name\s*\{[^}]*font-family: var\(--ui\)/);
  });

  it('does not claim that every hypothesis was pre-registered: H0 is a posteriori', () => {
    expect(htmlNoComments).not.toMatch(/Each\s+hypothesis\s+was\s+committed/);
    expect(htmlNoComments).toMatch(/H0[\s\S]{0,40}a posteriori/);
  });

  it('Russian content is marked lang="ru": whole figures, hypothesis ids, texts and verdicts', () => {
    expect(code).toMatch(/el\('figure',\s*\{\s*cls:\s*'stand-fig',\s*lang:\s*'ru'\s*\}/);
    expect(code).toMatch(/el\('strong',\s*\{\s*lang:\s*'ru',\s*text:\s*label\(h\.id\)\s*\}\)/);
    // the link label is Russian too, not a mix
    expect(code).not.toMatch(/open the SVG/);
    expect(code).toMatch(/открыть SVG в полном размере/);
  });

  it('pre-registration commits and files are links to GitHub (the commit page, the file as committed)', () => {
    expect(code).toMatch(/\$\{REPO_URL\}\/commit\/\$\{full\}/);
    expect(code).toMatch(/\$\{REPO_URL\}\/blob\/\$\{h\.preregCommit\}\/\$\{h\.preregFile\}/);
    expect(code).toMatch(/commitLink\(h\.preregCommit\)/);
    expect(rd('src', 'ui', 'provenance.ts')).toMatch(/export const REPO_URL = 'https:\/\/github\.com\/izbanovj3-prog\/DOSEFIELD'/);
  });

  it('a post-hoc verdict (H0) gets the neutral verdict-posthoc class, styled after the green one', () => {
    expect(code).toMatch(/verdict-\$\{h\.verdict\}\$\{h\.posthoc \? ' verdict-posthoc' : ''\}/);
    const css = rd('src', 'ui', 'styles.css');
    expect(css).toMatch(/\.verdict\.verdict-posthoc\s*\{\s*color: var\(--ink\);/);
    expect(css.indexOf('.verdict.verdict-posthoc')).toBeGreaterThan(css.indexOf('.verdict-confirmed'));
  });

  it('a missing result file is not shown as a path: «нет данных — файл появится …»', () => {
    expect(code).toMatch(/нет данных — файл появится \$\{when\}/);
    expect(code).toMatch(/после внесения второго измерения/);
    // and only when hypotheses.json reports the file as missing
    expect(code).toMatch(/h\.verdict === 'no-data' && \/нет файла\/\.test\(h\.value\)/);
  });

  it('the figures.json entry type is imported type-only from the browser-safe palette module, not redefined', () => {
    expect(code).not.toMatch(/interface\s+FigureEntry\b/);
    expect(code).toMatch(/^import type \{ ManifestEntry \} from '\.\.\/report\/palette\.js';$/m);
    // nothing (not even a type) from the Node generator
    expect(code).not.toMatch(/standFigures/);
    const palette = rd('src', 'report', 'palette.ts');
    expect(stripComments(palette)).not.toMatch(/^\s*import\b/m);
    expect(palette).toMatch(/export interface ManifestEntry\b/);
  });
});

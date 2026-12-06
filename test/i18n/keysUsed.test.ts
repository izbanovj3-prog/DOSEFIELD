/**
 * Every translation key the site uses exists in both dictionaries, and every page has the language
 * button next to the theme button — ARCHITECTURE.md §10. Static checks, nothing is built:
 *   - `data-i18n="key"`, `data-i18n-html="key"` and `data-i18n-attr="attr:key;attr2:key2"` in
 *     index.html, methods.html, evidence.html (each page must use at least one);
 *   - literal keys of `t('key')` / `tf('key', …)` calls in src/ui/**\/*.ts (comments stripped;
 *     keys built at run time cannot be checked statically and are not looked for);
 *   - exactly one `.lang-toggle` and one `.theme-toggle` per page, both inside the masthead.
 */
import { describe, it, expect } from 'vitest';
import { listFiles, loadDicts, rd, stripComments } from './helpers.js';

const PAGES = ['index.html', 'methods.html', 'evidence.html'] as const;

/** Keys used by one HTML page; malformed data-i18n-attr items are returned separately. */
function htmlKeys(html: string): { keys: string[]; malformed: string[] } {
  const keys: string[] = [];
  const malformed: string[] = [];
  for (const m of html.matchAll(/\sdata-i18n(?:-html)?\s*=\s*(["'])(.*?)\1/g)) keys.push(m[2]!.trim());
  for (const m of html.matchAll(/\sdata-i18n-attr\s*=\s*(["'])(.*?)\1/g)) {
    for (const item of m[2]!.split(';').map((s) => s.trim()).filter(Boolean)) {
      const mm = /^([A-Za-z][\w:-]*?)\s*:\s*(\S+)$/.exec(item);
      if (mm) keys.push(mm[2]!);
      else malformed.push(item);
    }
  }
  return { keys, malformed };
}

/** Literal keys of t('…') / tf('…', …) calls (not `.t(` members of other objects). */
function tCallKeys(src: string): string[] {
  return [...stripComments(src).matchAll(/(?<![\w$.])tf?\(\s*(['"])((?:(?!\1)[^\\\n])+)\1\s*[,)]/g)].map((m) => m[2]!);
}

/** Class tokens of every element in an HTML fragment. */
const classLists = (html: string): string[][] =>
  [...html.matchAll(/<[A-Za-z][\w-]*\b[^>]*?\sclass\s*=\s*(["'])(.*?)\1[^>]*>/g)].map((m) => m[2]!.split(/\s+/));

const masthead = (html: string): string => {
  const m = /<header\b[^>]*\bclass\s*=\s*["'][^"']*\bmasthead\b[^"']*["'][^>]*>([\s\S]*?)<\/header>/.exec(html);
  return m ? m[1]! : '';
};

describe('extractors (sanity on snippets)', () => {
  it('htmlKeys reads data-i18n and data-i18n-attr, flags malformed attr items', () => {
    const r = htmlKeys('<p data-i18n="a.b">x</p><p data-i18n-html="h.k">x</p><button data-i18n-attr="aria-label:c; title:d;bogus">y</button>');
    expect(r.keys).toEqual(['a.b', 'h.k', 'c', 'd']);
    expect(r.malformed).toEqual(['bogus']);
  });
  it('tCallKeys finds literal keys and skips comments, other functions and dynamic keys', () => {
    const src = "// t('commented')\nconst a = t('k1'); el.textContent = t(\"k2\", lang); set('no'); x.t('member'); t(`dyn${i}`); tf('k3', { n: 1 }); stf('no2');";
    expect(tCallKeys(src)).toEqual(['k1', 'k2', 'k3']);
  });
  it('masthead() isolates the header', () => {
    expect(classLists(masthead('<header class="masthead"><b class="lang-toggle x"></b></header><i class="y"></i>'))).toEqual([['lang-toggle', 'x']]);
  });
});

describe.each(PAGES)('%s', (page) => {
  const html = rd(page);

  it('uses data-i18n, every key exists in EN and RU, data-i18n-attr is well-formed', async () => {
    const { keys, malformed } = htmlKeys(html);
    expect(keys.length, `${page} has no data-i18n markup`).toBeGreaterThan(0);
    expect(malformed, `${page}: malformed data-i18n-attr items (want "attr:key;attr2:key2")`).toEqual([]);
    const { EN, RU } = await loadDicts();
    expect(keys.filter((k) => !(k in EN)), `${page}: keys missing in EN`).toEqual([]);
    expect(keys.filter((k) => !(k in RU)), `${page}: keys missing in RU`).toEqual([]);
  });

  it('has exactly one .lang-toggle and one .theme-toggle, both in the masthead', () => {
    const all = classLists(html);
    const head = classLists(masthead(html));
    for (const cls of ['lang-toggle', 'theme-toggle']) {
      expect(all.filter((c) => c.includes(cls)).length, `${page}: number of .${cls} elements`).toBe(1);
      expect(head.filter((c) => c.includes(cls)).length, `${page}: .${cls} must be inside <header class="masthead">`).toBe(1);
    }
  });
});

describe('t() calls in src/ui/**/*.ts', () => {
  it('every literal key exists in EN and RU', async () => {
    const used: Array<[string, string]> = [];
    for (const f of listFiles('src/ui', /\.ts$/)) {
      if (/[\\/]i18n[\\/]/.test(f)) continue; // the dictionaries themselves
      for (const k of tCallKeys(rd(f))) used.push([f, k]);
    }
    expect(used.length, 'no t(\'…\') calls found in src/ui — is the UI translated?').toBeGreaterThan(0);
    const { EN, RU } = await loadDicts();
    expect(used.filter(([, k]) => !(k in EN)).map(([f, k]) => `${f}: ${k}`), 'keys missing in EN').toEqual([]);
    expect(used.filter(([, k]) => !(k in RU)).map(([f, k]) => `${f}: ${k}`), 'keys missing in RU').toEqual([]);
  });
});

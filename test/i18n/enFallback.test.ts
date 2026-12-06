/**
 * English stays the text the site had before stage 2 (ARCHITECTURE.md §10): the HTML carries the
 * English text as the fallback, and the EN dictionary must say exactly the same thing. For every
 * `data-i18n`, `data-i18n-html` and `data-i18n-attr` in the three pages, the text in the markup
 * (tags stripped, entities decoded, whitespace collapsed) equals the EN value. A drift between the
 * two would make `?lang=en` show something other than the markup — and, before the script runs,
 * the markup is what a visitor sees.
 */
import { describe, it, expect } from 'vitest';
import { loadDicts, rd } from './helpers.js';

const PAGES = ['index.html', 'methods.html', 'evidence.html'] as const;

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: ' ', middot: '·', rarr: '→', larr: '←', mdash: '—', ndash: '–',
};
const decode = (s: string): string =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
    e in ENTITIES ? ENTITIES[e]! : e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : m);
const text = (s: string): string => decode(s.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();

describe.each(PAGES)('%s: markup English == EN dictionary', (page) => {
  const html = rd(page);

  it('element text (data-i18n, data-i18n-html)', async () => {
    const { EN } = await loadDicts();
    const declared = [...html.matchAll(/\sdata-i18n(?:-html)?\s*=\s*"/g)].length;
    const diffs: string[] = [];
    let checked = 0;
    for (const m of html.matchAll(/<([a-zA-Z][\w-]*)\b[^>]*?\sdata-i18n(-html)?="([^"]+)"[^>]*>([\s\S]*?)<\/\1>/g)) {
      const [, tag, isHtml, key, inner] = m as unknown as [string, string, string | undefined, string, string];
      // a plain data-i18n element replaces its whole textContent: nested markup would be lost
      if (!isHtml) expect(inner, `${page}: <${tag} data-i18n="${key}"> must contain text only`).not.toMatch(/<[a-zA-Z]/);
      if (inner.includes(`<${tag}`)) continue; // nested same tag: the regex cannot pair it; counted below
      checked++;
      if (text(inner) !== text(EN[key] ?? '<missing>')) diffs.push(`${key}\n    markup: ${text(inner)}\n    EN:     ${text(EN[key] ?? '<missing>')}`);
    }
    expect(diffs, `${page}: markup English differs from EN`).toEqual([]);
    expect(checked, `${page}: some data-i18n elements could not be paired with their closing tag`).toBe(declared);
  });

  it('attributes (data-i18n-attr)', async () => {
    const { EN } = await loadDicts();
    const diffs: string[] = [];
    for (const m of html.matchAll(/<[a-zA-Z][\w-]*\b[^>]*\sdata-i18n-attr="([^"]+)"[^>]*>/g)) {
      for (const part of m[1]!.split(';').map((s) => s.trim()).filter(Boolean)) {
        const i = part.indexOf(':');
        const attr = part.slice(0, i).trim();
        const key = part.slice(i + 1).trim();
        const am = new RegExp(`\\s${attr}="([^"]*)"`).exec(m[0]);
        const got = am ? text(am[1]!) : '<attribute missing in markup>';
        if (got !== text(EN[key] ?? '<missing>')) diffs.push(`${attr}:${key}\n    markup: ${got}\n    EN:     ${EN[key]}`);
      }
    }
    expect(diffs, `${page}: markup attributes differ from EN`).toEqual([]);
  });
});

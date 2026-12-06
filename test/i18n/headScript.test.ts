/**
 * The inline <head> script of each page picks the language before the first paint (no flash of the
 * English markup on a Russian page). It duplicates the rule of resolveLang in src/ui/i18n.ts, so it
 * is run here in a sandbox for a grid of addresses and stored values and must agree with
 * resolveLang every time: for Russian it sets the `i18n-pending` class that the page's <style>
 * hides (with a fallback reveal of at most 3 s) until applyStatic removes it. It leaves
 * <html lang="en"> alone: if the module never runs, the page that shows is the English markup.
 * (applyStatic itself — class removed, lang set — is exercised in pageLang.test.ts.)
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { runInNewContext } from 'node:vm';
import { importRepo, rd } from './helpers.js';

type Lang = 'ru' | 'en';
let resolveLang: (search: string, stored: string | null) => Lang;
let STORAGE_KEY: string;

beforeAll(async () => {
  const m = await importRepo<{ resolveLang: typeof resolveLang; LANG_STORAGE_KEY: string }>('src/ui/i18n.ts');
  resolveLang = m.resolveLang;
  STORAGE_KEY = m.LANG_STORAGE_KEY;
});

const PAGES = ['index.html', 'methods.html', 'evidence.html'] as const;
const SEARCHES = ['', '?lang=ru', '?lang=en', '?lang=EN', '?lang=xx', '?lang=', '?a=1&lang=en&b=2', '?lang=en&lang=ru', '?lang=%3Cimg%3E', '?%', '?lang=ru#x'];
const STORED: Array<string | null | 'throws'> = [null, 'ru', 'en', 'de', '', '<b>', 'throws'];

function headScript(html: string): string {
  const head = /<head>([\s\S]*?)<\/head>/.exec(html)?.[1] ?? '';
  const classic = [...head.matchAll(/<script(?![^>]*\btype\s*=\s*["']module)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]!);
  expect(classic.length, 'exactly one classic inline <script> in <head>').toBe(1);
  return classic[0]!;
}

function run(code: string, search: string, stored: string | null | 'throws'): { lang: string; pending: boolean } {
  const classes = new Set<string>();
  const documentElement = { lang: 'en', classList: { add: (c: string) => classes.add(c) } };
  const localStorage = {
    getItem: (k: string) => {
      if (stored === 'throws') throw new Error('SecurityError');
      return k === STORAGE_KEY ? stored : null;
    },
  };
  runInNewContext(code, { document: { documentElement }, location: { search }, localStorage, URLSearchParams });
  return { lang: documentElement.lang, pending: classes.has('i18n-pending') };
}

describe.each(PAGES)('%s head script', (page) => {
  const html = rd(page);

  it('agrees with resolveLang for every address × stored value', () => {
    const code = headScript(html);
    const diffs: string[] = [];
    for (const search of SEARCHES) {
      for (const stored of STORED) {
        const want = resolveLang(search, stored === 'throws' ? null : stored);
        const got = run(code, search, stored);
        if (got.lang !== 'en' || got.pending !== (want !== 'en')) diffs.push(`${search} / ${String(stored)}: got ${JSON.stringify(got)}, want ${want}`);
      }
    }
    expect(diffs).toEqual([]);
  });

  it('hides a pending page in <head> with a fallback reveal, before any stylesheet', () => {
    const head = /<head>([\s\S]*?)<\/head>/.exec(html)![1]!;
    const style = /<style>([\s\S]*?)<\/style>/.exec(head)?.[1] ?? '';
    expect(style).toMatch(/html\.i18n-pending\s+body\s*\{[^}]*visibility:\s*hidden/);
    const delay = /animation:\s*i18n-reveal\s+0s\s+(\d+(?:\.\d+)?)s\s+forwards/.exec(style);
    expect(delay, 'fallback reveal animation').not.toBeNull();
    expect(Number(delay![1]), 'fallback reveal delay, s (a blank page longer than this is not acceptable)').toBeGreaterThan(0);
    expect(Number(delay![1])).toBeLessThanOrEqual(3);
    expect(style).toMatch(/@keyframes\s+i18n-reveal\s*\{\s*to\s*\{\s*visibility:\s*visible/);
    expect(head.indexOf('<style>'), 'the hiding rule must come before the stylesheets').toBeLessThan(head.indexOf('rel="stylesheet"'));
  });

  it('the markup itself is <html lang="en"> (the fallback the head script never changes)', () => {
    expect(html).toMatch(/^<!doctype html>\s*<html lang="en">/i);
  });
});

it('the head script and its style are the same in all three pages', () => {
  const block = (p: string): string => /<head>[\s\S]*?(<script>[\s\S]*?<\/style>)/.exec(rd(p))?.[1] ?? '';
  expect(block('index.html').length).toBeGreaterThan(100);
  expect(block('methods.html')).toBe(block('index.html'));
  expect(block('evidence.html')).toBe(block('index.html'));
});

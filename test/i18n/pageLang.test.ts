/**
 * Browser behaviour of src/ui/i18n.ts, with a minimal fake DOM (Critic, stage 2, round 2):
 *   - applyStatic() translates, sets <html lang> and removes the `i18n-pending` class that the
 *     inline <head> script set — without that removal every Russian page would stay blank until
 *     the fallback reveal;
 *   - currentLang() is resolved once per page load: a language stored later by another tab
 *     (localStorage is shared) does not change the page that is already open.
 * Each test restores the globals it sets.
 */
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { importRepo } from './helpers.js';

type I18n = { applyStatic(root?: unknown): void; currentLang(): 'ru' | 'en'; LANG_STORAGE_KEY: string };
let I: I18n;
beforeAll(async () => {
  I = await importRepo<I18n>('src/ui/i18n.ts');
});

const G = globalThis as Record<string, unknown>;
const saved: Array<[string, unknown, boolean]> = [];
function setGlobal(name: string, value: unknown): void {
  saved.push([name, G[name], Object.hasOwn(G, name)]);
  G[name] = value;
}
afterEach(() => {
  for (const [name, value, had] of saved.reverse()) {
    if (had) G[name] = value;
    else delete G[name];
  }
  saved.length = 0;
});

class FakeEl {
  textContent = '';
  innerHTML = '';
  attrs: Record<string, string> = {};
  constructor(attrs: Record<string, string>) {
    this.attrs = { ...attrs };
  }
  getAttribute(n: string): string | null {
    return this.attrs[n] ?? null;
  }
  setAttribute(n: string, v: string): void {
    this.attrs[n] = v;
  }
}

describe('applyStatic() (Node default language: Russian)', () => {
  it('translates, sets <html lang> and removes the i18n-pending class', () => {
    const classes = new Set(['i18n-pending', 'other']);
    const title = new FakeEl({ 'data-i18n': 'index.title' });
    const nodes: Record<string, FakeEl[]> = { '[data-i18n]': [title], '[data-i18n-html]': [], '[data-i18n-attr]': [] };
    const documentElement = { lang: 'en', classList: { remove: (c: string) => classes.delete(c), add: (c: string) => classes.add(c) } };
    setGlobal('Element', FakeEl);
    setGlobal('document', { documentElement, querySelectorAll: (sel: string) => nodes[sel] ?? [] });
    I.applyStatic();
    expect(documentElement.lang).toBe('ru');
    expect([...classes]).toEqual(['other']);
    expect(title.textContent).toMatch(/[А-Яа-яЁё]/);
  });
});

describe('currentLang() in a browser', () => {
  it('is resolved once: a later change of the stored language does not switch the open page', () => {
    let stored: string | null = null;
    setGlobal('window', { location: { search: '' } });
    setGlobal('localStorage', {
      getItem: (k: string) => (k === I.LANG_STORAGE_KEY ? stored : null),
      setItem: (k: string, v: string) => {
        if (k === I.LANG_STORAGE_KEY) stored = v;
      },
    });
    expect(I.currentLang()).toBe('ru');
    stored = 'en'; // another tab switched to English
    expect(I.currentLang()).toBe('ru');
  });
});

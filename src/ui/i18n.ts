/**
 * Site language RU / EN (ARCHITECTURE.md §10).
 *
 * Russian is the default: the site is defended before a Russian-reading jury. English is the
 * text the site had before stage 2, unchanged. The choice is resolved, in order, from `?lang=`
 * in the address, then the remembered choice (localStorage), then the default; switching
 * languages stores the choice, writes `?lang=` and reloads the page (the calculator state is
 * already in the URL, so it survives the reload).
 *
 * What is translated and how:
 *  - static markup: `data-i18n="key"` → textContent, `data-i18n-html="key"` → markup authored in
 *    the dictionaries (never data), `data-i18n-attr="aria-label:key;title:key2"` → attributes;
 *    the HTML carries the English text as the fallback;
 *  - dynamic strings: `t(key)` / `tf(key, vars)`;
 *  - formatted numbers: the number-formatting template stays byte-for-byte as it was and the
 *    finished string is passed through `tu()`, which swaps English words and units around the
 *    numbers and never touches a digit, a sign, a decimal point or the order of the numbers.
 *
 * The module has no top-level DOM access, so it (and both dictionaries) import cleanly in Node.
 */
import { EN } from './i18n/en.js';
import { RU, RU_TU } from './i18n/ru.js';

export type Lang = 'ru' | 'en';
export const LANGS: readonly Lang[] = ['ru', 'en'];
export const DEFAULT_LANG: Lang = 'ru';
/** localStorage key of the remembered choice (versioned like the theme key). */
export const LANG_STORAGE_KEY = 'dosefield.lang.v1';

const isLang = (v: unknown): v is Lang => v === 'ru' || v === 'en';
const DICT: Record<Lang, Record<string, string>> = { en: EN, ru: RU };

/** Pure: `?lang=ru|en` wins, else a valid stored value, else Russian. Invalid values are skipped. */
export function resolveLang(search: string, stored: string | null): Lang {
  let fromUrl: string | null = null;
  try {
    fromUrl = new URLSearchParams(search).get('lang');
  } catch {
    /* a malformed query is simply not a language choice */
  }
  if (isLang(fromUrl)) return fromUrl;
  if (isLang(stored)) return stored;
  return DEFAULT_LANG;
}

/** localStorage throws in some privacy modes — a language preference is never worth a crash. */
function readStored(): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(LANG_STORAGE_KEY);
  } catch {
    return null;
  }
}

function store(lang: Lang): void {
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    /* ignore — the ?lang= in the address still carries the choice */
  }
}

/**
 * Resolved once per page load: a choice made later in another tab (localStorage is shared) must not
 * switch this page half-way — dynamic text, the address and Copy link would then disagree with the
 * static text already on screen. The other tab's choice applies at this page's next load.
 */
let pageLang: Lang | undefined;

/** The page's language. In Node (no window) — and in a worker — the default, Russian. */
export function currentLang(): Lang {
  if (typeof window === 'undefined') return DEFAULT_LANG;
  if (pageLang) return pageLang;
  let search = '';
  try {
    search = window.location?.search ?? '';
  } catch {
    search = '';
  }
  pageLang = resolveLang(search, readStored());
  return pageLang;
}

/** Dictionary string; an unknown key is a programming error and throws. */
export function t(key: string, lang: Lang = currentLang()): string {
  const dict = DICT[lang];
  if (!dict || !Object.hasOwn(dict, key)) throw new Error(`i18n: unknown key "${key}" (${lang})`);
  return dict[key]!;
}

/** `t()` with `{name}` placeholders filled from `vars` (each placeholder may occur any number of times). */
export function tf(key: string, vars: Record<string, string | number>, lang: Lang = currentLang()): string {
  return t(key, lang).replace(/\{(\w+)\}/g, (m, name: string) => (Object.hasOwn(vars, name) ? String(vars[name]) : m));
}

/**
 * Translate the words and units inside an already formatted string (identity for English).
 * The ordered table RU_TU (src/ui/i18n/ru.ts) holds exact English phrases and a few anchored
 * regular expressions; every entry carries the same digits on both sides, so numbers pass
 * through untouched and in their original order.
 */
export function tu(s: string, lang: Lang = currentLang()): string {
  if (lang === 'en') return s;
  let out = s;
  for (const [from, to] of RU_TU) {
    out = typeof from === 'string' ? out.split(from).join(to) : out.replace(from, to);
  }
  return out;
}

/** A value and its unit kept on one line; browsers may also break «г/см²» after the slash. */
export const whole = (s: string): string =>
  s.replace(/(г|Гр|Зв)\/(?=см|сут)/g, '$1/\u2060').replace(/(\d) (?=г\/|мЗв|мГр|мкГр|МэВ|g\/|mSv|mGy|µGy|MeV)/g, '$1\u00a0');

function applyAttrSpec(el: Element, spec: string, lang: Lang): void {
  for (const part of spec.split(';')) {
    const i = part.indexOf(':');
    if (i < 0) continue;
    const attr = part.slice(0, i).trim();
    const key = part.slice(i + 1).trim();
    if (attr && key) el.setAttribute(attr, t(key, lang));
  }
}

/**
 * Translate the static markup under `root` (default: the whole document): `data-i18n`,
 * `data-i18n-html`, `data-i18n-attr`; set `<html lang>`. The page title is an ordinary
 * `<title data-i18n="….title">`, so document.title follows from the same pass.
 */
export function applyStatic(root?: ParentNode): void {
  if (typeof document === 'undefined') return;
  const lang = currentLang();
  const scope: ParentNode = root ?? document;
  document.documentElement.lang = lang;
  const all = (sel: string): Element[] => {
    const found = [...scope.querySelectorAll(sel)];
    if (scope instanceof Element && scope.matches(sel)) found.unshift(scope);
    return found;
  };
  for (const el of all('[data-i18n]')) el.textContent = t(el.getAttribute('data-i18n')!, lang);
  // dictionary-authored markup only (inline <code>, <em>, links) — no data string ever reaches it
  for (const el of all('[data-i18n-html]')) el.innerHTML = t(el.getAttribute('data-i18n-html')!, lang);
  for (const el of all('[data-i18n-attr]')) applyAttrSpec(el, el.getAttribute('data-i18n-attr')!, lang);
  // the inline <head> script hid the English markup of a Russian page until this pass (no flash)
  document.documentElement.classList.remove('i18n-pending');
}

const other = (lang: Lang): Lang => (lang === 'ru' ? 'en' : 'ru');

function labelToggle(btn: HTMLButtonElement, lang: Lang): void {
  const target = other(lang);
  // the button speaks the language it switches TO: «EN» / "Switch to English" on the Russian page;
  // the accessible name starts with the visible label (WCAG 2.5.3), so "click EN" works by voice
  const code = t('common.lang.code', target);
  btn.textContent = code;
  btn.lang = target;
  btn.setAttribute('aria-label', `${code} — ${t('common.lang.switch', target)}`);
  btn.title = t('common.lang.switch', target);
}

/**
 * Wire every `.lang-toggle` (one is created next to each `.theme-toggle` if the page has none).
 * A click stores the other language, writes `?lang=` (other query parameters and the hash are
 * kept) and reloads the page.
 */
export function initLangToggle(): void {
  if (typeof document === 'undefined') return;
  const lang = currentLang();

  // a language given in the address becomes the remembered one, so the other pages follow it
  const fromUrl = new URLSearchParams(location.search).get('lang');
  if (isLang(fromUrl)) store(fromUrl);
  // storage unavailable (privacy mode): carry the language in the links between the pages instead
  if (readStored() !== lang) {
    for (const a of document.querySelectorAll<HTMLAnchorElement>('a[href^="./"]')) {
      const u = new URL(a.getAttribute('href')!, location.href);
      if (!/\.html$/.test(u.pathname)) continue;
      u.searchParams.set('lang', lang);
      a.setAttribute('href', `./${u.pathname.split('/').pop()}${u.search}${u.hash}`);
    }
  }

  let buttons = [...document.querySelectorAll<HTMLButtonElement>('.lang-toggle')];
  if (buttons.length === 0) {
    buttons = [...document.querySelectorAll<HTMLElement>('.theme-toggle')].map((theme) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lang-toggle tool-btn';
      theme.before(b);
      return b;
    });
  }
  for (const btn of buttons) {
    labelToggle(btn, lang);
    btn.addEventListener('click', () => {
      const next = other(currentLang());
      store(next);
      const url = new URL(location.href);
      url.searchParams.set('lang', next);
      history.replaceState(history.state, '', url);
      location.reload();
    });
  }
}

/**
 * src/ui/i18n.ts — the API of ARCHITECTURE.md §10, exercised in Node (no DOM; importing it must not
 * throw): LANGS / DEFAULT_LANG, the pure resolveLang (?lang= → stored → 'ru'), currentLang() → 'ru'
 * without a window, t() against the dictionaries, and tu(): identity in English, and in Russian it
 * translates units inside an already formatted string without touching any number — same number
 * tokens (sign, digits, decimal point, exponent) in the same order.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { importRepo, loadDicts, prng } from './helpers.js';

type Lang = 'ru' | 'en';
interface I18n {
  LANGS: readonly Lang[];
  DEFAULT_LANG: Lang;
  resolveLang(search: string, stored: string | null): Lang;
  currentLang(): Lang;
  t(key: string, lang?: Lang): string;
  tu(s: string, lang?: Lang): string;
  applyStatic(root?: unknown): void;
  initLangToggle(): void;
}
type Dict = Record<string, string>;

let I: I18n;
let EN: Dict;
let RU: Dict;

beforeAll(async () => {
  I = await importRepo<I18n>('src/ui/i18n.ts');
  ({ EN, RU } = await loadDicts());
});

describe('exports', () => {
  it('has every function of the contract', () => {
    for (const f of ['resolveLang', 'currentLang', 't', 'tu', 'applyStatic', 'initLangToggle'] as const) {
      expect(typeof I[f], `src/ui/i18n.ts must export function ${f}`).toBe('function');
    }
  });
  it("LANGS = ['ru', 'en'], DEFAULT_LANG = 'ru'", () => {
    expect([...I.LANGS]).toEqual(['ru', 'en']);
    expect(I.DEFAULT_LANG).toBe('ru');
  });
});

describe('resolveLang(search, stored)', () => {
  const cases: Array<[string, string | null, Lang, string]> = [
    ['?lang=en', 'ru', 'en', '?lang= wins over the stored choice'],
    ['?lang=ru', 'en', 'ru', '?lang= wins over the stored choice'],
    ['?W=47.5&lang=en&t=16', 'ru', 'en', '?lang= among other calculator parameters'],
    ['?lang=xx', 'en', 'en', 'invalid ?lang= is skipped → stored'],
    ['?lang=', 'en', 'en', 'empty ?lang= is skipped → stored'],
    ['?lang=xx', null, 'ru', 'invalid ?lang=, nothing stored → ru'],
    ['', 'en', 'en', 'no parameter → stored'],
    ['?W=47.5', 'en', 'en', 'no lang parameter → stored'],
    ['', 'de', 'ru', 'garbage stored → ru'],
    ['', 'garbage', 'ru', 'garbage stored → ru'],
    ['', '', 'ru', 'empty stored → ru'],
    ['', null, 'ru', 'nothing at all → ru'],
  ];
  it.each(cases)('resolveLang(%j, %j) = %j  (%s)', (search, stored, want) => {
    expect(I.resolveLang(search, stored)).toBe(want);
  });
});

describe('currentLang()', () => {
  it("is 'ru' in Node (no window / localStorage)", () => {
    expect(typeof (globalThis as { window?: unknown }).window).toBe('undefined');
    expect(I.currentLang()).toBe('ru');
  });
});

describe('t(key, lang)', () => {
  it('returns the dictionary value for every key in both languages', () => {
    const keys = Object.keys(EN);
    expect(keys.length).toBeGreaterThan(0);
    const bad = keys.filter((k) => I.t(k, 'en') !== EN[k] || I.t(k, 'ru') !== RU[k]);
    expect(bad, 't(key, lang) differs from the dictionary').toEqual([]);
  });
  it("defaults to the current language ('ru' in Node)", () => {
    const k = Object.keys(RU)[0]!;
    expect(I.t(k)).toBe(RU[k]);
  });
  it('throws on an unknown key', () => {
    expect(() => I.t('no.such.key.__i18n_test__', 'en')).toThrow();
    expect(() => I.t('no.such.key.__i18n_test__', 'ru')).toThrow();
  });
});

// ---------------------------------------------------------------------------------------------
// tu(): a corpus of formatted strings like the ones main.ts / spectrum.ts build.

/** Number tokens: optional sign (ASCII or U+2212), digits, decimal part, exponent. */
const NUM = /[−+-]?\d+(?:\.\d+)?(?:e[+−-]?\d+)?/gi;
const nums = (s: string): string[] => s.match(NUM) ?? [];

/** Unit token in the English string → required Russian unit (§10: мЗв/сут, мГр/сут, г/см², МэВ, ГэВ/нукл., Зв). */
const UNITS: Array<{ en: RegExp; ru: string }> = [
  { en: /mSv\/day/, ru: 'мЗв/сут' },
  { en: /mGy\/day/, ru: 'мГр/сут' },
  { en: /g\/cm²/, ru: 'г/см²' },
  { en: /(?<![A-Za-z])MeV\b/, ru: 'МэВ' },
  { en: /GeV\/n\b/, ru: 'ГэВ/нукл.' },
  { en: /(?<![A-Za-z])Sv\b(?!\/)/, ru: 'Зв' },
];

function corpus(): string[] {
  const r = prng(20261206);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
  const fixed = [0, 1e-5, -1e-5, 0.000, 47.5, -0.264, 1.318, 123456.789, -3.2e7, 6.02e23, 1e-12];
  const fmt = (n: number): string => {
    switch (Math.floor(r() * 6)) {
      case 0: return n.toFixed(2);
      case 1: return n.toFixed(3);
      case 2: return n.toPrecision(3);
      case 3: return n.toExponential(2);
      case 4: return (n < 0 ? '−' : '') + Math.abs(n).toFixed(1); // typographic minus
      default: return String(n);
    }
  };
  const rnd = (): number => {
    const k = r();
    if (k < 0.3) return pick(fixed);
    const mag = 10 ** Math.floor(r() * 12 - 6);
    return (r() < 0.3 ? -1 : 1) * r() * mag;
  };
  const pats: Array<() => string> = [
    () => `${fmt(rnd())} mSv/day`,
    () => `± ${fmt(rnd())} mSv/day input uncertainty`,
    () => `${fmt(rnd())} vs ${fmt(rnd())} mSv/day · ${fmt(rnd())}×`,
    () => `${fmt(rnd())} mGy/day`,
    () => `${fmt(rnd())} g/cm²`,
    () => `${fmt(rnd())} MeV`,
    () => `${fmt(rnd())} GeV/n`,
    () => `${fmt(rnd())} Sv`,
    () => `${fmt(rnd())}–${fmt(rnd())} MeV`,
    () => `H = ${fmt(rnd())} mSv/day, D = ${fmt(rnd())} mGy/day at ${fmt(rnd())} g/cm²`,
  ];
  const out = pats.map((p) => p()); // every pattern at least once
  for (let i = 0; i < 400; i++) out.push(pick(pats)());
  out.push('0.000 mSv/day', '1e-5 mGy/day', '−0.5 Sv', '1.00e-5 MeV', '-12 g/cm²');
  return out;
}

describe('tu(s, lang)', () => {
  const C = corpus();

  it('corpus sanity: every string has numbers and an English unit', () => {
    for (const s of C) {
      expect(nums(s).length, s).toBeGreaterThan(0);
      expect(UNITS.some((u) => u.en.test(s)), s).toBe(true);
    }
  });

  it("is the identity in 'en'", () => {
    const bad = C.filter((s) => I.tu(s, 'en') !== s);
    expect(bad, "tu(s, 'en') changed the string").toEqual([]);
  });

  it("in 'ru' keeps every number token, in order (sign, digits, '.', exponent)", () => {
    const bad = C.map((s) => [s, I.tu(s, 'ru')] as const)
      .filter(([s, ru]) => JSON.stringify(nums(s)) !== JSON.stringify(nums(ru)))
      .map(([s, ru]) => `${s}  →  ${ru}`);
    expect(bad, 'numbers changed by tu() — §10: «цифры, знаки и порядок чисел не меняет»').toEqual([]);
  });

  it("in 'ru' replaces the English units with мЗв/сут, мГр/сут, г/см², МэВ, ГэВ/нукл., Зв", () => {
    const bad: string[] = [];
    for (const s of C) {
      const ru = I.tu(s, 'ru');
      for (const u of UNITS) {
        if (!u.en.test(s)) continue;
        if (u.en.test(ru)) bad.push(`${s}  →  ${ru}  (still has ${u.en})`);
        else if (!ru.includes(u.ru)) bad.push(`${s}  →  ${ru}  (missing ${u.ru})`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("defaults to the current language ('ru' in Node)", () => {
    for (const s of C.slice(0, 20)) expect(I.tu(s)).toBe(I.tu(s, 'ru'));
  });
});

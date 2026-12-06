/**
 * Dictionaries src/ui/i18n/en.ts (`EN`) and src/ui/i18n/ru.ts (`RU`) — ARCHITECTURE.md §10:
 *   - identical key sets, no empty / whitespace-only values;
 *   - every RU value is actually Russian (contains Cyrillic) and differs from its EN value, unless
 *     the value has no letters at all (symbols, digits), is a language-button code (`EN` / `RU`:
 *     §10 — the button shows the language it switches to), or the key is in NEUTRAL below;
 *   - the fixed Russian terminology is used wherever the English value has the source term.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { CYRILLIC, loadDicts } from './helpers.js';

type Dict = Record<string, string>;

/**
 * Keys whose value is language-neutral (brand, unit symbol, proper name) and therefore may be the
 * same in both languages and contain no Cyrillic. Every entry needs a reason. An entry that is not
 * a dictionary key fails the test (stale allowlist).
 */
const NEUTRAL: Record<string, string> = {
  // 'key': 'reason',
};

/** Required Russian term (lower-case substring) for each English source term (case-insensitive). */
const TERMS: Array<{ en: RegExp; ru: string }> = [
  { en: /dose[\s-]equivalent/i, ru: 'эквивалентн' },
  { en: /absorbed[\s-]dose/i, ru: 'поглощённ' },
  { en: /stopping[\s-]power/i, ru: 'тормозн' },
  { en: /areal[\s-]density/i, ru: 'поверхностн' },
  { en: /shield/i, ru: 'защит' },
  { en: /mSv\/day/, ru: 'мзв/сут' },
  { en: /mGy\/day/, ru: 'мгр/сут' },
  { en: /g\/cm²/, ru: 'г/см²' },
];

const hasLetter = (s: string): boolean => /\p{L}/u.test(s);
/** §10: `.lang-toggle` shows `EN` in Russian mode and `RU` in English mode — a code, not a word. */
const isLangCode = (s: string): boolean => /^(EN|RU)$/.test(s.trim());
const exempt = (k: string, v: string): boolean => k in NEUTRAL || !hasLetter(v) || isLangCode(v);

let EN: Dict;
let RU: Dict;

beforeAll(async () => {
  ({ EN, RU } = await loadDicts());
});

describe('EN / RU dictionaries', () => {
  it('are non-trivial and have identical key sets', () => {
    expect(Object.keys(EN).length, 'EN dictionary is (nearly) empty').toBeGreaterThan(10);
    const missingInRu = Object.keys(EN).filter((k) => !(k in RU));
    const missingInEn = Object.keys(RU).filter((k) => !(k in EN));
    expect(missingInRu, 'keys in EN but not in RU').toEqual([]);
    expect(missingInEn, 'keys in RU but not in EN').toEqual([]);
  });

  it('have only non-empty string values', () => {
    for (const [name, d] of [['EN', EN], ['RU', RU]] as const) {
      const bad = Object.entries(d)
        .filter(([, v]) => typeof v !== 'string' || v.trim() === '')
        .map(([k]) => k);
      expect(bad, `${name}: empty, whitespace-only or non-string values`).toEqual([]);
    }
  });

  it('the NEUTRAL allowlist names only existing keys, each with a reason', () => {
    const stale = Object.keys(NEUTRAL).filter((k) => !(k in EN) || !(k in RU));
    expect(stale, 'NEUTRAL allowlist entries that are not dictionary keys — remove them').toEqual([]);
    const noReason = Object.entries(NEUTRAL).filter(([, r]) => r.trim().length < 5).map(([k]) => k);
    expect(noReason, 'NEUTRAL entries without a reason').toEqual([]);
  });

  it('every RU value contains Cyrillic (unless letterless, a language code or allowlisted as neutral)', () => {
    const bad = Object.entries(RU)
      .filter(([k, v]) => !exempt(k, v) && !CYRILLIC.test(v))
      .map(([k, v]) => `${k}: ${JSON.stringify(v)}`);
    expect(bad, 'RU values without Cyrillic — not translated? (or add the key to NEUTRAL with a reason)').toEqual([]);
  });

  it('no RU value equals its EN value (unless letterless, a language code or allowlisted as neutral)', () => {
    const same = Object.keys(EN)
      .filter((k) => k in RU && !exempt(k, EN[k]!) && RU[k] === EN[k])
      .map((k) => `${k}: ${JSON.stringify(EN[k])}`);
    expect(same, 'RU value identical to EN value').toEqual([]);
  });

  it('RU uses the fixed terminology wherever the EN value has the source term', () => {
    const bad: string[] = [];
    for (const [k, en] of Object.entries(EN)) {
      const ru = RU[k];
      if (ru === undefined) continue;
      for (const term of TERMS) {
        if (term.en.test(en) && !ru.toLowerCase().includes(term.ru)) {
          bad.push(`${k}: EN has ${term.en} but RU ${JSON.stringify(ru)} lacks «${term.ru}»`);
        }
      }
    }
    expect(bad, 'terminology (ARCHITECTURE.md §10: мЗв/сут, мГр/сут, г/см², …)').toEqual([]);
  });
});

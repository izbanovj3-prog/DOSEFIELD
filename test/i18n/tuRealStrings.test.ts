/**
 * tu() on the strings the site really passes through it (Critic, stage 2, finding 7). The synthetic
 * corpus in i18nApi.test.ts proves the digits are kept; this file proves the Russian result is
 * whole on the real inputs:
 *   - the details of runSelfChecks(W) (src/ui/selfChecks.ts) for three W, computed here;
 *   - the literal text handed to tu() in src/ui/main.ts, and every line of the text report
 *     (buildReportText). Each `${…}` becomes a sample number, or — for a ternary between string
 *     literals — each of its alternatives in turn, so the lines are checked as they are shown.
 * For each: the digits are the same and in the same order, no English word from a stop list is
 * left, and no unit swap is glued to the rest of an English word («нукл.ucleon», «сутay»).
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { importRepo, rd, stripComments } from './helpers.js';

type Tu = (s: string, lang?: 'ru' | 'en') => string;
let tu: Tu;
beforeAll(async () => {
  tu = (await importRepo<{ tu: Tu }>('src/ui/i18n.ts')).tu;
});

const STOP = [
  'the', 'of', 'and', 'or', 'by', 'over', 'at', 'vs', 'max', 'err', 'error', 'mission', 'total', 'limit', 'day', 'days',
  'input', 'uncertainty', 'measured', 'model', 'shield', 'dose', 'from', 'with', 'is', 'are', 'not', 'per', 'behind',
  'within', 'only', 'career', 'exceeds', 'material', 'density', 'areal', 'hydrogen', 'aluminium', 'water', 'energy',
  'peak', 'free', 'space', 'beats', 'all', 'energies', 'quantity', 'ratio', 'depth', 'extrapolated', 'nucleon',
  'generated', 'duration', 'results', 'rate', 'absorbed', 'mean', 'quality', 'organ', 'estimates', 'worst', 'note',
];
const SAMPLE = '1.23';
const digits = (s: string): string[] => s.match(/\d+/g) ?? [];
const words = (s: string): string[] => (s.replace(/<[^>]*>/g, ' ').match(/[A-Za-z]+/g) ?? []).map((w) => w.toLowerCase());

function problems(en: string): string[] {
  const ru = tu(en, 'ru');
  const out: string[] = [];
  if (digits(ru).join(',') !== digits(en).join(',')) out.push(`digits changed: ${digits(en).join(',')} → ${digits(ru).join(',')}`);
  const left = words(ru).filter((w) => STOP.includes(w));
  if (left.length) out.push(`English left: ${[...new Set(left)].join(', ')}`);
  const glued = ru.match(/[А-Яа-яЁё][a-z]+|нукл\.[a-z]+/g);
  if (glued) out.push(`glued: ${glued.join(', ')}`);
  return out.length ? [`${JSON.stringify(en)}\n      → ${JSON.stringify(ru)}\n      ${out.join('; ')}`] : [];
}

// ---- a small scanner for JS string / template literals ------------------------------------------

/** Index after the quoted string starting at `j`. */
function skipQuoted(src: string, j: number): number {
  const q = src[j]!;
  j++;
  while (j < src.length && src[j] !== q) j += src[j] === '\\' ? 2 : 1;
  return j + 1;
}
const unescape = (s: string): string => s.replace(/\\n/g, '\n').replace(/\\(.)/g, '$1');

/** Index after the `}` closing the `${` whose body starts at `j`. */
function skipExpr(src: string, j: number): number {
  let depth = 1;
  while (j < src.length) {
    const c = src[j]!;
    if (c === '`') j = template(src, j).end;
    else if (c === "'" || c === '"') j = skipQuoted(src, j);
    else {
      if (c === '{') depth++;
      if (c === '}' && --depth === 0) return j + 1;
      j++;
    }
  }
  return j;
}

/**
 * The template literal at `i` as every text it can show: a `${…}` that is a ternary between string
 * literals (`${x ? 'a' : 'b'}`) yields each alternative, any other expression yields SAMPLE.
 */
function template(src: string, i: number): { texts: string[]; end: number } {
  let texts = [''];
  let j = i + 1;
  let lit = '';
  const flush = (): void => {
    texts = texts.map((t) => t + unescape(lit));
    lit = '';
  };
  while (j < src.length && src[j] !== '`') {
    if (src[j] === '\\') {
      lit += src.slice(j, j + 2);
      j += 2;
    } else if (src[j] === '$' && src[j + 1] === '{') {
      flush();
      const end = skipExpr(src, j + 2);
      const alts = alternatives(src.slice(j + 2, end - 1));
      texts = texts.flatMap((t) => alts.map((a) => t + a));
      j = end;
    } else lit += src[j++];
  }
  flush();
  return { texts, end: j + 1 };
}

function alternatives(expr: string): string[] {
  // main.ts's signed-percent helper: `fmt(p)` → `+12.3%`
  if (/^\s*fmt\(/.test(expr)) return ['+1.2%'];
  const m = /\?\s*(['"])((?:(?!\1)[^\\]|\\.)*)\1\s*:\s*(['"])((?:(?!\3)[^\\]|\\.)*)\3\s*$/.exec(expr);
  return m ? [unescape(m[2]!), unescape(m[4]!)] : [SAMPLE];
}

/** Literal texts at the top level of src[from, to): quoted strings and templates (expanded). */
function literals(src: string, from: number, to: number): string[] {
  const out: string[] = [];
  for (let j = from; j < to; ) {
    const c = src[j]!;
    if (c === '`') {
      const r = template(src, j);
      out.push(...r.texts);
      j = r.end;
    } else if (c === "'" || c === '"') {
      const end = skipQuoted(src, j);
      out.push(unescape(src.slice(j + 1, end - 1)));
      j = end;
    } else j++;
  }
  return out;
}

/** Index after the `)` matching the `(` at `open`. */
function closeParen(src: string, open: number): number {
  let depth = 0;
  for (let j = open; j < src.length; ) {
    const c = src[j]!;
    if (c === '`') j = template(src, j).end;
    else if (c === "'" || c === '"') j = skipQuoted(src, j);
    else {
      if (c === '(') depth++;
      if (c === ')' && --depth === 0) return j + 1;
      j++;
    }
  }
  throw new Error(`unbalanced parenthesis at ${open}`);
}

const MAIN = stripComments(rd('src/ui/main.ts'));
const callArgs = (src: string, re: RegExp, from = 0, to = src.length): string[] =>
  [...src.slice(from, to).matchAll(re)].flatMap((m) => {
    const open = from + m.index! + m[0].length - 1;
    return literals(src, open + 1, closeParen(src, open) - 1);
  });

describe('tu() on real strings', () => {
  it('scanner sanity', () => {
    const src = "f(`a ${x === 'k' ? 'b' : 'c'} d ${y.toFixed(2)} ${fmt(p)}`, 'e')";
    expect(literals(src, 0, src.length)).toEqual(['a b d 1.23 +1.2%', 'a c d 1.23 +1.2%', 'e']);
  });

  it('self-check details for W = 0, 47.5, 130', async () => {
    const { runSelfChecks } = await importRepo<{ runSelfChecks: (W: number) => Array<{ detail: string }> }>('src/ui/selfChecks.ts');
    const bad = [0, 47.5, 130].flatMap((W) => runSelfChecks(W).flatMap((c) => problems(c.detail)));
    expect(bad).toEqual([]);
  }, 60_000);

  it('the literal text inside every tu(…) call in src/ui/main.ts', () => {
    const texts = callArgs(MAIN, /(?<![\w$.])tu\(/g);
    expect(texts.length, 'no literals found inside tu() calls').toBeGreaterThan(10);
    // whole texts: some rules include their markup (`<th>model</th>`); a bare 'index.x.y' is a t() key
    expect(texts.filter((s) => /[A-Za-z]{2}/.test(s) && !/^[\w.]+$/.test(s)).flatMap(problems)).toEqual([]);
  });

  it('every line of the text report (buildReportText)', () => {
    const start = MAIN.search(/function buildReportText\b/);
    expect(start, 'buildReportText not found in src/ui/main.ts').toBeGreaterThan(0);
    const end = MAIN.indexOf('\n}\n', start);
    const lines = callArgs(MAIN, /\bL\.push\(/g, start, end).filter((s) => /[A-Za-z]{2}/.test(s) && !/^DOSEFIELD - https:/.test(s));
    expect(lines.length).toBeGreaterThan(20);
    expect(lines.flatMap(problems)).toEqual([]);
  });
});

describe('tu() units are whole words (Critic, stage 2, finding 7)', () => {
  it.each([
    ['1.00e+3 MeV/nucleon', '1.00e+3 МэВ/нукл.'],
    ['10 GeV/nucleon', '10 ГэВ/нукл.'],
    ['peak 5 MeV/n.', 'peak 5 МэВ/нукл.'],
    ['30 ± 10 µSv/day', '30 ± 10 мкЗв/сут'],
    ['3.8 µGy/d', '3.8 мкГр/сут'],
    ['0.264 mGy/day', '0.264 мГр/сут'],
    ['600mSv', '600мЗв'],
    ['1.2 Sv', '1.2 Зв'],
    ['Svalbard mSvx MeVs', 'Svalbard mSvx MeVs'],
  ])('%s → %s', (en, ru) => {
    expect(tu(en, 'ru')).toBe(ru);
  });
});

describe('text report keeps its label column (Critic, stage 2, finding 8)', () => {
  it('every RU_TU rule for an 18-character English report label is 18 characters in Russian too', async () => {
    const { RU_TU } = await importRepo<{ RU_TU: ReadonlyArray<readonly [string | RegExp, string]> }>('src/ui/i18n/ru.ts');
    const label = /^[A-Z][A-Za-z0-9 <>()]*:\s+/; // "Daily rate:       " — a label padded to the value column
    const bad: string[] = [];
    let n = 0;
    for (const [from, to] of RU_TU) {
      if (typeof from !== 'string') continue;
      const m = label.exec(from);
      if (!m || m[0].length !== 18) continue;
      n++;
      const ruLabel = /^[^:]*:\s+/.exec(to)?.[0] ?? '';
      if (ruLabel.length !== 18) bad.push(`${JSON.stringify(m[0])} → ${JSON.stringify(ruLabel)} (${ruLabel.length})`);
    }
    expect(n, 'report label rules found').toBeGreaterThan(10);
    expect(bad).toEqual([]);
  });
});

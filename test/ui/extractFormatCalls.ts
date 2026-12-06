/**
 * Extracts every number-formatting expression from a TypeScript source (used by
 * test/ui/formatCalls.test.ts and, once, to write fixtures/format_calls.pre_port.json from
 * `git show 33e3277:src/ui/main.ts`).
 *
 * Two kinds of expression are collected:
 *   - "call": a `.toFixed(…)`, `.toPrecision(…)`, `.toLocaleString(…)` call together with its
 *     receiver (`state.thickness.toFixed(1)`, `(T / 1000).toFixed(T >= 10000 ? 0 : 1)`), or a
 *     `new Intl.NumberFormat(…)` construction (with a directly chained `.format(…)`, if any);
 *     whitespace around member-access dots is dropped;
 *   - "template": the innermost template literal that embeds such a call, whole.
 * Whitespace runs are collapsed to one space. Calls inside comments and inside ordinary string
 * literals are ignored. The scanner is a small hand-written lexer (comments, '…', "…", `…${…}…`,
 * regex literals by the usual previous-token heuristic); it is not a TypeScript parser, but the
 * same extractor is applied to the old and to the new main.ts, so both sides are read alike.
 */

export interface FormatExpressions {
  calls: string[];
  templates: string[];
}

type Kind = 'code' | 'comment' | 'string' | 'template';

interface Lexed {
  kind: Kind[];
  /** [start, endExclusive] of every template literal, including its backticks */
  templates: Array<[number, number]>;
}

const IDENT = /[A-Za-z0-9_$]/;
const REGEX_PREV = new Set(['(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '+', '-', '*', '%', '<', '>', '~', '^']);
const REGEX_PREV_WORDS = new Set(['return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'new', 'delete', 'void', 'throw', 'yield', 'await']);

function lex(src: string): Lexed {
  const kind: Kind[] = new Array(src.length).fill('code');
  const templates: Array<[number, number]> = [];
  // stack of open contexts: 'tpl' = inside template text, number = brace depth inside ${ … }
  const tplStart: number[] = [];
  const braceDepth: number[] = [];
  let i = 0;
  let prevSig = ''; // last significant code char (for the regex heuristic)
  let prevWord = '';

  const mark = (a: number, b: number, k: Kind) => {
    for (let j = a; j < b; j++) kind[j] = k;
  };

  // Scan template text starting just after an opening backtick or a closing `}` of ${…}.
  // Returns the index after the closing backtick, or the index just after `${` (then code resumes).
  const scanTemplateText = (from: number): { end: number; closed: boolean } => {
    let j = from;
    while (j < src.length) {
      const c = src[j];
      if (c === '\\') { j += 2; continue; }
      if (c === '`') return { end: j + 1, closed: true };
      if (c === '$' && src[j + 1] === '{') return { end: j + 2, closed: false };
      j++;
    }
    return { end: src.length, closed: true };
  };

  while (i < src.length) {
    const c = src[i]!;
    const n = src[i + 1];
    if (c === '/' && n === '/') {
      const e = src.indexOf('\n', i);
      const end = e < 0 ? src.length : e;
      mark(i, end, 'comment');
      i = end;
      continue;
    }
    if (c === '/' && n === '*') {
      const e = src.indexOf('*/', i + 2);
      const end = e < 0 ? src.length : e + 2;
      mark(i, end, 'comment');
      i = end;
      continue;
    }
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < src.length && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
      mark(i, j + 1, 'string');
      i = j + 1;
      prevSig = c;
      prevWord = '';
      continue;
    }
    if (c === '/' && (REGEX_PREV.has(prevSig) || prevSig === '' || REGEX_PREV_WORDS.has(prevWord))) {
      // regex literal
      let j = i + 1;
      let inClass = false;
      while (j < src.length && src[j] !== '\n') {
        const d = src[j];
        if (d === '\\') { j += 2; continue; }
        if (d === '[') inClass = true;
        else if (d === ']') inClass = false;
        else if (d === '/' && !inClass) break;
        j++;
      }
      j++;
      while (j < src.length && /[a-z]/.test(src[j]!)) j++;
      mark(i, j, 'string');
      i = j;
      prevSig = '/';
      prevWord = '';
      continue;
    }
    if (c === '`') {
      tplStart.push(i);
      const r = scanTemplateText(i + 1);
      mark(i, r.end, 'template');
      if (r.closed) {
        templates.push([tplStart.pop()!, r.end]);
        prevSig = '`';
      } else {
        braceDepth.push(0);
        prevSig = '{';
      }
      prevWord = '';
      i = r.end;
      continue;
    }
    if (braceDepth.length > 0) {
      if (c === '{') braceDepth[braceDepth.length - 1]!++;
      else if (c === '}') {
        if (braceDepth[braceDepth.length - 1] === 0) {
          // end of ${ … }: back to template text
          braceDepth.pop();
          const r = scanTemplateText(i + 1);
          mark(i, r.end, 'template');
          if (r.closed) {
            templates.push([tplStart.pop()!, r.end]);
            prevSig = '`';
          } else {
            braceDepth.push(0);
            prevSig = '{';
          }
          prevWord = '';
          i = r.end;
          continue;
        }
        braceDepth[braceDepth.length - 1]!--;
      }
    }
    if (!/\s/.test(c)) {
      if (IDENT.test(c)) {
        let j = i;
        while (j < src.length && IDENT.test(src[j]!)) j++;
        prevWord = src.slice(i, j);
        prevSig = 'a';
        i = j;
        continue;
      }
      prevSig = c;
      prevWord = '';
    }
    i++;
  }
  return { kind, templates };
}

const OPEN: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
const CLOSE: Record<string, string> = { '(': ')', '[': ']', '{': '}' };

/** Index of the bracket matching the closing bracket at `i` (scanning left over code chars only). */
function matchLeft(src: string, kind: Kind[], i: number): number {
  const close = src[i]!;
  const open = OPEN[close]!;
  let depth = 0;
  for (let j = i; j >= 0; j--) {
    if (kind[j] !== 'code') continue;
    if (src[j] === close) depth++;
    else if (src[j] === open && --depth === 0) return j;
  }
  return -1;
}

function matchRight(src: string, kind: Kind[], i: number): number {
  const open = src[i]!;
  const close = CLOSE[open]!;
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    if (kind[j] !== 'code') continue;
    if (src[j] === open) depth++;
    else if (src[j] === close && --depth === 0) return j;
  }
  return -1;
}

/** Start index of the receiver chain that ends just before position `dot` (the `.` of `.toFixed`). */
function receiverStart(src: string, kind: Kind[], dot: number): number {
  let j = dot - 1;
  let start = dot;
  const skipWs = () => {
    while (j >= 0 && /\s/.test(src[j]!)) j--;
  };
  skipWs();
  for (;;) {
    const c = src[j];
    if (c === undefined) return start;
    if (c === ')' || c === ']') {
      const m = matchLeft(src, kind, j);
      if (m < 0) return start;
      start = m;
      j = m - 1;
    } else if (c === '!' && j > 0 && /[A-Za-z0-9_$)\]]/.test(src[j - 1]!)) {
      j--; // non-null assertion
      continue;
    } else if (IDENT.test(c)) {
      while (j >= 0 && IDENT.test(src[j]!)) j--;
      start = j + 1;
    } else {
      return start;
    }
    // continue the chain only through `.`, `?.` or a directly adjacent call/index
    let k = j;
    while (k >= 0 && /\s/.test(src[k]!)) k--;
    if (src[k] === '.') {
      j = k - 1;
      if (src[j] === '?') j--;
      skipWs();
      continue;
    }
    const p = src[j];
    if (p !== undefined && (IDENT.test(p) || p === ')' || p === ']') && /[(\[]/.test(src[start]!)) continue;
    return start;
  }
}

const norm = (s: string): string => s.replace(/\s+/g, ' ').trim();
/** Calls additionally drop whitespace around member-access dots (`a\n  .toFixed(1)` → `a.toFixed(1)`). */
const normCall = (s: string): string => norm(s).replace(/ ?(\?)?\. ?(?=[A-Za-z_$])/g, '$1.');

export function extractFormatExpressions(src: string): FormatExpressions {
  const { kind, templates } = lex(src);
  const calls: string[] = [];
  const templateHits = new Set<number>();
  const hits: Array<[number, number]> = [];

  const methodRe = /\.\s*(toFixed|toPrecision|toLocaleString)\s*\(/g;
  for (let m = methodRe.exec(src); m; m = methodRe.exec(src)) {
    const dot = m.index;
    if (kind[dot] !== 'code') continue;
    const paren = dot + m[0].length - 1;
    const end = matchRight(src, kind, paren);
    if (end < 0) continue;
    const start = receiverStart(src, kind, dot);
    calls.push(normCall(src.slice(start, end + 1)));
    hits.push([start, end + 1]);
  }
  const intlRe = /\bIntl\s*\.\s*NumberFormat\s*\(/g;
  for (let m = intlRe.exec(src); m; m = intlRe.exec(src)) {
    if (kind[m.index] !== 'code') continue;
    let start = m.index;
    const before = src.slice(0, start).match(/new\s+$/);
    if (before) start -= before[0].length;
    let end = matchRight(src, kind, m.index + m[0].length - 1);
    if (end < 0) continue;
    const chained = src.slice(end + 1).match(/^\s*\.\s*format\s*\(/);
    if (chained) {
      const e2 = matchRight(src, kind, end + chained[0].length);
      if (e2 > 0) end = e2;
    }
    calls.push(normCall(src.slice(start, end + 1)));
    hits.push([start, end + 1]);
  }

  for (const [a, b] of hits) {
    // innermost template literal that contains the call
    let best = -1;
    for (let t = 0; t < templates.length; t++) {
      const [s, e] = templates[t]!;
      if (s <= a && b <= e && (best < 0 || e - s < templates[best]![1] - templates[best]![0])) best = t;
    }
    if (best >= 0) templateHits.add(best);
  }
  const tpl = [...templateHits].sort((x, y) => templates[x]![0] - templates[y]![0]).map((t) => norm(src.slice(templates[t]![0], templates[t]![1])));
  return { calls, templates: tpl };
}

/** Multiset difference a − b (elements of a not matched one-for-one in b). */
export function multisetMinus(a: string[], b: string[]): string[] {
  const left = new Map<string, number>();
  for (const x of b) left.set(x, (left.get(x) ?? 0) + 1);
  const out: string[] = [];
  for (const x of a) {
    const k = left.get(x) ?? 0;
    if (k > 0) left.set(x, k - 1);
    else out.push(x);
  }
  return out;
}

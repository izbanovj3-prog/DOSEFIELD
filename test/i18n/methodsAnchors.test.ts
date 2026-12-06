/**
 * `methods.html#limitations` must work in both languages (ARCHITECTURE.md §10: «Якоря, на которые
 * ссылаются страницы (#limitations и т. п.), есть на обоих языках»).
 *
 * Why a source-level check: the Methods page is assembled in the browser from `?raw` markdown
 * imports, and these tests run in Node without a DOM or a build. Instead the test reads
 * src/ui/methods.ts and the local modules it imports (comments stripped) and requires that the
 * limitations content is wrapped in an element with id "limitations" in a way that does not depend
 * on the language:
 *   - at least one place sets the id (`id="limitations"` in an HTML string, `.id = 'limitations'`,
 *     or `setAttribute('id', 'limitations')`);
 *   - such a place is language-neutral when neither its statement (text between the surrounding
 *     `;` / `{` / `}`) nor an enclosing `if (…)` / `else` block tests the language (`lang`,
 *     `currentLang`, a quoted 'ru' / 'en'); otherwise there must be places in both branches (a
 *     language-conditional statement with ≥ 2 occurrences, or occurrences under both the `if` and
 *     the `else` of a language test).
 * The heuristic is deliberately simple; a refactor that defeats it should be reviewed by hand.
 * Also: index.html links to ./methods.html#limitations.
 */
import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { ROOT, rd, stripComments } from './helpers.js';

const ANCHOR = /\bid\s*=\s*\\?["'`]limitations\\?["'`]|\.id\s*=\s*["'`]limitations["'`]|setAttribute\(\s*["']id["']\s*,\s*["'`]limitations["'`]\s*\)/g;
const LANG_TEST = /\blang\b|\bLang\b|currentLang|["'`](?:ru|en)["'`]/;

/** methods.ts plus the local .ts modules it imports, transitively (relative imports only). */
function methodsSources(): Array<[string, string]> {
  const seen = new Map<string, string>();
  const visit = (rel: string): void => {
    if (seen.has(rel) || !existsSync(join(ROOT, rel))) return;
    const code = stripComments(rd(rel));
    seen.set(rel, code);
    for (const m of code.matchAll(/(?:^|\n)\s*import\s+(?:[^'"]*?\s+from\s+)?["'](\.{1,2}\/[^'"?]+)["']/g)) {
      const spec = m[1]!.replace(/\.js$/, '.ts');
      const target = normalize(join(dirname(rel), spec.endsWith('.ts') ? spec : `${spec}.ts`));
      if (target.startsWith(join('src', 'ui'))) visit(target);
    }
  };
  visit(join('src', 'ui', 'methods.ts'));
  return [...seen];
}

interface Place {
  /** the statement around the occurrence mentions the language */
  stmtLang: boolean;
  /** innermost enclosing language-conditional block: `${blockStart}:then` / `${ifStart}:else`, or null */
  branch: string | null;
}

/** Classify every anchor occurrence in one source file. */
function anchorPlaces(code: string): Place[] {
  // brace matching (good enough for formatted TS; braces in strings are rare and balanced in templates)
  const openAt: number[] = [];
  const parentOpen = new Map<number, number>(); // position of '{' → position of its matching '}'
  for (let i = 0; i < code.length; i++) {
    if (code[i] === '{') openAt.push(i);
    else if (code[i] === '}') {
      const o = openAt.pop();
      if (o !== undefined) parentOpen.set(o, i);
    }
  }
  const blocks = [...parentOpen].map(([o, c]) => ({ o, c }));
  const places: Place[] = [];
  for (const m of code.matchAll(ANCHOR)) {
    const p = m.index!;
    // statement: back to the previous ';' '{' '}' (skipping template `${…}` braces), forward to the next ';'
    let a = p;
    while (a > 0) {
      const ch = code[a - 1]!;
      if (ch === '}') {
        const blk = blocks.find(({ c }) => c === a - 1);
        if (blk && code[blk.o - 1] === '$') {
          a = blk.o - 1; // jump over ${…}
          continue;
        }
        break;
      }
      if (ch === '{' && code[a - 2] === '$') break; // we are inside a ${…}: its start is the boundary
      if (ch === ';' || ch === '{') break;
      a--;
    }
    let b = code.indexOf(';', p);
    if (b === -1) b = code.length;
    const stmtLang = LANG_TEST.test(code.slice(a, b));
    // enclosing language-conditional block
    let branch: string | null = null;
    const enclosing = blocks.filter(({ o, c }) => o < p && p < c).sort((x, y) => y.o - x.o);
    for (const { o } of enclosing) {
      const head = code.slice(Math.max(0, o - 300), o);
      const ifm = /\bif\s*\(([^{}]*)\)\s*$/.exec(head);
      if (ifm && LANG_TEST.test(ifm[1]!)) {
        branch = `${o}:then`;
        break;
      }
      const elsem = /\}\s*else\s*$/.exec(head);
      if (elsem) {
        const closeOfThen = o - head.length + elsem.index; // position of the '}' before else
        const thenBlock = blocks.find(({ c }) => c === closeOfThen);
        if (thenBlock) {
          const head2 = code.slice(Math.max(0, thenBlock.o - 300), thenBlock.o);
          const if2 = /\bif\s*\(([^{}]*)\)\s*$/.exec(head2);
          if (if2 && LANG_TEST.test(if2[1]!)) {
            branch = `${thenBlock.o}:else`;
            break;
          }
        }
      }
    }
    places.push({ stmtLang, branch });
  }
  return places;
}

/** true when the anchor exists in both languages, per the rule in the header comment. */
function anchorInBothLanguages(places: Place[]): boolean {
  if (places.some((x) => !x.stmtLang && x.branch === null)) return true;
  if (places.filter((x) => x.stmtLang && x.branch === null).length >= 2) return true;
  const ifs = new Map<string, Set<string>>();
  for (const x of places) {
    if (!x.branch) continue;
    const [pos, side] = x.branch.split(':') as [string, string];
    if (!ifs.has(pos)) ifs.set(pos, new Set());
    ifs.get(pos)!.add(side);
  }
  return [...ifs.values()].some((s) => s.size === 2);
}

describe('anchor heuristic (sanity on snippets)', () => {
  const ok = (src: string): boolean => anchorInBothLanguages(anchorPlaces(stripComments(src)));
  it('accepts a language-neutral wrapper', () => {
    expect(ok("const lim = lang === 'ru' ? limRu : extractSection(readme, 'L');\nconst h = lim ? `<section id=\"limitations\">${parse(lim)}</section>` : '';")).toBe(true);
    expect(ok("const s = document.createElement('section');\ns.id = 'limitations';")).toBe(true);
  });
  it('accepts both branches, rejects one branch only', () => {
    expect(ok("const h = lang === 'ru' ? `<section id=\"limitations\">${a}</section>` : `<section id=\"limitations\">${b}</section>`;")).toBe(true);
    expect(ok("const h = lang === 'en' ? `<section id=\"limitations\">${a}</section>` : b;")).toBe(false);
    expect(ok("const h = lang === 'en'\n  ? `<section id=\"limitations\">${a}</section>`\n  : b;")).toBe(false);
    expect(ok("if (lang === 'en') {\n  h = `<section id=\"limitations\">${a}</section>`;\n} else {\n  h = b;\n}")).toBe(false);
    expect(ok("if (lang === 'en') {\n  h = `<section id=\"limitations\">${a}</section>`;\n} else {\n  h = `<section id=\"limitations\">${b}</section>`;\n}")).toBe(true);
  });
  it('rejects no anchor at all and ignores comments', () => {
    expect(ok("// <section id=\"limitations\">\nconst h = `<section>${a}</section>`;")).toBe(false);
  });
});

describe('#limitations anchor on the Methods page', () => {
  it('src/ui/methods.ts wraps the limitations in an element with id="limitations" for both languages', () => {
    const srcs = methodsSources();
    expect(srcs.length, 'src/ui/methods.ts not found').toBeGreaterThan(0);
    const places = srcs.flatMap(([, code]) => anchorPlaces(code));
    expect(places.length, 'no id="limitations" in src/ui/methods.ts or the local modules it imports').toBeGreaterThan(0);
    expect(anchorInBothLanguages(places), 'id="limitations" is set only in one language branch').toBe(true);
  });

  it('methods.ts reads both language sources (METHODS.md + README / METHODS.ru.md + LIMITATIONS.ru.md)', () => {
    const all = methodsSources().map(([, c]) => c).join('\n');
    for (const f of ['METHODS.md', 'README.md', 'METHODS.ru.md', 'LIMITATIONS.ru.md']) {
      expect(all, `src/ui/methods.ts (or a module it imports) must import ${f}`).toMatch(new RegExp(`['"][./]*${f.replace(/\./g, '\\.')}\\?raw['"]`));
    }
  });

  it('index.html links to ./methods.html#limitations', () => {
    expect(rd('index.html')).toMatch(/href\s*=\s*["']\.\/methods\.html#limitations["']/);
  });
});

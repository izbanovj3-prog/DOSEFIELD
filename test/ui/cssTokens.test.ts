/**
 * Every CSS custom property that src/ui/main.ts READS (getPropertyValue / the v('--x') helper /
 * MAT_VAR / SPEC_VAR literals) must be defined in the light :root block of src/ui/styles.css, and
 * the token names fixed by ARCHITECTURE.md §5 must still be read under the same names. Tokens
 * that main.ts only sets on an element (style.setProperty('--x', …)) are not required.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from '../../src/validation/experimentLog.js';
import { allDeclaredTokens, lightRootTokens } from './cssRoot.js';

const mainTs = readFileSync(join(REPO_ROOT, 'src', 'ui', 'main.ts'), 'utf8');
const css = readFileSync(join(REPO_ROOT, 'src', 'ui', 'styles.css'), 'utf8');

/** Contract list, ARCHITECTURE.md §5. */
const CONTRACT_TOKENS = [
  '--panel', '--well', '--edge', '--ink', '--text', '--body', '--dim', '--accent', '--warn', '--mark',
  '--grid', '--grid-faint', '--band', '--al', '--poly', '--water', '--hydrogen', '--methane',
];

function tokensRead(src: string): Set<string> {
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  const setOnly = new Set<number>();
  const setRe = /\.setProperty\(\s*(['"`])(--[A-Za-z0-9_-]+)\1/g;
  for (let m = setRe.exec(code); m; m = setRe.exec(code)) setOnly.add(m.index + m[0].indexOf(m[1]!));
  const out = new Set<string>();
  const litRe = /(['"`])(--[A-Za-z0-9_-]+)\1/g;
  for (let m = litRe.exec(code); m; m = litRe.exec(code)) if (!setOnly.has(m.index)) out.add(m[2]!);
  return out;
}

const read = tokensRead(mainTs);
const light = lightRootTokens(css);

describe('CSS tokens read by src/ui/main.ts', () => {
  it('the reader finds the literals (sanity check on a snippet)', () => {
    const snippet = [
      "const MAT_VAR = { aluminum: '--al' };",
      "const v = (n: string) => cs.getPropertyValue(n); v('--panel'); v(\"--grid-faint\");",
      "el.style.setProperty('--fill', `${pct}%`);",
      "// v('--commented-out')",
    ].join('\n');
    expect([...tokensRead(snippet)].sort()).toEqual(['--al', '--grid-faint', '--panel']);
  });

  it('main.ts still reads every contract token of ARCHITECTURE.md §5 under the same name', () => {
    const missing = CONTRACT_TOKENS.filter((t) => !read.has(t));
    expect(missing).toEqual([]);
  });

  it('every token main.ts reads is defined in the light :root block of styles.css', () => {
    expect(read.size).toBeGreaterThanOrEqual(CONTRACT_TOKENS.length);
    const undefinedTokens = [...read].filter((t) => !light.has(t));
    expect(undefinedTokens, 'read by main.ts but not defined in :root').toEqual([]);
  });

  it('every token main.ts reads is declared somewhere in styles.css, and has a non-empty value in :root', () => {
    const declared = allDeclaredTokens(css);
    for (const t of read) {
      expect(declared.has(t), t).toBe(true);
      expect((light.get(t) ?? '').length, t).toBeGreaterThan(0);
    }
  });
});

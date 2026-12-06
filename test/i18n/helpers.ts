/**
 * Shared helpers for the stage-2 language-switch tests (ARCHITECTURE.md §10).
 *
 * The tests are written from the contract, not from the implementation, and some of the files they
 * check may not exist yet. So implementation modules are loaded with a dynamic `import()` of a
 * computed path: TypeScript does not follow it (the tests typecheck before the implementation lands,
 * and DOM-typed UI code is not pulled into the Node tsconfig), and a missing module becomes a
 * red test with a clear message instead of a collection error.
 *
 * ROOT is derived from this file's own location (two levels up), so the same test files can be
 * copied next to a hand-made fixture tree and run against it unchanged.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export const rd = (...p: string[]): string => readFileSync(join(ROOT, ...p), 'utf8');

/** Import a repository module (path relative to ROOT); fail with a contract message if it is missing. */
export async function importRepo<T = Record<string, unknown>>(rel: string): Promise<T> {
  const abs = join(ROOT, rel);
  if (!existsSync(abs)) {
    throw new Error(`${rel} does not exist — required by ARCHITECTURE.md §10 (stage 2, RU/EN switch)`);
  }
  return (await import(/* @vite-ignore */ pathToFileURL(abs).href)) as T;
}

type Dict = Record<string, string>;
let dictsP: Promise<{ EN: Dict; RU: Dict }> | undefined;
/** EN / RU dictionaries (src/ui/i18n/{en,ru}.ts), loaded once; rejects with a contract message. */
export function loadDicts(): Promise<{ EN: Dict; RU: Dict }> {
  dictsP ??= (async () => {
    const en = await importRepo<{ EN?: Dict }>('src/ui/i18n/en.ts');
    const ru = await importRepo<{ RU?: Dict }>('src/ui/i18n/ru.ts');
    if (!en.EN || typeof en.EN !== 'object') throw new Error('src/ui/i18n/en.ts must export `EN: Record<string, string>`');
    if (!ru.RU || typeof ru.RU !== 'object') throw new Error('src/ui/i18n/ru.ts must export `RU: Record<string, string>`');
    return { EN: en.EN, RU: ru.RU };
  })();
  return dictsP;
}

/** All files under a directory (relative to ROOT) whose name matches `re`. */
export function listFiles(relDir: string, re: RegExp): string[] {
  const out: string[] = [];
  const walk = (abs: string): void => {
    for (const name of readdirSync(abs)) {
      const p = join(abs, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (re.test(name)) out.push(relative(ROOT, p));
    }
  };
  walk(join(ROOT, relDir));
  return out.sort();
}

/** Source with comments removed (block comments, then line comments not preceded by ':' as in URLs). */
export const stripComments = (s: string): string =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

export const CYRILLIC = /[Ѐ-ӿ]/;

/**
 * Reference copy of `extractSection` from src/ui/methods.ts at 2b50466 (before stage 2), verbatim.
 * §10 moves it to src/ui/mdSection.ts; the hash in LIMITATIONS.ru.md is defined over its output, so
 * the moved function must behave exactly like this one (test/i18n/mdSection.test.ts).
 */
export function refExtractSection(md: string, heading: string): string {
  const start = md.indexOf(`#### ${heading}`);
  if (start === -1) return '';
  const rest = md.slice(start + 5 + heading.length);
  const next = rest.search(/\n#{2,4} /); // next heading of depth 2–4
  return `#### ${heading}\n${next === -1 ? rest : rest.slice(0, next)}`;
}

/** Multiset difference, both ways, as sorted readable lists (empty arrays = equal multisets). */
export function multisetDiff(a: readonly string[], b: readonly string[]): { onlyA: string[]; onlyB: string[] } {
  const count = new Map<string, number>();
  for (const x of a) count.set(x, (count.get(x) ?? 0) + 1);
  for (const x of b) count.set(x, (count.get(x) ?? 0) - 1);
  const onlyA: string[] = [];
  const onlyB: string[] = [];
  for (const [k, n] of [...count].sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))) {
    for (let i = 0; i < n; i++) onlyA.push(k);
    for (let i = 0; i < -n; i++) onlyB.push(k);
  }
  return { onlyA, onlyB };
}

/** Small deterministic PRNG (mulberry32) for generated corpora. */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

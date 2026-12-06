/**
 * Minimal reader for the custom-property blocks of src/ui/styles.css: the light theme is the
 * first bare `:root { … }` block (ARCHITECTURE.md §5); `:root[data-theme=dark]` is not it.
 * Comments are stripped first. Not a CSS parser — enough for flat declaration blocks of custom
 * properties.
 */
export type TokenMap = Map<string, string>;

export const stripCssComments = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '');

function blockAfter(css: string, re: RegExp): string | null {
  const m = re.exec(css);
  if (!m) return null;
  const open = m.index + m[0].length - 1; // the `{`
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return css.slice(open + 1, i);
  }
  return null;
}

function declarations(body: string): TokenMap {
  const out: TokenMap = new Map();
  for (const decl of body.split(';')) {
    const m = /^\s*(--[A-Za-z0-9_-]+)\s*:\s*([\s\S]*?)\s*$/.exec(decl);
    if (m) out.set(m[1]!, m[2]!.replace(/\s+/g, ' '));
  }
  return out;
}

/** Custom properties of the light theme: the first `:root {` block (not `:root[data-theme…]`). */
export function lightRootTokens(css: string): TokenMap {
  const body = blockAfter(stripCssComments(css), /:root\s*\{/g);
  if (body === null) throw new Error('styles.css: no bare :root { … } block');
  return declarations(body);
}

/** Custom properties of the dark theme: the first `:root[data-theme=dark] {` block (quotes optional). */
export function darkRootTokens(css: string): TokenMap {
  const body = blockAfter(stripCssComments(css), /:root\[data-theme=["']?dark["']?\]\s*\{/g);
  if (body === null) throw new Error('styles.css: no :root[data-theme=dark] { … } block');
  return declarations(body);
}

/** Every custom property declared anywhere in the stylesheet. */
export function allDeclaredTokens(css: string): Set<string> {
  const out = new Set<string>();
  const re = /(?:^|[;{\s])(--[A-Za-z0-9_-]+)\s*:/g;
  const clean = stripCssComments(css);
  for (let m = re.exec(clean); m; m = re.exec(clean)) out.add(m[1]!);
  return out;
}

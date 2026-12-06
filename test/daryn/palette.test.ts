/**
 * One palette for the site and the stand figures (ARCHITECTURE.md §5): every PALETTE value equals
 * the `--<kebab(key)>` token of the light :root block of src/ui/styles.css, MATERIAL_COLOR points at
 * the material tokens, and the nine fixed colours are exactly the contract hexes.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PALETTE, MATERIAL_COLOR, LINE_COLOR, ROLE_COLOR, FONT_STACK } from '../../src/report/palette.js';
import { REPO_ROOT } from '../../src/validation/experimentLog.js';
import { darkRootTokens, lightRootTokens } from '../ui/cssRoot.js';

const css = readFileSync(join(REPO_ROOT, 'src', 'ui', 'styles.css'), 'utf8');
const light = lightRootTokens(css);

const kebab = (k: string): string => k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const same = (a: string, b: string): boolean => a.replace(/\s+/g, '').toLowerCase() === b.replace(/\s+/g, '').toLowerCase();

/** ARCHITECTURE.md §5 — fixed values. */
const FIXED: Record<string, string> = {
  hydrogen: '#6a4ce2',
  methane: '#f47230',
  poly: '#00a383',
  water: '#257de0',
  al: '#d99500',
  accent: '#1f47b8',
  warn: '#c0261d',
  ok: '#1d7a3c',
  ink: '#12151b',
};
const ALL_KEYS = [...Object.keys(FIXED), 'bg', 'panel', 'text', 'body', 'dim', 'grid', 'gridFaint', 'edge'];

const MATERIAL_TOKEN: Record<keyof typeof MATERIAL_COLOR, string> = {
  aluminum: '--al',
  polyethylene: '--poly',
  water: '--water',
  hydrogen: '--hydrogen',
  methane: '--methane',
};

describe('css :root reader', () => {
  it('takes the bare light :root block, not :root[data-theme=dark], and ignores comments', () => {
    const sample = `/* :root { --x: #000; } */
      :root[data-theme=dark] { --ink: #ffffff; }
      :root { --ink: #12151B; /* note */ --grid-faint: rgba(0, 0, 0, .05); }
      :root { --ink: #999; }`;
    const t = lightRootTokens(sample);
    expect(t.get('--ink')).toBe('#12151B');
    expect(t.get('--grid-faint')).toBe('rgba(0, 0, 0, .05)');
    expect(t.has('--x')).toBe(false);
  });
});

describe('src/report/palette.ts', () => {
  it('has every contract key', () => {
    for (const k of ALL_KEYS) expect(typeof (PALETTE as Record<string, unknown>)[k], k).toBe('string');
  });

  it('the nine fixed colours are exactly the ARCHITECTURE.md §5 hexes', () => {
    for (const [k, hex] of Object.entries(FIXED)) expect((PALETTE as Record<string, string>)[k]!.toLowerCase(), k).toBe(hex);
  });

  it('every PALETTE value equals its --<kebab> token in the light :root block of styles.css', () => {
    const mismatches: string[] = [];
    for (const [k, v] of Object.entries(PALETTE as Record<string, string>)) {
      const token = `--${kebab(k)}`;
      const cssValue = light.get(token);
      if (cssValue === undefined) mismatches.push(`${token}: not defined in :root`);
      else if (!same(cssValue, v)) mismatches.push(`${token}: css ${cssValue} ≠ palette ${v}`);
    }
    expect(mismatches).toEqual([]);
    expect(kebab('gridFaint')).toBe('grid-faint');
  });

  it('MATERIAL_COLOR maps each material to its material token', () => {
    expect(Object.keys(MATERIAL_COLOR).sort()).toEqual(Object.keys(MATERIAL_TOKEN).sort());
    for (const [mat, token] of Object.entries(MATERIAL_TOKEN)) {
      const cssValue = light.get(token);
      expect(cssValue, `${token} in :root`).toBeDefined();
      expect(same(MATERIAL_COLOR[mat as keyof typeof MATERIAL_COLOR], cssValue!), `${mat} ↔ ${token}`).toBe(true);
    }
  });

  it('ROLE_COLOR takes its colours from PALETTE (warning = the red warn, ok = ok)', () => {
    const values = Object.values(PALETTE as Record<string, string>).map((v) => v.toLowerCase());
    for (const role of ['model', 'measurement', 'warning', 'ok'] as const) {
      expect(typeof ROLE_COLOR[role], role).toBe('string');
      expect(values, `ROLE_COLOR.${role}`).toContain(ROLE_COLOR[role].toLowerCase());
    }
    expect(ROLE_COLOR.warning.toLowerCase()).toBe(FIXED.warn);
    expect(ROLE_COLOR.ok.toLowerCase()).toBe(FIXED.ok);
  });

  it('FONT_STACK starts with the site fonts and keeps the documented fallbacks in order', () => {
    expect(FONT_STACK.serif[0]).toBe('Source Serif 4');
    expect(FONT_STACK.ui[0]).toBe('IBM Plex Sans');
    expect(FONT_STACK.mono[0]).toBe('IBM Plex Mono');
    const inOrder = (stack: string[], names: string[]) => {
      const idx = names.map((n) => stack.indexOf(n));
      expect(idx.every((i) => i > 0), `${names.join(' → ')} present in ${stack.join(', ')}`).toBe(true);
      for (let i = 1; i < idx.length; i++) expect(idx[i]!).toBeGreaterThan(idx[i - 1]!);
    };
    inOrder(FONT_STACK.serif, ['Georgia', 'Liberation Serif', 'DejaVu Serif']);
    inOrder(FONT_STACK.ui, ['Segoe UI', 'Liberation Sans', 'DejaVu Sans']);
    inOrder(FONT_STACK.mono, ['Consolas', 'Liberation Mono', 'DejaVu Sans Mono']);
  });
});

/** WCAG 2 relative luminance and contrast ratio of #rrggbb colours. */
function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`not a #rrggbb colour: ${hex}`);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(m[1]!.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe('LINE_COLOR (curve strokes) and the --<material>-line tokens', () => {
  const dark = darkRootTokens(css);
  const lineToken = (mat: keyof typeof MATERIAL_TOKEN): string => `${MATERIAL_TOKEN[mat]}-line`;

  it('contrast helper matches known WCAG values', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 6);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });

  it('LINE_COLOR covers the five materials and equals the light :root --<material>-line tokens', () => {
    expect(Object.keys(LINE_COLOR).sort()).toEqual(Object.keys(MATERIAL_TOKEN).sort());
    for (const mat of Object.keys(MATERIAL_TOKEN) as Array<keyof typeof MATERIAL_TOKEN>) {
      const v = light.get(lineToken(mat));
      expect(v, `${lineToken(mat)} in :root`).toBeDefined();
      expect(same(LINE_COLOR[mat], v!), `${mat}: LINE_COLOR ${LINE_COLOR[mat]} vs css ${v}`).toBe(true);
    }
  });

  it('in the dark theme each --<material>-line equals the dark base token', () => {
    for (const mat of Object.keys(MATERIAL_TOKEN) as Array<keyof typeof MATERIAL_TOKEN>) {
      const base = dark.get(MATERIAL_TOKEN[mat]);
      const ln = dark.get(lineToken(mat));
      expect(base, `${MATERIAL_TOKEN[mat]} in the dark block`).toBeDefined();
      expect(ln, `${lineToken(mat)} in the dark block`).toBeDefined();
      expect(same(ln!, base!), `${lineToken(mat)} ${ln} vs ${MATERIAL_TOKEN[mat]} ${base}`).toBe(true);
    }
  });

  it('every LINE_COLOR has contrast ≥ 3:1 against the light --panel and --bg', () => {
    const grounds = { '--panel': light.get('--panel')!, '--bg': light.get('--bg')! };
    const low: string[] = [];
    for (const [mat, c] of Object.entries(LINE_COLOR))
      for (const [name, g] of Object.entries(grounds)) {
        const r = contrast(c, g);
        if (r < 3) low.push(`${mat} ${c} on ${name} ${g}: ${r.toFixed(2)}:1`);
      }
    expect(low).toEqual([]);
  });

  it('a darkened line keeps the base hue family (same dominant channel as MATERIAL_COLOR)', () => {
    const dominant = (hex: string) => {
      const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      return v.indexOf(Math.max(...v));
    };
    for (const mat of Object.keys(LINE_COLOR) as Array<keyof typeof LINE_COLOR>) expect(dominant(LINE_COLOR[mat]), mat).toBe(dominant(MATERIAL_COLOR[mat]));
  });
});

/**
 * What Fig. 1 actually draws: main.ts strokes every curve with the --<material>-line token at
 * FIG1_CURVE.alpha over the panel. With alpha < 1 the visible colour is the blend, so the contrast
 * is computed on the blend (source-over onto the ground), in both themes, against --panel and --bg.
 */
describe('Fig. 1 curves as drawn (src/ui/main.ts FIG1_CURVE)', () => {
  const mainTs = readFileSync(join(REPO_ROOT, 'src', 'ui', 'main.ts'), 'utf8');
  const decl = /const\s+FIG1_CURVE\s*=\s*\{([^}]*)\}\s*as\s+const/.exec(mainTs);
  const field = (k: string): number => {
    const m = new RegExp(`\\b${k}\\s*:\\s*([0-9.]+)`).exec(decl?.[1] ?? '');
    if (!m) throw new Error(`main.ts FIG1_CURVE.${k} not found`);
    return Number(m[1]);
  };
  const hex = (rgb: number[]): string => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
  const rgbOf = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.trim().slice(i, i + 2), 16));
  const over = (fg: string, bg: string, a: number): string => hex(rgbOf(fg).map((c, i) => a * c + (1 - a) * rgbOf(bg)[i]!));
  const themes = { light: light, dark: new Map([...light, ...darkRootTokens(css)]) };
  const lineToken = (mat: keyof typeof MATERIAL_TOKEN): string => `${MATERIAL_TOKEN[mat]}-line`;

  it('FIG1_CURVE is declared once, and the trace loop uses it (no other alpha for the curves)', () => {
    expect(decl, 'const FIG1_CURVE = { … } as const in main.ts').not.toBeNull();
    expect(mainTs.match(/const\s+FIG1_CURVE\s*=/g)).toHaveLength(1);
    const loop = /\/\/ traces[\s\S]*?ctx\.globalAlpha = 1;/.exec(mainTs);
    expect(loop, 'the Fig. 1 trace loop').not.toBeNull();
    const alphas = [...loop![0].matchAll(/ctx\.globalAlpha\s*=\s*([^;]+);/g)].map((m) => m[1]!.trim());
    expect(alphas).toEqual(['FIG1_CURVE.alpha', '1']);
    expect(loop![0]).toContain('ctx.strokeStyle = LINE[m]');
  });

  it('the per-ion overlays of the spectrum charts stroke the *-line tokens at ION_OVERLAY_ALPHA', () => {
    const m = /const\s+ION_OVERLAY_ALPHA\s*=\s*([0-9.]+)\s*;/.exec(mainTs);
    expect(m, 'const ION_OVERLAY_ALPHA in main.ts').not.toBeNull();
    const calls = [...mainTs.matchAll(/trace\(data\.perIon\[k\][^;]*;/g)].map((x) => x[0]);
    expect(calls).toEqual(['trace(data.perIon[k] ?? [], PAL.specLine[k]!, 1.3, ION_OVERLAY_ALPHA);']);
    expect(mainTs).toMatch(/specLine\[k\] = v\(`\$\{SPEC_VAR\[k\]!\}-line`\)/);
    const alpha = Number(m![1]);
    const low: string[] = [];
    for (const [theme, t] of Object.entries(themes))
      for (const mat of Object.keys(MATERIAL_TOKEN) as Array<keyof typeof MATERIAL_TOKEN>) {
        const g = t.get('--panel')!;
        const r = contrast(over(t.get(lineToken(mat))!, g, alpha), g);
        if (r < 3) low.push(`${theme} ${mat}: ${r.toFixed(2)}:1`);
      }
    expect(low).toEqual([]);
  });

  it('the over-blend helper is right (alpha 0.5 of black on white = #808080)', () => {
    expect(over('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(over('#123456', '#abcdef', 1)).toBe('#123456');
  });

  it('every curve as drawn has ≥ 3:1 against --panel and --bg, light and dark theme', () => {
    const alpha = field('alpha');
    expect(alpha).toBeGreaterThan(0);
    expect(alpha).toBeLessThanOrEqual(1);
    expect(field('selectedWidth')).toBeGreaterThan(field('otherWidth'));
    const low: string[] = [];
    for (const [theme, t] of Object.entries(themes))
      for (const mat of Object.keys(MATERIAL_TOKEN) as Array<keyof typeof MATERIAL_TOKEN>)
        for (const ground of ['--panel', '--bg']) {
          const g = t.get(ground)!;
          // the stroke sits on the panel (the canvas is transparent); against --bg the blend is onto --bg
          const drawn = over(t.get(lineToken(mat))!, g, alpha);
          const r = contrast(drawn, g);
          if (r < 3) low.push(`${theme} ${mat} drawn ${drawn} on ${ground} ${g}: ${r.toFixed(2)}:1`);
        }
    expect(low).toEqual([]);
  });
});

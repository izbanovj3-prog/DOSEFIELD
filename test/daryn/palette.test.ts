/**
 * One palette for the site and the stand figures (ARCHITECTURE.md §5): every PALETTE value equals
 * the `--<kebab(key)>` token of the light :root block of src/ui/styles.css, MATERIAL_COLOR points at
 * the material tokens, and the nine fixed colours are exactly the contract hexes.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PALETTE, MATERIAL_COLOR, ROLE_COLOR, FONT_STACK } from '../../src/report/palette.js';
import { REPO_ROOT } from '../../src/validation/experimentLog.js';
import { lightRootTokens } from '../ui/cssRoot.js';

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

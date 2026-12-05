/**
 * One palette for the site and the stand figures (ARCHITECTURE.md §5).
 *
 * Every PALETTE value is the value of the `--<kebab-case key>` token in the light `:root` block of
 * src/ui/styles.css (`gridFaint` ↔ `--grid-faint`); test/daryn/palette.test.ts compares them. The
 * stand figures are printed on light paper, so only the light theme is mirrored here. Change a
 * colour in styles.css and here together, never one of them.
 *
 * Pure data and string helpers, no imports: safe to use from Node scripts and from the browser.
 */

export const PALETTE = {
  // materials (one colour per material on the site and on the stand)
  hydrogen: '#6a4ce2',
  methane: '#f47230',
  poly: '#00a383',
  water: '#257de0',
  al: '#d99500',
  // roles
  accent: '#1f47b8', // the model / interactive accent
  warn: '#c0261d', // red: only for "failed" and "limit"
  ok: '#1d7a3c',
  ink: '#12151b', // strongest text; measurements
  // ground and text
  bg: '#f4f5f7',
  panel: '#ffffff',
  text: '#232833',
  body: '#3b4250',
  dim: '#5b6372',
  grid: '#e3e6ec',
  gridFaint: '#eef0f4',
  edge: '#e1e4ea',
} as const;

export type MaterialKey = 'hydrogen' | 'methane' | 'polyethylene' | 'water' | 'aluminum';

/** Material keys as used by the physics code (src/dose, data/) → their colour. */
export const MATERIAL_COLOR: Record<MaterialKey, string> = {
  aluminum: PALETTE.al,
  polyethylene: PALETTE.poly,
  water: PALETTE.water,
  hydrogen: PALETTE.hydrogen,
  methane: PALETTE.methane,
};

/**
 * Curve strokes only: the `--<material>-line` tokens of the light :root block in styles.css. Same
 * hue as MATERIAL_COLOR, darker where the base colour has < 3:1 on --panel / --bg (Al, CH₄, PE),
 * so that thin lines stay visible. Chips, legend swatches and fills keep MATERIAL_COLOR.
 */
export const LINE_COLOR: Record<MaterialKey, string> = {
  aluminum: '#b37b00',
  polyethylene: '#00977a',
  water: '#257de0',
  hydrogen: '#6a4ce2',
  methane: '#e7560c',
};

/** Colour by meaning in the stand figures: model vs measurement, and the two verdict colours. */
export const ROLE_COLOR = {
  model: PALETTE.accent,
  measurement: PALETTE.ink,
  warning: PALETTE.warn,
  ok: PALETTE.ok,
} as const;

/**
 * Font families, first choice first. The site loads IBM Plex Sans / Mono and Source Serif 4 from
 * Google Fonts; a Node renderer (@napi-rs/canvas) has them only if the author placed TTF/OTF files
 * in the git-ignored fonts/ folder. Otherwise it falls back to the Windows families (Georgia,
 * Segoe UI, Consolas) and then to Liberation and DejaVu, which are installed on common Linux
 * images and cover Cyrillic, so Russian captions never fall into tofu.
 */
export const FONT_STACK: { serif: string[]; ui: string[]; mono: string[] } = {
  serif: ['Source Serif 4', 'Georgia', 'Liberation Serif', 'DejaVu Serif'],
  ui: ['IBM Plex Sans', 'Segoe UI', 'Liberation Sans', 'DejaVu Sans'],
  mono: ['IBM Plex Mono', 'Consolas', 'Liberation Mono', 'DejaVu Sans Mono'],
};

const GENERIC: Record<keyof typeof FONT_STACK, string> = { serif: 'serif', ui: 'sans-serif', mono: 'monospace' };

/** CSS/canvas font shorthand for a stack, e.g. canvasFont('ui', 24, 600) → `600 24px "IBM Plex Sans", …, sans-serif`. */
export function canvasFont(kind: keyof typeof FONT_STACK, sizePx: number, weight: number | 'normal' = 'normal'): string {
  const families = FONT_STACK[kind].map((f) => `"${f}"`).join(', ');
  return `${weight === 'normal' ? '' : `${weight} `}${sizePx}px ${families}, ${GENERIC[kind]}`;
}

/** The first family of a stack that the renderer actually has (e.g. GlobalFonts.families names). */
export function firstAvailable(kind: keyof typeof FONT_STACK, available: Iterable<string>): string {
  const have = new Set(available);
  return FONT_STACK[kind].find((f) => have.has(f)) ?? GENERIC[kind];
}

/**
 * One entry of figures/stand/figures.json, written by standFigures.ts and read at build time by the
 * Evidence page (src/ui/evidence.ts). Declared here, not in standFigures.ts, because this module has
 * no imports: the browser code can import the type without pulling the Node generator in.
 */
export interface ManifestEntry {
  n: number;
  file: string;
  title: string;
  caption: string;
  width: number;
  height: number;
  sources: string[];
}

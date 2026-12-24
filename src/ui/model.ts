/**
 * What the views draw: a snapshot of the calculator, published by main.ts after every change.
 *
 * Nothing here computes a dose. `cur` is the readout main.ts shows, `curves` are the worker's
 * dose-vs-thickness nodes, `spectrum` and `val` are the worker's answers. How the views read them
 * is in reading.ts.
 */
import { beyondHalfInteracted } from '../validation/applicability.js';
import { cm } from './reading.js';
import type { Mat } from './reading.js';
import type { CurveSeries } from './dose.worker.js';
import type { SpectrumData } from './spectrum.js';
import type { ValidationSummary } from '../validation/validationSummary.js';

export * from './reading.js';

export interface Slab { material: Mat; thickness: number }

export interface Model {
  /** outermost first: one layer, or two */
  layers: Slab[];
  W: number;
  mode: 'primaries' | 'fragmentation';
  duration: number;
  /** true while the numbers on screen belong to an earlier configuration */
  stale: boolean;
  cur: { H: number; D: number; Q: number } | null;
  /** relative input uncertainty, from src/validation/uncertainty.ts through the worker */
  bandRel: number;
  /** dose vs areal density of a single layer of each material, at the current W and nuclear model */
  curves: CurveSeries | null;
  /** the same curves at solar minimum without fragmentation: the talk's fixed scenario */
  reference: CurveSeries | null;
  spectrum: SpectrumData | null;
  /** solar modulation the spectrum belongs to: it can lag one request behind `W` */
  spectrumW: number | null;
  val: ValidationSummary | null;
}

// ---- the store: main.ts publishes, the views listen ------------------------------------------
let now: Model | null = null;
let frame = 0;
const listeners: ((m: Model) => void)[] = [];
/** The latest snapshot, or null before the first one. */
export const model = (): Model | null => now;
/** Called by main.ts after every change; listeners run once per frame with the latest snapshot. */
export function publish(m: Model): void {
  now = m;
  frame ||= requestAnimationFrame(() => {
    frame = 0;
    for (const f of listeners) f(now!);
  });
}
export function onModel(f: (m: Model) => void): void {
  listeners.push(f);
  if (now) f(now);
}

// ---- the stack as a whole ----------------------------------------------------------------------
export const total = (m: Model): number => m.layers.reduce((a, l) => a + l.thickness, 0);
export const totalCm = (m: Model): number => m.layers.reduce((a, l) => a + cm(l.material, l.thickness), 0);
export const stackRough = (m: Model): boolean => beyondHalfInteracted(m.layers);

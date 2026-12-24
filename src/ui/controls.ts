/**
 * The words and gestures that change the calculation from inside the views.
 *
 * There is one source of truth, the calculator in main.ts: everything here presses its buttons and
 * moves its sliders, exactly as a click on them would, and reads the result back from the snapshot.
 */
import { t, tf } from './i18n.js';
import { MATS } from './model.js';
import type { Mat, Model } from './model.js';
import { nameOf } from './figures.js';

export const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
export type SliderId = 'thickness' | 'thickness2' | 'wSlider' | 'duration';
export const LAYER_SLIDER = ['thickness', 'thickness2'] as const;
const LAYER_SEG = ['materialSeg', 'material2Seg'] as const;

const press = (selector: string): void => document.querySelector<HTMLButtonElement>(selector)?.click();
export const setMaterial = (layer: number, m: string): void => press(`#${LAYER_SEG[layer]!} button[data-mat="${m}"]`);
export const setMode = (mode: string): void => press(`#modeSeg button[data-mode="${mode}"]`);
export const addLayer = (): void => press('#addLayer');
export const removeInner = (): void => press('.layer-remove[data-remove="2"]');
/** The range input clamps the value and snaps it to its own step; its own handler does the rest. */
export function slide(id: SliderId, v: number): void {
  const s = byId<HTMLInputElement>(id);
  const before = s.value;
  s.value = String(v);
  if (s.value !== before) s.dispatchEvent(new Event('input'));
}
/** One arrow key, Page or Home/End press on a slider-like element; null when the key is not one of them. */
export function keyStep(e: KeyboardEvent, id: SliderId, big: number): number | null {
  const s = byId<HTMLInputElement>(id);
  const v = parseFloat(s.value);
  const step = parseFloat(s.step);
  const k = {
    ArrowRight: v + step, ArrowUp: v + step, ArrowLeft: v - step, ArrowDown: v - step,
    PageUp: v + big, PageDown: v - big, Home: parseFloat(s.min), End: parseFloat(s.max),
  }[e.key];
  return k ?? null;
}

// ---- the configuration in words ------------------------------------------------------------
export const wordsW = (W: number): string => (W === 0 ? t('ed.W.min') : W === 130 ? t('ed.W.max') : tf('ed.W.mid', { w: W }));
export const wordsMode = (m: Model['mode']): string => t(`ed.mode.${m}`);
export const wordsT = (v: number): string => tf('ed.t', { t: v });
/** "10 g/cm² of aluminium, at solar minimum, without fragmentation" */
export function contextOf(m: Model): string {
  const [a, b] = m.layers;
  const common = { t1: wordsT(a!.thickness), m1: nameOf(a!.material), W: wordsW(m.W), mode: wordsMode(m.mode) };
  return b ? tf('ed.context.two', { ...common, t2: wordsT(b.thickness), m2: nameOf(b.material) }) : tf('ed.context.one', common);
}

// ---- inline controls -----------------------------------------------------------------------
type Option = [value: string, label: string];
/** A word that opens the browser's own list: a transparent <select> lies over the styled text. */
export function pick(label: string, onpick: (v: string) => void): { el: HTMLElement; set(value: string, options: Option[], text?: string): void } {
  const el = document.createElement('label');
  el.className = 'pick';
  const word = document.createElement('span');
  word.setAttribute('aria-hidden', 'true');
  const sel = document.createElement('select');
  sel.setAttribute('aria-label', label);
  sel.autocomplete = 'off';
  sel.addEventListener('change', () => onpick(sel.value));
  el.append(word, sel);
  let have = '';
  return {
    el,
    set(value, options, text) {
      const want = JSON.stringify(options);
      if (want !== have) {
        have = want;
        sel.replaceChildren(...options.map(([v, l]) => new Option(l, v)));
      }
      sel.value = value;
      word.textContent = text ?? options.find((o) => o[0] === value)?.[1] ?? value;
    },
  };
}
export const materialOptions = (word: (m: Mat) => string): Option[] => MATS.map((m) => [m, word(m)]);
/** Every tenth step of W, and the current value when a link or the slider set another one. */
export function wOptions(W: number): Option[] {
  const v = new Set([W, ...Array.from({ length: 14 }, (_, i) => i * 10)]);
  return [...v].sort((a, b) => a - b).map((w) => [String(w), wordsW(w)]);
}
export const modeOptions = (): Option[] => (['primaries', 'fragmentation'] as const).map((m) => [m, wordsMode(m)]);

/** A number in the text that is dragged sideways or moved with the arrow keys. */
export function scrub(id: SliderId, label: string): { el: HTMLElement; set(v: number, text: string): void } {
  const el = document.createElement('span');
  el.className = 'scrub';
  el.tabIndex = 0;
  el.setAttribute('role', 'slider');
  el.setAttribute('aria-label', label);
  const s = byId<HTMLInputElement>(id);
  el.setAttribute('aria-valuemin', s.min);
  el.setAttribute('aria-valuemax', s.max);
  let from: { x: number; v: number } | null = null;
  el.addEventListener('pointerdown', (e) => {
    from = { x: e.clientX, v: parseFloat(s.value) };
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (from) slide(id, from.v + Math.round((e.clientX - from.x) / 7) * parseFloat(s.step));
  });
  for (const k of ['pointerup', 'pointercancel'] as const) el.addEventListener(k, () => { from = null; });
  el.addEventListener('keydown', (e) => {
    const v = keyStep(e, id, 5);
    if (v === null) return;
    e.preventDefault();
    slide(id, v);
  });
  return {
    el,
    set(v, text) {
      el.textContent = text;
      el.setAttribute('aria-valuenow', String(v));
      el.setAttribute('aria-valuetext', text);
    },
  };
}

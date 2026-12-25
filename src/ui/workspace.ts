/**
 * Workspace: the configuration as a sentence whose blue words are controls, and the dose figure
 * that can be dragged. The numbers beside them are main.ts's own readouts (index.html, #results).
 */
import { t, tf, whole } from './i18n.js';
import { CURVE_END, MATS, at, cm, isRough, roughFrom, stackRough, total } from './model.js';
import type { Model } from './model.js';
import { dose, icrp, nameOf, sym } from './figures.js';
import type { DoseScale } from './figures.js';
import {
  LAYER_SLIDER, addLayer, byId, contextOf, keyStep, materialOptions, modeOptions, pick, removeInner, scrub, setMaterial, setMode, slide,
  wOptions, wordsT,
} from './controls.js';

// ---- the sentence --------------------------------------------------------------------------
type Word = { el: HTMLElement; paint(m: Model): void };
function word(name: string): Word {
  const layer = name.endsWith('2') ? 1 : 0;
  if (name.startsWith('t')) {
    const s = scrub(LAYER_SLIDER[layer], tf('shield.layer.t.aria', { n: layer + 1 }));
    return { el: s.el, paint: (m) => s.set(m.layers[layer]!.thickness, wordsT(m.layers[layer]!.thickness)) };
  }
  if (name.startsWith('m1') || name.startsWith('m2')) {
    const p = pick(tf('shield.layer.m.aria', { n: layer + 1 }), (v) => setMaterial(layer, v));
    return { el: p.el, paint: (m) => p.set(m.layers[layer]!.material, materialOptions(nameOf)) };
  }
  if (name === 'W') {
    const p = pick(t('index.w.label'), (v) => slide('wSlider', Number(v)));
    return { el: p.el, paint: (m) => p.set(String(m.W), wOptions(m.W)) };
  }
  const p = pick(t('index.mode.label'), setMode);
  return { el: p.el, paint: (m) => p.set(m.mode, modeOptions()) };
}
let words: Word[] = [];
let built = 0; // number of layers the sentence was built for
function sentence(m: Model): void {
  if (built !== m.layers.length) {
    built = m.layers.length;
    words = [];
    const host = byId('sentence');
    host.replaceChildren();
    // "{word}," keeps its comma: a line must not start with one
    const template = t(built === 2 ? 'ed.sentence.two' : 'ed.sentence.one');
    let from = 0;
    for (const hit of template.matchAll(/\{(\w+)\}([,.]?)/g)) {
      host.append(template.slice(from, hit.index));
      const w = word(hit[1]!);
      words.push(w);
      const keep = document.createElement('span');
      keep.className = 'nb';
      keep.append(w.el, hit[2]!);
      host.append(keep);
      from = hit.index + hit[0].length;
    }
    host.append(template.slice(from));
    byId('sentenceLayer').textContent = t(built === 2 ? 'ws.layer.removeInner' : 'ws.layer.add');
  }
  for (const w of words) w.paint(m);
}

// ---- the figure ----------------------------------------------------------------------------
let scale: DoseScale | null = null;
let drag: { layer: number; max: number } | null = null;
let last: Model | null = null;

function caption(m: Model): string {
  const [a, b] = m.layers;
  if (total(m) === 0) return t('ed.cap.zero');
  const one = { t1: a!.thickness, m1: nameOf(a!.material), cm1: cm(a!.material, a!.thickness).toFixed(2) };
  if (b) return tf('ed.cap.two', { ...one, t2: b.thickness, m2: nameOf(b.material), cm2: cm(b.material, b.thickness).toFixed(2) });
  return tf('ed.cap.one', { ...one, rough1: roughFrom(a!.material) });
}
function figure(m: Model): void {
  const el = byId('doseFig');
  scale = dose(el, m, { stale: m.stale, xMax: drag?.max }) ?? scale;
  el.setAttribute('aria-valuenow', String(m.layers[0]!.thickness));
  el.setAttribute('aria-valuetext', contextOf(m));
  byId('doseCap').textContent = whole(caption(m));
}
/** Areal density under the pointer. */
const under = (e: PointerEvent): number => {
  const x = e.clientX - byId('doseFig').getBoundingClientRect().left;
  return Math.max(0, Math.min(scale!.max, ((x - scale!.x0) / (scale!.x1 - scale!.x0)) * scale!.max));
};
function dragTo(e: PointerEvent): void {
  const m = last!;
  const t2 = m.layers[1]?.thickness ?? 0;
  const v = under(e);
  // the axis stays put while the pointer is down, so the whole stack has to fit on it
  if (drag!.layer === 0) slide('thickness', Math.min(v, drag!.max - t2));
  else slide('thickness2', v - m.layers[0]!.thickness);
}
function tip(e: PointerEvent): void {
  const box = byId('doseTip');
  const c = last?.curves;
  const v = scale && c ? under(e) : CURVE_END + 1;
  box.hidden = !c || last!.stale || v > CURVE_END;
  if (box.hidden) return;
  const head = document.createElement('p');
  head.textContent = wordsT(Number(v.toFixed(1)));
  box.replaceChildren(head, ...MATS.map((x) => {
    const row = document.createElement('div');
    row.className = last!.layers[0]!.material === x && last!.layers.length === 1 ? 'on' : '';
    const n = document.createElement('span');
    n.textContent = sym(x);
    const h = document.createElement('b');
    h.textContent = at(c![x]!, v).toFixed(2);
    h.classList.toggle('ro', isRough(x, v));
    row.append(n, h);
    return row;
  }));
  const fig = byId('doseFig');
  const x = e.clientX - fig.getBoundingClientRect().left;
  box.style.left = `${x > fig.clientWidth / 2 ? x - box.offsetWidth - 16 : x + 16}px`;
}
function bindFigure(): void {
  const el = byId('doseFig');
  let touch: { x: number; y: number } | null = null;
  const start = (e: PointerEvent): void => {
    const [a, b] = last!.layers;
    const v = under(e);
    drag = { layer: b && Math.abs(v - a!.thickness - b.thickness) <= Math.abs(v - a!.thickness) ? 1 : 0, max: scale!.max };
    el.setPointerCapture(e.pointerId);
    byId('doseTip').hidden = true;
    dragTo(e);
  };
  el.addEventListener('pointerdown', (e) => {
    if (!scale || !last?.curves || e.button !== 0) return;
    if (e.pointerType === 'mouse') start(e);
    else touch = { x: e.clientX, y: e.clientY }; // a finger may be about to scroll the page
  });
  el.addEventListener('pointermove', (e) => {
    if (touch && Math.abs(e.clientX - touch.x) > 6) { touch = null; start(e); }
    else if (drag) dragTo(e);
    else if (!touch && e.pointerType === 'mouse') tip(e);
  });
  el.addEventListener('pointerup', (e) => {
    if (touch) start(e); // a tap sets the thickness too
    end();
  });
  const end = (): void => { drag = null; touch = null; if (last) figure(last); };
  el.addEventListener('pointercancel', end);
  el.addEventListener('pointerleave', () => { byId('doseTip').hidden = true; });
  el.addEventListener('keydown', (e) => {
    const v = keyStep(e, 'thickness', 5);
    if (v === null) return;
    e.preventDefault();
    slide('thickness', v);
  });
}

export function initWorkspace(): void {
  bindFigure();
  byId('sentenceLayer').addEventListener('click', () => (last?.layers.length === 2 ? removeInner() : addLayer()));
}
export function paintWorkspace(m: Model, resized: boolean): void {
  last = m;
  sentence(m);
  figure(m);
  byId('results').dataset.rough = String(stackRough(m));
  const care = byId('careNote');
  care.hidden = !m.val;
  if (m.val) care.textContent = tf('ed.care', { rH: `${m.val.rad.ratioH.toFixed(2)}×` });
  if (resized) icrp(byId('icrpFig'));
}

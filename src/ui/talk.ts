/**
 * Presentation mode: four steps told with the calculator's own numbers. The first three are the
 * solar-minimum curves without fragmentation (always calculated at start-up), the last is the live
 * MSL/RAD comparison. The scenario is fixed so that a talk does not depend on what was set before.
 */
import { t, tf } from './i18n.js';
import { at, cm, isRough } from './model.js';
import type { Mat, Model } from './model.js';
import { dose, ratio } from './figures.js';
import { byId } from './controls.js';

const STEPS: { mat: Mat; t: number; rad?: true }[] = [
  { mat: 'aluminum', t: 0 }, { mat: 'aluminum', t: 10 }, { mat: 'polyethylene', t: 10 }, { mat: 'aluminum', t: 0, rad: true },
];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let step = 0;
let moving = 0;
let last: Model | null = null;

function figure(m: Model, depth: number, settled: boolean): void {
  const s = STEPS[step]!;
  const el = byId('talkFig');
  const fs = el.clientWidth < 560 ? 13 : Math.min(22, 13 + el.clientWidth / 130);
  if (s.rad) {
    if (m.val) ratio(el, m.val, { fs, zone: false });
    return;
  }
  dose(el, { layers: [{ material: s.mat, thickness: s.t }], curves: m.reference, cur: null, bandRel: m.bandRel }, { fs, at: depth, tag: settled, slab: fs * 4.2 });
}
/** `number` is the step the number belongs to: while the shield still grows, the step before. */
function say(m: Model, number = step): void {
  const s = STEPS[number]!;
  const c = m.reference;
  const value = s.rad ? m.val?.rad.model.H : c ? at(c[s.mat]!, s.t) : undefined;
  const out = byId('talkValue');
  if (value === undefined || !c) {
    byId('talkQ').textContent = t('talk.pending');
    out.textContent = '—';
    byId('talkNote').textContent = '';
    return;
  }
  const al = STEPS[1]!;
  const vars = {
    alcm: cm('aluminum', al.t).toFixed(1), alcut: ((1 - at(c.aluminum!, al.t) / at(c.aluminum!, 0)) * 100).toFixed(0),
    pecm: cm('polyethylene', al.t).toFixed(1),
    radH: m.val?.rad.measured.H.toFixed(2) ?? '', cruiseT: m.val?.cruiseShield ?? '', rH: `${m.val?.rad.ratioH.toFixed(2)}×`,
  };
  byId('talkQ').textContent = tf(`talk.x${step + 1}`, vars);
  byId('talkNote').textContent = tf(`talk.n${step + 1}`, vars);
  out.textContent = value.toFixed(2);
  out.classList.toggle('ro', !s.rad && isRough(s.mat, s.t));
}

function go(n: number): void {
  if (!last || n < 0 || n >= STEPS.length || n === step) return;
  const from = STEPS[step]!;
  step = n;
  const to = STEPS[step]!;
  for (const b of byId('talkSteps').querySelectorAll('button')) b.setAttribute('aria-pressed', String(Number(b.dataset.step) === step));
  cancelAnimationFrame(moving);
  const m = last;
  const still = calm.matches || from.rad || to.rad || !m.reference || from.t === to.t;
  if (still) { say(m); figure(m, to.t, true); return; }
  // the shield grows; the number changes only when it arrives at a calculated point
  say(m, STEPS.indexOf(from));
  const t0 = performance.now();
  const start = from.t;
  const run = (now: number): void => {
    const k = Math.min(1, (now - t0) / 1100);
    const e = 1 - (1 - k) ** 3;
    figure(m, start + (to.t - start) * e, k === 1);
    if (k < 1) moving = requestAnimationFrame(run);
    else say(m);
  };
  moving = requestAnimationFrame(run);
}

export function initTalk(isOpen: () => boolean): void {
  const stage = byId('talkStage');
  byId('talkSteps').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-step]');
    if (b) go(Number(b.dataset.step));
  });
  window.addEventListener('keydown', (e) => {
    if (!isOpen() || e.altKey || e.ctrlKey || e.metaKey) return;
    const d = ({ ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 } as Record<string, number>)[e.key];
    if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(STEPS.length - 1);
    else if (d) go(step + d);
    else return;
    e.preventDefault();
  });
  const full = byId<HTMLButtonElement>('talkFull');
  full.hidden = !document.fullscreenEnabled;
  full.addEventListener('click', () => {
    (document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen()).catch(() => { full.hidden = true; });
  });
  document.addEventListener('fullscreenchange', () => {
    full.textContent = t(document.fullscreenElement ? 'talk.exit' : 'talk.full');
    window.dispatchEvent(new Event('resize'));
  });
}
export function paintTalk(m: Model): void {
  last = m;
  cancelAnimationFrame(moving);
  say(m);
  figure(m, STEPS[step]!.t, true);
}

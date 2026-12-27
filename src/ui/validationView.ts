/**
 * Model & validation: the live MSL/RAD comparison in words, the pre-registered predictions with
 * their verdicts, what the model leaves out, and evidence group E (no experimental validation). Groups
 * A to D with their acceptance criteria are rendered by main.ts.
 *
 * Predictions come from the committed evidence/daryn/hypotheses.json; comparison values from
 * computeValidationSummary() through the worker. Nothing is typed in except the cited neutron
 * measurement, which is part of the dictionary text (Köhler et al. 2015).
 */
import hypothesesRaw from '../../evidence/daryn/hypotheses.json?raw';
import { t, tf, whole } from './i18n.js';
import { roughFrom } from './model.js';
import type { Model } from './model.js';
import { ratio } from './figures.js';
import { byId } from './controls.js';

interface Hypothesis { id: string; verdict: 'confirmed' | 'falsified' | 'no-data'; posthoc: boolean; details: Record<string, unknown> }
const LIMITS = 7;
const cells: HTMLElement[] = []; // third column, filled again when the comparison arrives

export function initValidationView(): void {
  const all = JSON.parse(hypothesesRaw) as Hypothesis[];
  const num = (id: string, key: string): number => Number(all.find((h) => h.id === id)?.details[key]);
  const vars = {
    p1min: (num('P1', 'minPreservedFraction_independent') * 100).toFixed(1), p1need: (num('P1', 'threshold') * 100).toFixed(0),
    p2n: num('P2', 'n') * 2, p2max: num('P2', 'maxD_mc_correlated').toFixed(3), p2rad: num('P2', 'measuredD').toFixed(3),
  };
  byId('preregList').replaceChildren(...all.filter((h) => !h.posthoc).map((h) => {
    const li = document.createElement('li');
    li.dataset.verdict = h.verdict;
    const v = document.createElement('p');
    v.className = 'verdict-word';
    v.textContent = t(`val.pre.${h.verdict}`);
    const title = document.createElement('h3');
    title.textContent = t(`val.pre.${h.id}.h`);
    const p = document.createElement('p');
    p.textContent = whole(tf(`val.pre.${h.id}.p`, vars));
    li.append(v, title, p);
    return li;
  }));
  byId('limRows').replaceChildren(...Array.from({ length: LIMITS }, (_, i) => {
    const tr = document.createElement('tr');
    const cell = (tag: 'th' | 'td', col: 'a' | 'b' | 'c', head: string): HTMLElement => {
      const x = document.createElement(tag);
      if (tag === 'th') (x as HTMLTableCellElement).scope = 'row';
      x.dataset.label = head;
      x.textContent = t(`val.lim.${i + 1}.${col}`);
      return x;
    };
    const size = cell('td', 'c', t('val.lim.c3'));
    size.textContent = '—';
    cells.push(size);
    tr.append(cell('th', 'a', t('val.lim.c1')), cell('td', 'b', t('val.lim.c2')), size);
    return tr;
  }));
}

export function paintValidation(m: Model): void {
  const d = m.val;
  if (!d) return;
  const r = d.rad;
  byId('valLead').textContent = whole(tf('val.p', { cruiseW: Number(d.cruiseW.toFixed(2)), cruiseT: d.cruiseShield }));
  byId('whyQuality').textContent = tf('val.why.2', { modelQ: r.model.Q.toFixed(2), radQ: r.measured.Q.toFixed(2) });
  ratio(byId('ratioFig'), d);
  byId('valExpText').textContent = whole(tf('ws.val.exp.p', { rD: `${r.ratioD.toFixed(2)}×`, sD: ((r.measured.D - r.model.D) / d.radSigma.D).toFixed(1) }));
  const vars = {
    rD: `${r.ratioD.toFixed(2)}×`, hLo: r.H_lo.toFixed(2), hHi: r.H_hi.toFixed(2),
    lAl: roughFrom('aluminum'), lW: roughFrom('water'), lPE: roughFrom('polyethylene'), lCH4: roughFrom('methane'), lH2: roughFrom('hydrogen'),
  };
  cells.forEach((c, i) => { c.textContent = whole(tf(`val.lim.${i + 1}.c`, vars)); });
}

/** Analytics: what the calculated curves and spectrum say, in words and small figures around Fig. 1–4. */
import { t, tf } from './i18n.js';
import { CURVE_END, MATS, at, bestSaving, ionShares, isRough, roughFrom, total } from './model.js';
import type { Mat, Model, Quantity } from './model.js';
import { ION_COLOR, decimals, dose, ions, mini } from './figures.js';
import { byId, contextOf, setMaterial, slide, wordsMode, wordsW } from './controls.js';

const SCALE_MSV = 600; // the mark of main.ts's career bar: for scale only, another quantity
const minis = new Map<Mat, { button: HTMLButtonElement; value: HTMLElement; chart: HTMLElement }>();

export function initAnalytics(): void {
  const host = byId('minis');
  for (const m of MATS) {
    const button = document.createElement('button');
    button.type = 'button';
    const name = document.createElement('span');
    name.textContent = t(`mat.${m}`);
    const value = document.createElement('b');
    const chart = document.createElement('div');
    chart.className = 'ch';
    button.append(name, value, chart);
    button.addEventListener('click', () => setMaterial(0, m));
    host.append(button);
    minis.set(m, { button, value, chart });
  }
  byId('durationMirror').addEventListener('input', (e) => slide('duration', Number((e.target as HTMLInputElement).value)));
}

const NODES = [0, 5, 10, 20, 30, 40];
function table(m: Model): void {
  const c = m.curves!;
  const tbl = document.createElement('table');
  const cap = tbl.createCaption();
  cap.textContent = `${t('an.table.cap')} ${wordsW(m.W)}, ${wordsMode(m.mode)}.`;
  const cell = (tag: 'th' | 'td', text: string, scope = ''): HTMLTableCellElement => {
    const x = document.createElement(tag);
    x.textContent = text;
    if (scope) x.scope = scope as 'row' | 'col' | 'rowgroup';
    return x;
  };
  const head = document.createElement('tr');
  head.append(cell('th', t('unit.gcm2'), 'col'), ...NODES.map((v) => cell('th', String(v), 'col')));
  tbl.createTHead().append(head);
  for (const q of ['H', 'D', 'Q'] as Quantity[]) {
    const body = tbl.createTBody();
    const title = document.createElement('tr');
    const th = cell('th', t(`fig.axis.${q}`), 'rowgroup');
    th.colSpan = NODES.length + 1;
    title.className = 'group';
    title.append(th);
    body.append(title);
    for (const x of MATS) {
      const tr = document.createElement('tr');
      if (m.layers.length === 1 && m.layers[0]!.material === x) tr.className = 'on';
      tr.append(cell('th', t(`mat.${x}`), 'row'), ...NODES.map((v) => {
        const td = cell('td', at(c[x]!, v, q).toFixed(decimals(q)));
        if (isRough(x, v)) { const s = document.createElement('span'); s.className = 'ro'; s.textContent = td.textContent; td.replaceChildren(s); }
        return td;
      }));
      body.append(tr);
    }
  }
  byId('doseTable').replaceChildren(tbl);
}

export function paintAnalytics(m: Model): void {
  byId<HTMLInputElement>('durationMirror').value = String(m.duration);
  byId('durationOut').textContent = tf('an.days', { days: m.duration });
  const section = byId('analytics');
  section.dataset.stale = String(m.stale);
  if (m.curves) {
    const c = m.curves;
    const best = bestSaving(c);
    const words = { W: wordsW(m.W), mode: wordsMode(m.mode), bestT: best.t, roughH2: roughFrom('hydrogen') };
    byId('anHead').textContent = tf('an.h', { best: best.pct.toFixed(0) });
    const allRough = MATS.every((x) => isRough(x, best.t));
    byId('anLead').textContent = tf(allRough ? 'an.p' : 'an.p.thin', words);
    const tc = Math.min(CURVE_END, total(m));
    byId('minisNote').textContent = tf('an.minis', { tc });
    for (const [k, x] of minis) {
      const on = m.layers[0]!.material === k;
      x.button.setAttribute('aria-pressed', String(on));
      x.value.textContent = at(c[k]!, tc).toFixed(2);
      x.value.classList.toggle('ro', isRough(k, tc));
      mini(x.chart, c, k, tc, on);
    }
    for (const [id, q] of [['figD', 'D'], ['figQ', 'Q']] as const) dose(byId(id), m, { q, slab: 0, stale: m.stale });
    table(m);
    if (m.cur && !m.stale && m.cur.H > 0) byId('missionHead').textContent = tf('an.mission.h', { d600: Math.ceil(SCALE_MSV / m.cur.H) });
  }
  for (const p of section.querySelectorAll('[data-context]')) p.textContent = contextOf(m);
  if (m.spectrum && m.spectrumW !== null) {
    const shares = ionShares(m.spectrum);
    const pct = (v: number): string => (v * 100).toFixed(0);
    byId('ionsHead').textContent = tf('an.ions.h', { fe: pct(shares.find((s) => s.ion === 'Fe')!.share) });
    byId('ionsText').textContent = tf('an.ions.p', { W: wordsW(m.spectrumW) });
    ions(byId('ionsFig'), m.spectrum);
    const top = Math.max(...shares.map((s) => s.share));
    byId('ionBars').replaceChildren(...shares.map((s) => {
      const li = document.createElement('li');
      const n = document.createElement('span');
      n.textContent = t(`ion.${s.ion}`);
      const v = document.createElement('b');
      v.textContent = `${pct(s.share)}%`;
      const bar = document.createElement('u');
      const fill = document.createElement('i');
      fill.style.width = `${(s.share / top) * 100}%`;
      fill.style.background = ION_COLOR[s.ion]!;
      bar.append(fill);
      li.append(n, v, bar);
      return li;
    }));
  }
}

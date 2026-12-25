/**
 * Shield: a 3D drawing of the configured stack beside the plain statement of what the model sees.
 * three.js is fetched only when this view is first opened. Without WebGL, or if the module does not
 * load or the graphics context is lost for good, an SVG section to scale takes its place, and the
 * controls that only the 3D drawing has disappear with it.
 */
import { t, tf } from './i18n.js';
import { CURVE_END, DRAW_MAX_CM, cm, rho, total, totalCm } from './model.js';
import type { Mat, Model } from './model.js';
import { depth, nameOf, section } from './figures.js';
import { LAYER_SLIDER, addLayer, byId, materialOptions, pick, removeInner, setMaterial, slide } from './controls.js';
import { currentTheme } from './theme.js';
import type { PartId, PartText, Skin, View3D } from './scene3d.js';

let view: View3D | null = null;
let state: 'idle' | 'loading' | 'on' | 'off' = 'idle';
let last: Model | null = null;
let chosen: PartId | null = null;
const PARTS: PartId[] = ['bolts', 'face', 'iso', 'back', 'one', 'two', 'spider', 'target'];
/** What the model knows: everything else in the drawing is hardware. */
const REAL: PartId[] = ['face', 'iso', 'back', 'one', 'two', 'target'];

const layerWords = (m: Model): Record<string, string> => ({ m1: nameOf(m.layers[0]!.material), m2: m.layers[1] ? nameOf(m.layers[1].material) : '' });
function partText(m: Model): Record<PartId, PartText> {
  const depthOf = (i: number): string => {
    const l = m.layers[i];
    return l ? `${t(`mat.${l.material}`)}, ${cm(l.material, l.thickness).toFixed(2)} ${t('ws.unit.cm')}` : '';
  };
  const al = t('mat.aluminum');
  const sub: Record<PartId, string> = {
    bolts: t('part.bolts.s'), face: al, iso: al, back: al, one: depthOf(0), two: depthOf(1), spider: t('part.spider.s'), target: t('part.target.s'),
  };
  return Object.fromEntries(PARTS.map((id) => [id, { name: t(`part.${id}.n`), sub: sub[id] }])) as Record<PartId, PartText>;
}
function present(m: Model): PartId[] {
  const [a, b] = m.layers;
  const first = a!.thickness > 0;
  const second = !!b && b.thickness > 0;
  const metal = a!.material === 'aluminum';
  return PARTS.filter((id) =>
    id === 'spider' || id === 'target' ? true : id === 'bolts' ? first || second : id === 'two' ? second : first && (id === 'one' ? !metal : metal));
}
const skin = (): Skin =>
  currentTheme() === 'dark'
    ? { ink: '#eef1f4', mut: '#a9b4bf', hot: '#8fc7f3', halo: 'rgba(20,22,26,.88)', shadow: 0.42 }
    : { ink: '#14161a', mut: '#59606a', hot: '#0b4f8a', halo: 'rgba(255,255,255,.92)', shadow: 0.13 };

// ---- parts list ----------------------------------------------------------------------------
const hidden = new Set<PartId>();
function choose(id: PartId | null): void {
  chosen = id;
  view?.select(id);
  for (const b of byId('parts').querySelectorAll<HTMLElement>('.part-name')) b.setAttribute('aria-pressed', String(b.dataset.part === id));
  byId('partNote').textContent = id && last ? tf(`part.${id}.d`, layerWords(last)) : t('shield.pick');
}
let listed = '';
function parts(m: Model): void {
  const ids = present(m);
  const text = partText(m);
  const want = JSON.stringify(ids.map((id) => [id, text[id].sub]));
  if (want === listed) return;
  listed = want;
  byId('parts').replaceChildren(...ids.map((id) => {
    const li = document.createElement('li');
    li.classList.toggle('real', REAL.includes(id));
    const eye = document.createElement('button');
    eye.type = 'button';
    eye.className = 'eye';
    eye.setAttribute('aria-label', `${t('shield.show')}: ${text[id].name}`);
    eye.setAttribute('aria-pressed', String(!hidden.has(id)));
    eye.addEventListener('click', () => {
      if (!hidden.delete(id)) hidden.add(id);
      eye.setAttribute('aria-pressed', String(!hidden.has(id)));
      view?.show(id, !hidden.has(id));
    });
    const name = document.createElement('button');
    name.type = 'button';
    name.className = 'part-name';
    name.dataset.part = id;
    const n = document.createElement('span');
    n.textContent = text[id].name;
    const s = document.createElement('small');
    s.textContent = text[id].sub;
    name.append(n, s);
    name.addEventListener('click', () => choose(chosen === id ? null : id));
    li.append(eye, name);
    return li;
  }));
  choose(chosen && ids.includes(chosen) ? chosen : null);
}

// ---- layer controls ------------------------------------------------------------------------
type Row = { paint(m: Model): void };
let rows: Row[] = [];
function layerRows(m: Model): void {
  if (rows.length !== m.layers.length) {
    const host = byId('shieldLayers');
    host.replaceChildren();
    rows = m.layers.map((_, i) => {
      const box = document.createElement('div');
      box.className = 'layer-line';
      const p = pick(tf('shield.layer.m.aria', { n: i + 1 }), (v) => setMaterial(i, v));
      const amount = document.createElement('b');
      const makes = document.createElement('span');
      makes.className = 'makes';
      const head = document.createElement('p');
      head.append(p.el, ' ', amount);
      const range = document.createElement('input');
      range.type = 'range';
      const src = byId<HTMLInputElement>(LAYER_SLIDER[i]!);
      range.min = src.min;
      range.max = src.max;
      range.step = src.step;
      range.autocomplete = 'off';
      range.setAttribute('aria-label', tf('shield.layer.t.aria', { n: i + 1 }));
      range.addEventListener('input', () => slide(LAYER_SLIDER[i]!, Number(range.value)));
      box.append(head, range, makes);
      host.append(box);
      return {
        paint(now: Model): void {
          const l = now.layers[i]!;
          p.set(l.material, materialOptions((x) => t(`mat.${x}`)));
          amount.textContent = `${l.thickness} ${t('unit.gcm2')}`;
          range.value = String(l.thickness);
          makes.textContent = tf('shield.makes', { rho: rho(l.material), cm: cm(l.material, l.thickness).toFixed(2) });
        },
      };
    });
    byId('shieldSecond').textContent = t(m.layers.length === 2 ? 'ws.layer.removeInner' : 'ws.layer.add');
  }
  for (const r of rows) r.paint(m);
}

// ---- the drawing ---------------------------------------------------------------------------
function fallBack(): void {
  state = 'off';
  view = null;
  byId('bench').hidden = true;
  byId('partsBox').hidden = true;
  byId('stage').replaceChildren(Object.assign(document.createElement('div'), { className: 'ch' }));
  if (last) drawing(last);
}
async function start(m: Model): Promise<void> {
  state = 'loading';
  const canvas = document.createElement('canvas');
  try {
    const { open } = await import('./scene3d.js');
    byId('stage').replaceChildren(canvas);
    const narrow = matchMedia('(max-width: 640px)').matches;
    view = open(canvas, {
      layers: (last ?? m).layers,
      text: partText(last ?? m),
      skin: skin(),
      labels: narrow ? ['face', 'one', 'two', 'target'] : undefined, // the list below names the rest
      onpick: choose,
      onlost: fallBack,
    });
  } catch (e) {
    console.warn('3D drawing not loaded', e);
    view = null;
  }
  if (!view) { fallBack(); return; }
  state = 'on';
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', t('shield.stage.aria'));
  byId('bench').hidden = false;
  byId('partsBox').hidden = false;
  if (last) drawing(last);
}
function drawing(m: Model): void {
  if (state === 'on') view!.configure(m.layers, partText(m));
  const sum = totalCm(m).toFixed(2);
  const cropped = state === 'on' && m.layers.some((l) => cm(l.material, l.thickness) > DRAW_MAX_CM);
  byId('stageScale').textContent = total(m) > 0 ? tf(cropped ? 'shield.crop' : 'shield.scale', { cm: sum }) : '';
  if (state !== 'off') return;
  section(byId('stage').firstElementChild as HTMLElement, m);
  byId('stageScale').textContent = t('shield.fallback');
}

export function initShield(): void {
  const cam: Record<string, () => void> = {
    iso: () => view?.home(),
    front: () => view?.set({ th: -Math.PI / 2 + 0.001, ph: 0, zoom: 1 }),
    side: () => view?.set({ th: 0, ph: 0, zoom: 1 }),
  };
  byId('viewSeg').addEventListener('click', (e) => cam[(e.target as HTMLElement).dataset.cam ?? '']?.());
  byId('pullRange').addEventListener('input', (e) => view?.set({ explode: Number((e.target as HTMLInputElement).value) / 100 }));
  byId('cutRange').addEventListener('input', (e) => view?.set({ section: Number((e.target as HTMLInputElement).value) / 100 }));
  byId('shieldSecond').addEventListener('click', () => (last?.layers.length === 2 ? removeInner() : addLayer()));
  window.addEventListener('themechange', () => view?.skin(skin()));
}

export function paintShield(m: Model): void {
  last = m;
  const n = m.layers.length;
  const words = layerWords(m);
  byId('shieldText').textContent = tf(total(m) === 0 ? 'shield.p.none' : n === 2 ? 'shield.p.two' : 'shield.p.one', words);
  for (const p of byId('shield').querySelectorAll<HTMLElement>('[data-show="two"]')) p.hidden = n !== 2;
  layerRows(m);
  parts(m);
  if (state === 'idle') void start(m);
  drawing(m);

  const tc = Math.min(CURVE_END, total(m));
  const c = m.curves;
  const fig = byId('depthFig');
  fig.hidden = tc === 0;
  if (tc === 0) { byId('depthText').textContent = t('shield.depth.zero'); return; }
  byId('depthText').textContent = tf(n === 1 ? 'shield.depth.p' : 'shield.depth.two', {
    tc, h2cm: cm('hydrogen', tc).toFixed(0), alcm: cm('aluminum', tc).toFixed(1),
  });
  fig.closest<HTMLElement>('.depth')!.dataset.stale = String(m.stale);
  if (c) depth(fig, c, tc, n === 1 ? (m.layers[0]!.material as Mat) : null);
}

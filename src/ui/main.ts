/**
 * DOSEFIELD dosimeter UI. Controls → worker computes dose-vs-thickness curves (Al/poly/water);
 * the slider readout interpolates the active curve (instant), and the canvas plots all three.
 */
import './styles.css';
import { renderProvenance, REPO_URL } from './provenance.js';
import { BUILD_INFO } from './buildInfo.js';
import { MATERIALS } from '../physics/materials.js'; // read-only: cited density, <Z/A>, I for display
import { beyondHalfInteracted } from '../validation/applicability.js';
import { APP_VERSION, renderVersion } from './version.js';
import { initTheme } from './theme.js';
import { initStudio } from './studio.js';
import { publish } from './model.js';
import type { Slab } from './model.js';
import { roughFrom } from './reading.js';
import { applyStatic, currentLang, initLangToggle, t, tf, tu, whole } from './i18n.js';
import type { CurvePoint, CurveSeries } from './dose.worker.js';
import type { SelfCheck } from './selfChecks.js';
import type { SpectrumData } from './spectrum.js';
import { T_INCIDENT_LO, T_INCIDENT_HI, E_RESIDUAL_LO, E_RESIDUAL_HI } from './spectrum.js';
import type { ValidationSummary } from '../validation/validationSummary.js';

// First, before any state or drawing: the static markup in the page's language (no EN→RU flash).
applyStatic();

const NASA_CAREER_LIMIT_MSV = 600; // NASA-STD-3001 career effective-dose limit

// Ordered ramp, mirrors :root in styles.css — luminance falls monotonically along the
// model ranking H2 < CH4 < PE < water < Al, so the colour carries the result.
/**
 * Canvas colours are read from the stylesheet, not restated here.
 *
 * The charts used to carry their own hard-coded hexes — a second palette that no theme
 * switch could reach and that had to be kept in step with :root by hand. `readPalette()`
 * pulls the custom properties off the document element instead, so light and dark are one
 * definition each, in CSS, and the charts follow whatever the toggle set.
 */
const MATERIAL_KEYS = ['aluminum', 'polyethylene', 'water', 'hydrogen', 'methane'] as const;
type MaterialKey = (typeof MATERIAL_KEYS)[number];
const MAT_VAR: Record<MaterialKey, string> = {
  aluminum: '--al', polyethylene: '--poly', water: '--water', hydrogen: '--hydrogen', methane: '--methane',
};
const SPEC_VAR: Record<string, string> = { H: '--hydrogen', He: '--methane', C: '--poly', O: '--water', Fe: '--al' };

function readPalette() {
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string): string => cs.getPropertyValue(name).trim();
  const trace = {} as Record<MaterialKey, string>;
  for (const k of MATERIAL_KEYS) trace[k] = v(MAT_VAR[k]);
  // curve strokes only: a darker variant of each material colour (--al-line …) so thin lines
  // keep ≥ 3:1 on the light panel; chips, legends and fills stay on the base tokens
  const line = {} as Record<MaterialKey, string>;
  for (const k of MATERIAL_KEYS) line[k] = v(`${MAT_VAR[k]}-line`);
  // per-ion overlay strokes of the spectrum charts: the same *-line tokens as the Fig. 1 curves
  const specLine: Record<string, string> = {};
  for (const k of Object.keys(SPEC_VAR)) specLine[k] = v(`${SPEC_VAR[k]!}-line`);
  return {
    panel: v('--panel'), well: v('--well'), edge: v('--edge'),
    ink: v('--ink'), text: v('--text'), body: v('--body'), dim: v('--dim'),
    accent: v('--accent'), warn: v('--warn'), mark: v('--mark'),
    grid: v('--grid'), gridFaint: v('--grid-faint'), band: v('--band'),
    // semantic series colours: the incident/residual spectrum total, the dose-output line, caution
    spectrum: v('--spectrum'), dose: v('--dose'), caution: v('--caution'),
    trace, line, specLine,
  };
}
let PAL = readPalette();
const TRACE = PAL.trace; // kept as the name the rest of the file (and its types) use
const LINE = PAL.line; // curve strokes (Fig. 1): the *-line tokens
/**
 * Fig. 1 curve strokes. `alpha` applies to every curve, selected or not: below 1 the drawn colour
 * is the *-line token blended into the panel and falls under 3:1 (WCAG 1.4.11; at 0.72 it was
 * 2.3–2.7:1 for Al, CH₄, PE and water). test/daryn/palette.test.ts reads these values from this
 * file and checks the drawn contrast in both themes.
 */
const FIG1_CURVE = { selectedWidth: 3, otherWidth: 1.8, alpha: 1 } as const;
/** Per-ion overlays of the spectrum charts (Fig. 3–4): opaque, on the *-line tokens; checked like FIG1_CURVE. */
const ION_OVERLAY_ALPHA = 1;
const SPEC_ION_KEYS = ['H', 'He', 'C', 'O', 'Fe'] as const;

interface Layer {
  material: MaterialKey;
  thickness: number;
}
// Matthiä-2013 solar-modulation parameter W is the model's own control: W=0 is the
// least-modulated / worst-case-GCR solar minimum, W=130 a strong solar maximum. It is
// continuous, so the slider spans it directly — the old MIN/MAX toggle was just its endpoints.
const W_MIN = 0;
const W_MAX = 130;

interface State {
  material: MaterialKey; // Layer 1 (structural) material
  thickness: number; // Layer 1 areal density (g/cm²)
  layer2: Layer; // Layer 2 (inner lining)
  singleLayer: boolean;
  W: number; // solar modulation (Matthiä 2013), 0 = solar min … 130 = solar max
  mode: 'primaries' | 'fragmentation';
  duration: number;
  preset: string; // active mission preset, or 'custom'
}
const state: State = {
  material: 'aluminum',
  thickness: 10,
  layer2: { material: 'polyethylene', thickness: 5 },
  singleLayer: true,
  W: 0,
  mode: 'primaries',
  duration: 360,
  preset: 'custom',
};
// last two-layer readout from the worker (used when singleLayer = false)
let ml = { H: 0, D: 0, Q: 0 };
let mlTimer: number | undefined;
let applyingPreset = false; // guards the auto-→Custom fallback while a preset sets fields
// last organ depth-doses from the worker (v2.1) — null until the first compute lands
let organs: Record<string, { H: number; D: number }> | null = null;
let organsKey = ''; // shieldConfigKey() the cached organs belong to
let organTimer: number | undefined;
// last validation summary — reused by the exported report so it only prints computed numbers
let lastVal: ValidationSummary | null = null;
// incident dose spectrum dH/dT (v2.2) — depends on W only (pre-shield); null until first compute
let spectrum: SpectrumData | null = null;
let spectrumW: number | null = null; // the W that `spectrum` was computed for
let showIons = false; // spectrum charts: overlay individual H/He/C/O/Fe lines
let specTimer: number | undefined;
// residual dose spectrum behind the stack (v2.3) — depends on the whole shield config.
// `shieldedKey` tags the config it belongs to, so a reply that lands after the user has
// moved on is discarded instead of being drawn under the new labels.
let shieldedSpec: SpectrumData | null = null;
let shieldedSpecKey = '';
let shieldedSpecTimer: number | undefined;
// automated self-checks (v2.2)
let selfChecks: SelfCheck[] | null = null;
let checkTimer: number | undefined;
let curveTimer: number | undefined;

// Phase A: relative input-uncertainty band (from the worker; see src/validation/uncertainty.ts)
let bandRel = 0;

// cache of computed curves per (modulation W, nuclear mode)
const curveCache = new Map<string, CurveSeries>();
const curveKey = (): string => `${state.W}:${state.mode}`;
let curves: CurveSeries | null = null;
let curvesFor = ''; // curveKey() the displayed `curves` belong to — differs while a new set computes
let mlSent = 0; // two-layer requests posted / answered: unequal while a stack result is outstanding
let mlRecv = 0;
let mlQueued = false; // a debounced two-layer request has not been posted yet
let heroSet = false; // hero subhead is computed once, from the default-config curve

const worker = new Worker(new URL('./dose.worker.ts', import.meta.url), { type: 'module' });

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

/**
 * Write a readout figure and, if it actually moved, flash it once (see `.is-changed`
 * in styles.css). The comparison is against the text already on screen, so a control
 * that leaves a number where it was produces no motion at all — which is the point:
 * the flash means "this reading changed", not "something was clicked".
 */
function setReading(id: string, text: string): void {
  const el = $(id);
  if (el.textContent === text) return;
  const first = el.textContent === '' || el.textContent === '—';
  el.textContent = text;
  if (first) return;
  el.classList.remove('is-changed');
  void el.offsetWidth; // restart the animation on a value that changes twice in a row
  el.classList.add('is-changed');
}
const statusLamp = $('statusLamp');
const statusText = $('statusText');

function setStatus(mode: 'busy' | 'ready', text: string): void {
  statusLamp.className = 'status-lamp ' + mode;
  statusText.textContent = text;
}

/** Linear interpolation of a curve (1 g/cm² grid) at arbitrary thickness. */
function interp(pts: CurvePoint[], t: number): CurvePoint {
  if (t <= pts[0]!.t) return pts[0]!;
  const last = pts[pts.length - 1]!;
  if (t >= last.t) return last;
  const i = Math.floor(t / (pts[1]!.t - pts[0]!.t));
  const a = pts[i]!;
  const b = pts[Math.min(i + 1, pts.length - 1)]!;
  const f = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
  return { t, H: a.H + (b.H - a.H) * f, D: a.D + (b.D - a.D) * f, Q: a.Q + (b.Q - a.Q) * f };
}

/** Fetch the dose-vs-thickness curves for the current (W, mode): instant if cached, else off-thread. */
function requestCurves(): void {
  const cached = curveCache.get(curveKey());
  if (cached) {
    curves = cached;
    curvesFor = curveKey();
    render();
    return;
  }
  setStatus('busy', t('index.status.computing'));
  updateCalcState();
  worker.postMessage({ type: 'curves', W: state.W, mode: state.mode });
}

/** Debounced curve request — used while dragging the continuous W slider. */
function scheduleCurves(): void {
  const cached = curveCache.get(curveKey());
  if (cached) {
    curves = cached;
    curvesFor = curveKey();
    render();
    return;
  }
  setStatus('busy', t('index.status.computing'));
  updateCalcState();
  clearTimeout(curveTimer);
  curveTimer = window.setTimeout(() => worker.postMessage({ type: 'curves', W: state.W, mode: state.mode }), 140);
}

/** Debounced incident-spectrum request (depends on W only, before shielding). */
function requestSpectrum(): void {
  clearTimeout(specTimer);
  specTimer = window.setTimeout(() => worker.postMessage({ type: 'spectrum', W: state.W }), 140);
}

/** Identity of the shield configuration a residual spectrum belongs to. */
function shieldConfigKey(): string {
  return `${state.W}:${state.mode}:${layers().map((l) => `${l.material}@${l.thickness}`).join('+')}`;
}

/** Debounced residual-spectrum request (depends on materials, areal densities, W and mode). */
function requestShieldedSpectrum(): void {
  clearTimeout(shieldedSpecTimer);
  const key = shieldConfigKey();
  shieldedSpecTimer = window.setTimeout(
    () => worker.postMessage({ type: 'shieldedSpectrum', layers: layers(), W: state.W, mode: state.mode, key }),
    140,
  );
}

/** Debounced self-check request (the checks depend only on W; see ./selfChecks.ts). */
function requestSelfChecks(): void {
  clearTimeout(checkTimer);
  checkTimer = window.setTimeout(() => {
    worker.postMessage({ type: 'selfcheck', W: state.W });
  }, 200);
}

worker.onmessage = (e: MessageEvent) => {
  const msg = e.data;
  if (msg.type === 'curves') {
    if (typeof msg.bandRel === 'number') bandRel = msg.bandRel;
    curveCache.set(`${msg.W}:${msg.mode}`, msg.series);
    if (!heroSet && msg.W === W_MIN && msg.mode === 'primaries') {
      setHeroSubhead(msg.series);
      heroSet = true;
      publishModel(); // the talk's fixed scenario is this curve set
    }
    if (msg.W === state.W && msg.mode === state.mode) {
      curves = msg.series;
      curvesFor = `${msg.W}:${msg.mode}`;
      setStatus('ready', t('index.status.ready'));
      render();
    }
  } else if (msg.type === 'multiLayer') {
    ml = { H: msg.H, D: msg.D, Q: msg.Q };
    mlRecv++; // the worker answers in order, so equal counts mean the last request is answered
    setStatus('ready', t('index.status.ready'));
    render();
  } else if (msg.type === 'organs') {
    if (msg.key !== shieldConfigKey()) return;
    organs = {};
    for (const o of msg.organs as { key: string; H: number; D: number }[]) organs[o.key] = { H: o.H, D: o.D };
    organsKey = msg.key;
    renderOrgans();
  } else if (msg.type === 'spectrum') {
    if (msg.W === state.W) { spectrum = msg as SpectrumData; spectrumW = msg.W; drawSpectrum(); publishModel(); }
  } else if (msg.type === 'shieldedSpectrum') {
    // drop a reply whose configuration is no longer on screen (see shieldedKey)
    if (msg.key === shieldConfigKey()) {
      shieldedSpec = msg as SpectrumData;
      shieldedSpecKey = msg.key;
      drawShieldedSpectrum();
    }
  } else if (msg.type === 'selfcheck') {
    selfChecks = msg.checks as SelfCheck[];
    renderSelfChecks();
  } else if (msg.type === 'validate') {
    lastVal = msg.data;
    renderValidation(msg.data);
    renderStrip(msg.data);
    publishModel();
  }
};

// ---- rendering -------------------------------------------------------------
/** Active shield stack: [layer1] or [layer1, layer2] (outermost first). */
function layers(): { material: string; thickness: number }[] {
  const a = { material: state.material, thickness: state.thickness };
  return state.singleLayer ? [a] : [a, { material: state.layer2.material, thickness: state.layer2.thickness }];
}

/** Current dose readout: single-layer → instant curve interp; two-layer → last worker result. */
function readout(): { H: number; D: number; Q: number } {
  if (state.singleLayer) {
    if (!curves) return { H: 0, D: 0, Q: 0 };
    const c = interp(curves[state.material]!, state.thickness);
    return { H: c.H, D: c.D, Q: c.Q };
  }
  return ml;
}

/** Debounced off-thread organ depth-dose compute (rates change only with the physics config). */
function requestOrgans(): void {
  clearTimeout(organTimer);
  const key = shieldConfigKey();
  organTimer = window.setTimeout(
    () => worker.postMessage({ type: 'organs', layers: layers(), W: state.W, mode: state.mode, key }),
    120,
  );
}

/** Update the total-areal readout and (two-layer) kick a debounced off-thread compute, then render. */
function refreshReadout(): void {
  markCustom();
  $('totalArealVal').textContent = (state.thickness + (state.singleLayer ? 0 : state.layer2.thickness)).toFixed(1);
  if (!state.singleLayer) {
    setStatus('busy', t('index.status.computing'));
    clearTimeout(mlTimer);
    mlQueued = true;
    mlTimer = window.setTimeout(() => {
      mlQueued = false;
      mlSent++;
      worker.postMessage({ type: 'multiLayer', layers: layers(), W: state.W, mode: state.mode });
    }, 90);
  }
  renderGeometry();
  renderStack();
  requestOrgans();
  requestShieldedSpectrum();
  syncURL();
  render();
  updateCalcState();
}

/**
 * Model-geometry schematic — GCR in, one ray through the shield layers, scoring point.
 *
 * Purely a picture of state that already exists: the block widths come from the areal
 * densities the user set, the colours from the same trace palette the chart uses, and the
 * labels from the same material map as the report. Nothing here is computed physics — it
 * exists so that "1-D" is something a judge can see rather than a phrase to trust. It draws ONE
 * ray; the model applies the same areal density to every direction (uniform spherical shell).
 */
const MAT_SYMBOL: Record<MaterialKey, string> = {
  // chemical symbols in both languages; polyethylene's abbreviation is a word (PE / ПЭ)
  aluminum: 'Al', polyethylene: t('mat.sym.polyethylene'), water: 'H₂O', hydrogen: 'H₂', methane: 'CH₄',
};
const GEOM = { x0: 54, xMax: 200, xTarget: 236, yMid: 34, hSlab: 40, wMin: 14, wSpan: 118, tFull: 50 };

function renderGeometry(): void {
  const svg = document.getElementById('geomSvg');
  if (!svg) return;
  const stack = state.singleLayer
    ? [{ mat: state.material, t: state.thickness }]
    : [{ mat: state.material, t: state.thickness }, { mat: state.layer2.material, t: state.layer2.thickness }];
  const tTotal = stack.reduce((a, l) => a + l.t, 0);
  const wTotal = GEOM.wMin + GEOM.wSpan * Math.min(1, tTotal / GEOM.tFull);
  const yTop = GEOM.yMid - GEOM.hSlab / 2;

  const esc = (v: string): string => v.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const parts: string[] = [];

  // incoming field: three arrows, the same weight as a hairline
  for (const y of [16, 34, 52]) {
    parts.push(`<path class="g-beam" d="M4 ${y} H44" fill="none" />`);
    parts.push(`<path class="g-beam" d="M40 ${y - 3} L45 ${y} L40 ${y + 3}" fill="none" />`);
  }
  parts.push(`<text class="g-label" x="4" y="72">${esc(t('index.geom.gcr'))}</text>`);

  // the slab stack, outermost layer first, widths in proportion to areal density
  let x = GEOM.x0;
  for (const l of stack) {
    const w = tTotal > 0 ? (wTotal * l.t) / tTotal : wTotal / stack.length;
    const c = PAL.trace[l.mat];
    if (w > 0.5) {
      parts.push(
        `<rect class="g-slab" x="${x.toFixed(1)}" y="${yTop}" width="${w.toFixed(1)}" height="${GEOM.hSlab}" ` +
          `fill="${c}" fill-opacity="0.22" stroke="${c}" />`,
      );
      if (w > 26) parts.push(`<text class="g-mat" x="${(x + w / 2).toFixed(1)}" y="${GEOM.yMid + 3}" text-anchor="middle">${esc(MAT_SYMBOL[l.mat])}</text>`);
    }
    x += w;
  }
  const label = stack.map((l) => `${MAT_SYMBOL[l.mat]} ${l.t.toFixed(1)}`).join(' + ');
  parts.push(`<text class="g-label" x="${GEOM.x0}" y="72">${esc(label)} ${esc(t('unit.gcm2'))}</text>`);

  // what emerges crosses to the scoring point
  parts.push(`<path class="g-gap" d="M${Math.max(x, GEOM.x0) + 4} ${GEOM.yMid} H${GEOM.xTarget - 9}" fill="none" />`);
  parts.push(`<circle class="g-target" cx="${GEOM.xTarget}" cy="${GEOM.yMid}" r="5" />`);
  parts.push(`<text class="g-label" x="${GEOM.xTarget}" y="72" text-anchor="middle">${esc(t('index.geom.target'))}</text>`);

  svg.innerHTML = parts.join('');
}

function render(): void {
  if (!curves) return;
  const cur = readout();

  setReading('rateValue', cur.H.toFixed(2));
  setReading('absVal', cur.D.toFixed(3));
  setReading('qVal', cur.Q.toFixed(2));

  // Phase A: 1σ-style input band on the headline rate (GCR flux ⊕ stopping power ⊕ this
  // run's PSTAR deviation). Explicitly NOT model-form error — the absorbed-dose gap vs RAD is separate.
  $('uncLine').textContent =
    bandRel > 0
      ? tu(`± ${(cur.H * bandRel).toFixed(2)} mSv/day input uncertainty (±${(bandRel * 100).toFixed(1)}% — GCR flux ⊕ stopping power; excludes un-modeled secondaries)`)
      : '';

  const totalSv = (cur.H * state.duration) / 1000;
  setReading('totalVal', totalSv.toFixed(2));

  const totalMsv = cur.H * state.duration;
  const pct = (totalMsv / NASA_CAREER_LIMIT_MSV) * 100;
  $('careerPct').textContent = pct.toFixed(0) + '%';
  // presentation only: nominal < 50% of the NASA-STD-3001 career limit ≤ caution ≤ 100% < exceed
  const band = totalMsv > NASA_CAREER_LIMIT_MSV ? 'exceed' : totalMsv >= NASA_CAREER_LIMIT_MSV / 2 ? 'caution' : 'nominal';
  $('totalVal').setAttribute('data-band', band);
  $('careerPct').setAttribute('data-band', band);
  const fill = $('careerFill');
  fill.style.width = Math.min(100, pct) + '%';
  fill.style.background = pct > 100 ? 'var(--warn)' : 'var(--accent)';
  const note = $('careerNote');
  if (pct > 100) {
    note.textContent = tu(`${(pct - 100).toFixed(0)}% above the 600 mSv mark (${totalMsv.toFixed(0)} mSv of dose equivalent)`);
    note.style.color = 'var(--warn)';
  } else {
    note.textContent = tu(`${totalMsv.toFixed(0)} mSv of 600 mSv over ${state.duration} d`) + t('index.career.noteNumberOnly');
    note.style.color = 'var(--dim)';
  }
  const baseFoot = state.mode === 'fragmentation' ? t('index.foot.fragmentation') : t('index.foot.primaries');
  $('footnote').textContent = baseFoot + (state.singleLayer ? '' : t('index.foot.twoLayer'));
  $('totalCtx').textContent = tf('ws.total.ctx', { days: state.duration });
  renderEffectiveness(cur);
  renderBaseline(cur);
  updateCalcState();
  renderOrgans();
  renderSensitivity();
  drawChart();
  drawTimeline();
  requestSelfChecks();
}

/** Signed percentage, one decimal: the format of the sensitivity rows, reused for every comparison. */
const signedPct = (p: number): string => `${p >= 0 ? '+' : ''}${p.toFixed(1)}%`;

/**
 * Calculation state. The readouts are current only when the curves on screen belong to the current
 * (W, model) and, for a two-layer stack, the last stack request has been answered. Until then the
 * results column is marked stale (dimmed, "Calculating…", aria-busy) instead of passing old numbers
 * off as the new configuration's, and pinning a baseline is disabled.
 */
function isStale(): boolean {
  if (!curves || curvesFor !== curveKey()) return true;
  return !state.singleLayer && (mlQueued || mlRecv < mlSent);
}
function updateCalcState(): void {
  const stale = isStale();
  const res = $('results');
  res.dataset.stale = String(stale);
  res.setAttribute('aria-busy', String(stale));
  const cs = $('calcState');
  cs.dataset.state = stale ? 'busy' : 'ready';
  cs.textContent = t(stale ? 'ws.calc.busy' : 'ws.calc.ready');
  setStatus(stale ? 'busy' : 'ready', t(stale ? 'index.status.computing' : 'index.status.ready'));
  $<HTMLButtonElement>('pinBaseline').disabled = stale;
  publishModel();
}

/** Hand the views what is on screen now (src/ui/model.ts). Nothing is computed here. */
function publishModel(): void {
  publish({
    layers: layers() as Slab[],
    W: state.W,
    mode: state.mode,
    duration: state.duration,
    stale: isStale(),
    cur: curves && (state.singleLayer || mlRecv > 0) ? readout() : null,
    bandRel,
    curves,
    reference: curveCache.get(`${W_MIN}:primaries`) ?? null,
    spectrum,
    spectrumW,
    val: lastVal,
  });
}

/**
 * Shielding effectiveness: the change of H against the unshielded field at the same W and nuclear
 * model — the t = 0 node of the plotted curve (all five materials share it; free space to 1e-3,
 * see the self-check «Zero thickness = free space»). A thin shield can raise H; that shows as «+».
 */
function renderEffectiveness(cur: { H: number }): void {
  if (!curves) return;
  const free = curves[state.material]![0]!;
  const dH = (cur.H / free.H - 1) * 100;
  const el = $('effH');
  el.textContent = signedPct(dH);
  el.dataset.dir = dH < -0.05 ? 'down' : dH > 0.05 ? 'up' : 'same';
  $('effFill').style.width = `${Math.min(100, Math.max(0, -dH))}%`;
  $('effCtx').textContent = tf('ws.eff.ctx', { free: free.H.toFixed(2) });
}

// ---- pinned baseline (compare configurations) -----------------------------------------
interface Baseline { H: number; D: number; Q: number; totalMsv: number; markT: number; label: string }
let baseline: Baseline | null = null;

function pinBaseline(): void {
  if (isStale()) return;
  const cur = readout();
  baseline = {
    H: cur.H,
    D: cur.D,
    Q: cur.Q,
    totalMsv: cur.H * state.duration,
    markT: state.singleLayer ? state.thickness : state.thickness + state.layer2.thickness,
    label: configCaption(t('ws.base.pinned')),
  };
  $('clearBaseline').hidden = false;
  $('lgBase').hidden = false;
  render();
}
function clearBaseline(): void {
  baseline = null;
  $('clearBaseline').hidden = true;
  $('lgBase').hidden = true;
  $('baseLabel').textContent = t('ws.base.none');
  render();
}
/** One «±x.x% vs baseline» line per readout; direction as an arrow word, not colour alone. */
function renderBaseline(cur: { H: number; D: number; Q: number }): void {
  const cells: [string, number | null][] = [
    ['deltaH', baseline ? (cur.H / baseline.H - 1) * 100 : null],
    ['deltaD', baseline ? (cur.D / baseline.D - 1) * 100 : null],
    ['deltaQ', baseline ? (cur.Q / baseline.Q - 1) * 100 : null],
    ['deltaT', baseline ? ((cur.H * state.duration) / baseline.totalMsv - 1) * 100 : null],
  ];
  for (const [id, p] of cells) {
    const el = $(id);
    if (p === null || !Number.isFinite(p)) {
      el.textContent = '';
      delete el.dataset.dir;
      continue;
    }
    el.dataset.dir = p < -0.05 ? 'down' : p > 0.05 ? 'up' : 'same';
    el.textContent = tf('ws.delta', { pct: signedPct(p) });
  }
  if (baseline) $('baseLabel').textContent = baseline.label;
}

// ---- sensitivity panel (Phase B) ---------------------------------------------
// "What assumption matters most" — each row re-reads the SAME cached curves the chart
// plots (no new physics runs): mission total after the stated change vs the current one.
interface SensRow { label: string; pct: number; note: string }

/** Sensitivity rows — computed once, consumed by both the HTML panel and the print export. */
function sensitivityRows(): SensRow[] | null {
  if (!curves) return null;
  const cur = readout().H * state.duration;
  if (!(cur > 0)) return null;
  const rows: SensRow[] = [];

  if (state.singleLayer) {
    // areal density +20% (clamped to the modeled 0–40 g/cm² range)
    const t2 = Math.min(40, state.thickness * 1.2);
    if (t2 > state.thickness + 1e-9) {
      const H2 = interp(curves[state.material]!, t2).H;
      rows.push({
        label: tu(`Areal density +20% (${state.thickness.toFixed(1)} → ${t2.toFixed(1)} g/cm²)`),
        pct: ((H2 * state.duration) / cur - 1) * 100,
        note: t('index.sens.noteCurve'),
      });
    }
    // switch to the best-ranked material at the same areal density
    const bestKey = 'hydrogen' as const; // model rank: H₂ < CH₄ < PE < water < Al
    if (state.material !== bestKey) {
      const Hb = interp(curves[bestKey]!, state.thickness).H;
      rows.push({
        label: tu(`Material → hydrogen @ ${state.thickness.toFixed(1)} g/cm²`),
        pct: ((Hb * state.duration) / cur - 1) * 100,
        note: t('index.sens.noteRanking'),
      });
    }
  } else {
    rows.push({
      label: t('index.sens.twoLayer'),
      pct: NaN,
      note: t('index.sens.twoLayerNote'),
    });
  }

  rows.push({ label: t('index.sens.duration'), pct: 20, note: t('index.sens.durationNote') });
  return rows;
}

function renderSensitivity(): void {
  const el = $('sensRows');
  if (!el) return;
  const rows = sensitivityRows();
  if (!rows) {
    el.innerHTML = '';
    return;
  }
  const fmt = (p: number): string => `${p >= 0 ? '+' : ''}${p.toFixed(1)}%`;
  const maxAbs = Math.max(20, ...rows.filter((r) => Number.isFinite(r.pct)).map((r) => Math.abs(r.pct)));
  el.innerHTML = rows
    .map((r) => {
      if (!Number.isFinite(r.pct)) {
        return `<div class="organ-row"><div class="organ-head"><span class="o-name">${r.label}</span><span class="o-nums">—</span></div><div class="organ-limit">${r.note}</div></div>`;
      }
      const w = (Math.abs(r.pct) / maxAbs) * 100;
      const band = r.pct > 0 ? 'exceed' : 'nominal'; // red = raises dose, green = lowers it
      return whole(tu(`<div class="organ-row">
        <div class="organ-head"><span class="o-name">${r.label}</span><span class="o-nums">${fmt(r.pct)} mission total</span></div>
        <div class="organ-bar"><div class="organ-fill" data-band="${band}" style="width:${w.toFixed(1)}%"></div></div>
        <div class="organ-limit">${r.note}</div>
      </div>`));
    })
    .join('');
}

// ---- organ dose estimates (v2.1) --------------------------------------------
// NASA/NCRP depth-dose convention: skin / eye lens / BFO ≈ dose at 0.007 / 0.3 / 5 g/cm²
// water depth behind the shield stack. Bars compare the WORST 30 days of absorbed dose with
// the NASA-STD-3001 30-day limits (250 / 1000 / 1500 mGy-Eq for BFO / lens / skin) — absorbed
// mGy is shown as a proxy for gray-equivalent because RBE is not modeled (labeled below).
const ORGANS_UI = [
  { key: 'bfo', name: t('index.organ.bfo'), depth: '5', limit30d: 250 },
  { key: 'eye', name: t('index.organ.eye'), depth: '0.3', limit30d: 1000 },
  { key: 'skin', name: t('index.organ.skin'), depth: '0.007', limit30d: 1500 },
] as const;

function renderOrgans(): void {
  const el = $('organRows');
  if (!el) return;
  if (!organs) {
    el.innerHTML = `<p class="val-hint">${t('index.organs.pending')}</p>`;
    return;
  }
  const f = (x: number, n = 2): string => x.toFixed(n);
  el.innerHTML = ORGANS_UI.map((o) => {
    const d = organs![o.key];
    if (!d) return '';
    const totalMsv = d.H * state.duration;
    const d30 = d.D * Math.min(30, state.duration); // worst 30 days (constant rate; capped by mission length)
    const pct = (d30 / o.limit30d) * 100;
    const band = pct > 100 ? 'exceed' : pct >= 50 ? 'caution' : 'nominal';
    return tu(`<div class="organ-row">
      <div class="organ-head">
        <span class="o-name">${o.name} · ${o.depth} g/cm² depth</span>
        <span class="o-nums">${f(d.H)} mSv/d · mission ${totalMsv.toFixed(0)} mSv</span>
      </div>
      <div class="organ-bar"><div class="organ-fill" data-band="${band}" style="width:${Math.min(100, pct).toFixed(1)}%"></div></div>
      <div class="organ-limit">worst 30 d: ${f(d30, 1)} mGy vs ${o.limit30d} mGy-Eq NASA 30-day limit · ${pct.toFixed(1)}%</div>
    </div>`);
  }).join('');
}

// ---- print export plumbing (v2.3) --------------------------------------------
// The SAME renderer draws the on-screen canvas and the print PNG: export re-renders into an
// offscreen canvas at EXPORT_W×EXPORT_DPR (3200 px wide, 300-DPI-class for poster print) with
// an opaque background and a baked-in caption identifying the configuration. No screenshots.
const EXPORT_W = 1280;
const EXPORT_DPR = 2.5;
const EXPORT_CAPTION_H = 44;
/** Display names for the direct curve labels and the hover read-out of Fig. 1. */
const CURVE_LABEL: Record<MaterialKey, string> = {
  aluminum: t('mat.aluminum'), polyethylene: t('mat.polyethylene'), water: t('mat.water'), hydrogen: t('mat.hydrogen'), methane: t('mat.methane'),
};
/** Axis titles of every chart: heavier and larger than the tick labels, readable from 1–2 m. */
const AXIS_LABEL_FONT = '600 12.5px "Golos Text", system-ui, sans-serif';
/** Tick labels: tabular mono numerals, so decades and decimals line up. */
const TICK_FONT = '12px "Golos Text", system-ui, sans-serif';

/**
 * fillText that narrows the text only when it is wider than maxW (phones; the Russian labels are
 * longer). When it fits, this is the plain call — wide screens draw exactly what they drew before.
 */
function fillFit(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number): void {
  if (ctx.measureText(text).width > maxW) ctx.fillText(text, x, y, Math.max(1, maxW));
  else ctx.fillText(text, x, y);
}
/**
 * Step between labelled ticks: the usual `base`, doubled only while neighbouring labels would touch
 * (narrow screens). Where the usual step fits, it is returned unchanged.
 */
function tickStep(ctx: CanvasRenderingContext2D, base: number, span: number, plotW: number, widest: string): number {
  const need = ctx.measureText(widest).width + 8;
  let step = base;
  while (step < span && (step / span) * plotW < need) step *= 2;
  return step;
}
/** Room for a label centred at cx on a canvas cssW wide. */
const centredRoom = (cx: number, cssW: number): number => 2 * Math.min(cx, cssW - cx) - 4;

function drawCaption(ctx: CanvasRenderingContext2D, cssW: number, plotH: number, caption: string): void {
  ctx.strokeStyle = PAL.grid;
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(12, plotH + 6); ctx.lineTo(cssW - 12, plotH + 6); ctx.stroke();
  ctx.font = '12px "Golos Text", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = PAL.body;
  ctx.fillText(caption, 12, plotH + 22);
  ctx.fillStyle = PAL.dim;
  ctx.fillText(tf('chart.caption.footer', { date: new Date().toISOString().slice(0, 10) }), 12, plotH + 37);
}

/** Current configuration line baked into exported charts (stands alone on a printed poster). */
function configCaption(chartTitle: string): string {
  const mats = state.singleLayer
    ? tu(`${MAT_LABEL[state.material]} ${state.thickness.toFixed(1)} g/cm²`)
    : tu(`${MAT_LABEL[state.material]} ${state.thickness.toFixed(1)} + ${MAT_LABEL[state.layer2.material]} ${state.layer2.thickness.toFixed(1)} g/cm²`);
  const mode = state.mode === 'fragmentation' ? t('chart.caption.modeFrag') : t('chart.caption.modePrim');
  return tf('chart.caption.config', {
    title: chartTitle,
    preset: PRESET_LABEL[state.preset] ?? state.preset,
    mats,
    W: state.W,
    mode,
    days: state.duration,
  });
}

/** Print-only sensitivity chart (the on-screen panel is HTML; posters need a canvas). */
function renderSensitivityCanvas(canvas: HTMLCanvasElement, cssW: number, dpr: number, rows: SensRow[], caption: string): void {
  const padT = 24;
  const rowH = 74;
  const cssH = padT + rows.length * rowH + 6;
  canvas.width = cssW * dpr;
  canvas.height = (cssH + EXPORT_CAPTION_H) * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = PAL.panel;
  ctx.fillRect(0, 0, cssW, cssH + EXPORT_CAPTION_H);
  const maxAbs = Math.max(20, ...rows.filter((r) => Number.isFinite(r.pct)).map((r) => Math.abs(r.pct)));
  rows.forEach((r, i) => {
    const y = padT + i * rowH;
    ctx.font = '14px "Golos Text", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = PAL.text;
    ctx.fillText(r.label, 16, y + 14);
    ctx.textAlign = 'right';
    ctx.fillStyle = PAL.dim;
    ctx.fillText(Number.isFinite(r.pct) ? tu(`${r.pct >= 0 ? '+' : ''}${r.pct.toFixed(1)}% mission total`) : '—', cssW - 16, y + 14);
    if (Number.isFinite(r.pct)) {
      const barW = cssW - 32;
      ctx.fillStyle = PAL.well;
      ctx.fillRect(16, y + 24, barW, 10);
      ctx.strokeStyle = PAL.edge;
      ctx.strokeRect(16.5, y + 24.5, barW - 1, 9);
      ctx.fillStyle = r.pct > 0 ? PAL.warn : PAL.trace.water; // red = raises dose, green = lowers it
      ctx.fillRect(16, y + 24, (Math.abs(r.pct) / maxAbs) * barW, 10);
    }
    ctx.font = '12px "Golos Text", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = PAL.dim;
    ctx.fillText(r.note, 16, y + 52);
  });
  drawCaption(ctx, cssW, cssH, caption);
}

/** Re-render the requested chart into an offscreen canvas at print resolution and download it. */
function exportChartPNG(
  kind: 'dose' | 'timeline' | 'spectrum' | 'spectrumShielded' | 'sensitivity',
  btn: HTMLButtonElement,
): void {
  const off = document.createElement('canvas');
  if (kind === 'dose') {
    if (!curves) return;
    renderDoseChart(off, EXPORT_W, EXPORT_DPR, configCaption(t('chart.caption.dose')));
  } else if (kind === 'timeline') {
    if (!curves) return;
    renderTimeline(off, EXPORT_W, EXPORT_DPR, configCaption(t('chart.caption.timeline')));
  } else if (kind === 'spectrum') {
    if (!spectrum) return;
    renderSpectrumChart(off, EXPORT_W, EXPORT_DPR, tf('chart.caption.spectrum', { W: state.W }));
  } else if (kind === 'spectrumShielded') {
    // the caption is built from live state, so the curve must belong to that same state
    if (!shieldedSpec || shieldedSpecKey !== shieldConfigKey()) return;
    renderSpectrumChart(
      off,
      EXPORT_W,
      EXPORT_DPR,
      configCaption(t('chart.caption.shielded')),
      shieldedSpec,
      AXIS_RESIDUAL,
    );
  } else {
    const rows = sensitivityRows();
    if (!rows) return;
    renderSensitivityCanvas(off, EXPORT_W, EXPORT_DPR, rows, configCaption(t('chart.caption.sens')));
  }
  off.toBlob((blob) => {
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `dosefield_${kind}_${PRESET_CODE[state.preset] ?? 'custom'}_${new Date().toISOString().slice(0, 10)}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
    const prev = btn.textContent;
    btn.textContent = t('index.export.saved');
    setTimeout(() => { btn.textContent = prev; }, 1300);
  }, 'image/png');
}

// ---- Fig. 1 view state (display only) ----------------------------------------------
// The x-range can be zoomed by dragging; the y-axis is always fixed by ALL five curves over the full
// 0–40 g/cm² range, so a zoomed view, a hidden curve or a different configuration never rescales it
// (identical axes keep comparisons honest). Exports always draw the full range.
const DOSE_T_FULL = 40;
const DOSE_MIN_SPAN = 2; // g/cm²: the narrowest zoom (two grid nodes at the 1 g/cm² curve spacing)
let doseView = { t0: 0, t1: DOSE_T_FULL };
const hiddenMat = new Set<MaterialKey>(); // curves switched off with the series chips
let showDoseLabels = true; // direct labels at the curve ends + legend marks

function drawChart(): void {
  const canvas = $<HTMLCanvasElement>('chart');
  renderDoseChart(canvas, canvas.clientWidth || 900, window.devicePixelRatio || 1);
}
function renderDoseChart(canvas: HTMLCanvasElement, cssW: number, dpr: number, caption?: string): void {
  if (!curves) return;
  const cssH = 420;
  const totalH = cssH + (caption ? EXPORT_CAPTION_H : 0);
  canvas.width = cssW * dpr;
  canvas.height = totalH * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, totalH);
  if (caption) { ctx.fillStyle = PAL.panel; ctx.fillRect(0, 0, cssW, totalH); }

  const labelsOn = !!caption || showDoseLabels;
  const pad = { l: 60, r: labelsOn ? 104 : 18, t: 14, b: 40 }; // r: room for the direct curve labels
  const plotW = cssW - pad.l - pad.r;
  const plotH = cssH - pad.t - pad.b;

  const tMax = DOSE_T_FULL;
  const v0 = caption ? 0 : doseView.t0; // visible areal-density window, g/cm²
  const v1 = caption ? tMax : doseView.t1;
  let hMax = 0;
  for (const m of Object.keys(curves)) for (const p of curves[m]!) hMax = Math.max(hMax, p.H);
  hMax = Math.ceil(hMax * 1.1 * 2) / 2 || 3;

  const xOf = (t: number) => pad.l + ((t - v0) / (v1 - v0)) * plotW;
  const yOf = (h: number) => pad.t + plotH - (h / hMax) * plotH;

  // grid + axes
  ctx.strokeStyle = PAL.grid;
  ctx.fillStyle = PAL.dim;
  ctx.font = TICK_FONT;
  ctx.lineWidth = 1;
  for (let h = 0; h <= hMax + 1e-9; h += 0.5) {
    const y = yOf(h);
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(cssW - pad.r, y); ctx.stroke();
    ctx.textAlign = 'right'; ctx.fillText(h.toFixed(1), pad.l - 8, y + 4);
  }
  const span = v1 - v0;
  const gStep = span > 20 ? 5 : span > 8 ? 2 : span > 4 ? 1 : 0.5; // grid step of the visible window
  const tLabelStep = tickStep(ctx, gStep, span, plotW, String(tMax)); // the grid step unless the labels would touch
  for (let t = Math.ceil(v0 / gStep - 1e-9) * gStep; t <= v1 + 1e-9; t += gStep) {
    const x = xOf(t);
    ctx.strokeStyle = PAL.gridFaint;
    ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, pad.t + plotH); ctx.stroke();
    if (Math.abs(t / tLabelStep - Math.round(t / tLabelStep)) < 1e-6) { ctx.textAlign = 'center'; ctx.fillText(String(t), x, cssH - pad.b + 18); }
  }
  ctx.strokeStyle = PAL.edge;
  ctx.beginPath(); ctx.moveTo(pad.l, pad.t + plotH + 0.5); ctx.lineTo(cssW - pad.r, pad.t + plotH + 0.5); ctx.stroke();
  ctx.font = AXIS_LABEL_FONT;
  ctx.fillStyle = PAL.body; ctx.textAlign = 'center';
  fillFit(ctx, t('chart.dose.x'), pad.l + plotW / 2, cssH - 4, centredRoom(pad.l + plotW / 2, cssW));
  ctx.save(); ctx.translate(14, pad.t + plotH / 2); ctx.rotate(-Math.PI / 2);
  fillFit(ctx, t('chart.dose.y'), 0, 0, centredRoom(pad.t + plotH / 2, cssH)); ctx.restore();

  // everything that follows the data is clipped to the plot rectangle (zoomed views)
  ctx.save();
  ctx.beginPath(); ctx.rect(pad.l, pad.t - 6, plotW, plotH + 12); ctx.clip();

  // Phase A: shaded ±input-uncertainty band around the ACTIVE material's curve
  // (H·(1±bandRel); input propagation only — the un-modeled-secondaries gap is separate).
  if (bandRel > 0 && !hiddenMat.has(state.material)) {
    const pts = curves[state.material]!;
    ctx.fillStyle = PAL.band;
    ctx.beginPath();
    pts.forEach((p, i) => { const x = xOf(p.t); const y = yOf(Math.min(p.H * (1 + bandRel), hMax)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i]!;
      ctx.lineTo(xOf(p.t), yOf(p.H * (1 - bandRel)));
    }
    ctx.closePath();
    ctx.fill();
  }

  // traces: every curve fully opaque (FIG1_CURVE.alpha), so each keeps its ≥ 3:1 *-line contrast;
  // the selected one stands out by width and by its bold label
  for (const m of ['aluminum', 'polyethylene', 'water', 'hydrogen', 'methane'] as const) {
    if (hiddenMat.has(m)) continue;
    const pts = curves[m]!;
    ctx.strokeStyle = LINE[m];
    ctx.lineWidth = m === state.material ? FIG1_CURVE.selectedWidth : FIG1_CURVE.otherWidth;
    ctx.globalAlpha = FIG1_CURVE.alpha;
    // dashed past the depth where the app calls the value a rough estimate, as in the other figures
    const cut = roughFrom(m);
    const nodes: [number, number][] = pts.map((p) => [p.t, p.H]);
    const join: [number, number] = [cut, interp(pts, cut).H];
    for (const [dash, seg] of [[[], [...nodes.filter(([t]) => t < cut), join]], [[6, 4], [join, ...nodes.filter(([t]) => t > cut)]]] as const) {
      ctx.setLineDash(dash);
      ctx.beginPath();
      seg.forEach(([gcm2, h], i) => { const x = xOf(gcm2); const y = yOf(h); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  ctx.globalAlpha = 1;
  // where the selected curve turns dashed, with its meaning, so an exported PNG explains itself
  if (!hiddenMat.has(state.material)) {
    const x = xOf(roughFrom(state.material));
    const y = pad.t + plotH;
    ctx.strokeStyle = LINE[state.material]; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 9); ctx.stroke();
    ctx.font = TICK_FONT; ctx.fillStyle = PAL.dim; ctx.textAlign = 'left';
    if (x >= pad.l && x + 5 + ctx.measureText(t('fig.rough')).width <= cssW - pad.r) ctx.fillText(t('fig.rough'), x + 5, y - 5);
  }

  // pinned baseline (on screen only): its dose rate as a reference line, its configuration as a ring
  if (!caption && baseline) {
    const by = yOf(baseline.H);
    ctx.strokeStyle = PAL.body; ctx.lineWidth = 1; ctx.setLineDash([2, 4]);
    ctx.beginPath(); ctx.moveTo(pad.l, by); ctx.lineTo(cssW - pad.r, by); ctx.stroke();
    ctx.setLineDash([]);
    if (baseline.markT >= v0 && baseline.markT <= v1) {
      ctx.beginPath(); ctx.arc(xOf(baseline.markT), by, 5, 0, Math.PI * 2);
      ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.5; ctx.stroke();
    }
    ctx.font = '500 11px "Golos Text", system-ui, sans-serif';
    ctx.fillStyle = PAL.body; ctx.textAlign = 'left';
    ctx.fillText(t('ws.legend.baseline'), pad.l + 6, by - 5);
  }

  // current-config marker — single-layer: (thickness, dose) on the active curve; two-layer:
  // (total areal density, two-layer dose) plotted against the single-material reference curves.
  const rd = readout();
  const markT = state.singleLayer ? state.thickness : state.thickness + state.layer2.thickness;
  const mx = xOf(Math.min(markT, tMax));
  const my = yOf(rd.H);
  ctx.strokeStyle = PAL.mark;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath(); ctx.moveTo(mx, pad.t); ctx.lineTo(mx, pad.t + plotH); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = PAL.mark;
  ctx.beginPath(); ctx.arc(mx, my, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = LINE[state.material]; ctx.lineWidth = 2; ctx.stroke();

  // on-screen only: remember the plot geometry for the hover read-out and the drag zoom, and draw
  // the crosshair and the visible curve points at the hovered grid node (exports carry no hover state)
  if (!caption) {
    doseHoverGeom = { padL: pad.l, plotW, t0: v0, t1: v1 };
    if (doseHoverT !== null) {
      const hx = xOf(doseHoverT);
      ctx.strokeStyle = PAL.dim; ctx.lineWidth = 1; ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.moveTo(hx, pad.t); ctx.lineTo(hx, pad.t + plotH); ctx.stroke();
      ctx.setLineDash([]);
      for (const m of MATERIAL_KEYS) {
        if (hiddenMat.has(m)) continue;
        const p = curves[m]!.find((q) => Math.abs(q.t - doseHoverT!) < 1e-9);
        if (p) {
          ctx.fillStyle = LINE[m];
          ctx.beginPath(); ctx.arc(hx, yOf(p.H), 4, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = PAL.panel; ctx.lineWidth = 2; ctx.stroke();
        }
      }
    }
  }
  ctx.restore(); // end of the plot clip

  // direct labels at the right edge, in curve order, pushed apart so none overlap (no legend
  // lookup needed from across the room); the block is shifted up if it runs off the plot
  if (labelsOn) {
    const labels = (['aluminum', 'polyethylene', 'water', 'hydrogen', 'methane'] as const)
      .filter((m) => !hiddenMat.has(m))
      .map((m) => ({ m, y: yOf(interp(curves![m]!, v1).H) }))
      .sort((a, b) => a.y - b.y);
    for (let i = 1; i < labels.length; i++) labels[i]!.y = Math.max(labels[i]!.y, labels[i - 1]!.y + 15);
    const overflow = labels.length ? labels[labels.length - 1]!.y - (pad.t + plotH) : 0;
    if (overflow > 0) for (const lab of labels) lab.y -= overflow;
    ctx.textAlign = 'left';
    for (const lab of labels) {
      const x = cssW - pad.r + 8;
      ctx.fillStyle = LINE[lab.m]; // the label's line swatch matches its curve
      ctx.fillRect(x, lab.y - 1.5, 10, 3);
      ctx.font = lab.m === state.material ? '600 12.5px "Golos Text", system-ui, sans-serif' : '12px "Golos Text", system-ui, sans-serif';
      ctx.fillStyle = lab.m === state.material ? PAL.ink : PAL.body;
      ctx.fillText(CURVE_LABEL[lab.m], x + 14, lab.y + 4);
    }
  }

  if (caption) drawCaption(ctx, cssW, cssH, caption);
}

// ---- Fig. 1 hover read-out --------------------------------------------------------
// Display only: the tooltip shows H of the visible materials at the grid node of the ALREADY
// computed curves nearest to the pointer (no interpolation, no new computation), formatted
// as the curves' own values. Built with createElement/textContent — never innerHTML.
let doseHoverGeom: { padL: number; plotW: number; t0: number; t1: number } | null = null;
let doseHoverT: number | null = null; // areal density of the hovered grid node, g/cm²

/** A chart tooltip element, appended to the canvas's .plot wrapper (aria-hidden: the readouts carry the numbers). */
function makeTip(canvas: HTMLCanvasElement): HTMLDivElement {
  const tip = document.createElement('div');
  tip.className = 'chart-tip';
  tip.setAttribute('aria-hidden', 'true');
  tip.hidden = true;
  canvas.parentElement!.appendChild(tip);
  return tip;
}
interface TipRow { name: string; value: string; color: string; active?: boolean }
/** Fill a tooltip (head, one row per series, unit) and place it beside the pointer. */
function showTip(tip: HTMLDivElement, canvas: HTMLCanvasElement, px: number, head: string, rows: TipRow[], unit: string): void {
  tip.replaceChildren();
  const h = document.createElement('div');
  h.className = 'tip-head';
  h.textContent = head;
  tip.appendChild(h);
  for (const r of rows) {
    const row = document.createElement('div');
    row.className = 'tip-row' + (r.active ? ' is-active' : '');
    row.style.setProperty('--c', r.color);
    const name = document.createElement('span');
    name.textContent = r.name;
    const val = document.createElement('b');
    val.textContent = r.value;
    row.append(name, val);
    tip.appendChild(row);
  }
  const u = document.createElement('div');
  u.className = 'tip-unit';
  u.textContent = unit;
  tip.appendChild(u);
  tip.hidden = false;
  // beside the pointer, flipped to its left in the right part of the plot
  const rect = canvas.getBoundingClientRect();
  const host = canvas.parentElement!.getBoundingClientRect();
  const x = rect.left - host.left + px;
  const flip = px > rect.width * 0.62;
  tip.style.left = `${flip ? x - 14 : x + 14}px`;
  tip.style.top = `${rect.top - host.top + 24}px`;
  tip.style.transform = flip ? 'translateX(-100%)' : 'none';
}

function initDoseTooltip(): void {
  const canvas = $<HTMLCanvasElement>('chart');
  const tip = makeTip(canvas);

  const hide = (): void => {
    doseHoverT = null;
    tip.hidden = true;
    drawChart();
  };
  canvas.addEventListener('pointerleave', hide);
  canvas.addEventListener('pointermove', (ev) => {
    if (!curves || !doseHoverGeom || zoomDragging) return;
    const rect = canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const g = doseHoverGeom;
    const tPtr = g.t0 + ((px - g.padL) / g.plotW) * (g.t1 - g.t0); // g/cm² under the pointer
    if (tPtr < g.t0 - 0.5 || tPtr > g.t1 + 0.5) {
      hide();
      return;
    }
    // nearest grid node of the active curve (all five curves share the same grid)
    const pts = curves[state.material]!;
    let node = pts[0]!;
    for (const p of pts) if (Math.abs(p.t - tPtr) < Math.abs(node.t - tPtr)) node = p;
    if (doseHoverT !== node.t) {
      doseHoverT = node.t;
      drawChart();
    }
    const rows = MATERIAL_KEYS.filter((m) => !hiddenMat.has(m))
      .map((m) => ({ m, p: curves![m]!.find((q) => Math.abs(q.t - node.t) < 1e-9) }))
      .filter((r): r is { m: MaterialKey; p: CurvePoint } => !!r.p)
      .sort((a, b) => b.p.H - a.p.H);
    showTip(
      tip,
      canvas,
      px,
      tu(`${node.t.toFixed(1)} g/cm²`),
      rows.map((r) => ({ name: CURVE_LABEL[r.m], value: r.p.H.toFixed(2), color: `var(${MAT_VAR[r.m]})`, active: r.m === state.material })),
      t('chart.tip.unit'),
    );
  });
}

// ---- drag-to-zoom on the x-axis (Fig. 1, 3, 4) -------------------------------------
// Mouse / pen drag across the plot selects an x-range; a click without a drag does nothing. The
// selection is reported as fractions of the plot width; each chart maps them onto its own axis.
let zoomDragging = false;
function attachZoom(
  canvas: HTMLCanvasElement,
  geom: () => { padL: number; plotW: number } | null,
  onZoom: (f0: number, f1: number) => void,
): void {
  const sel = document.createElement('div');
  sel.className = 'zoom-sel';
  sel.hidden = true;
  canvas.parentElement!.appendChild(sel);
  let x0 = 0;
  let active = false;
  const frac = (px: number): number => {
    const g = geom();
    return g ? Math.min(1, Math.max(0, (px - g.padL) / g.plotW)) : 0;
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || e.button !== 0 || !geom()) return;
    active = true;
    x0 = e.clientX - canvas.getBoundingClientRect().left;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!active) return;
    const g = geom();
    if (!g) return;
    const x = e.clientX - canvas.getBoundingClientRect().left;
    if (Math.abs(x - x0) < 4) return;
    zoomDragging = true;
    const a = g.padL + frac(Math.min(x, x0)) * g.plotW;
    const b = g.padL + frac(Math.max(x, x0)) * g.plotW;
    const off = canvas.offsetLeft;
    sel.style.left = `${off + a}px`;
    sel.style.width = `${b - a}px`;
    sel.style.top = `${canvas.offsetTop}px`;
    sel.style.height = `${canvas.offsetHeight}px`;
    sel.hidden = false;
  });
  const end = (e: PointerEvent): void => {
    if (!active) return;
    active = false;
    sel.hidden = true;
    const x = e.clientX - canvas.getBoundingClientRect().left;
    const wasDrag = zoomDragging;
    zoomDragging = false;
    if (wasDrag && Math.abs(x - x0) >= 8) {
      const f0 = frac(Math.min(x, x0));
      const f1 = frac(Math.max(x, x0));
      if (f1 > f0) onZoom(f0, f1);
    }
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
}

function initDoseZoom(): void {
  const reset = $<HTMLButtonElement>('resetDose');
  attachZoom($<HTMLCanvasElement>('chart'), () => doseHoverGeom, (f0, f1) => {
    const { t0, t1 } = doseView;
    let a = t0 + f0 * (t1 - t0);
    let b = t0 + f1 * (t1 - t0);
    if (b - a < DOSE_MIN_SPAN) { const c = (a + b) / 2; a = c - DOSE_MIN_SPAN / 2; b = c + DOSE_MIN_SPAN / 2; }
    a = Math.max(0, a); b = Math.min(DOSE_T_FULL, b);
    doseView = { t0: Math.round(a * 2) / 2, t1: Math.round(b * 2) / 2 }; // on the 0.5 g/cm² slider grid
    if (doseView.t1 - doseView.t0 < DOSE_MIN_SPAN) doseView = { t0: 0, t1: DOSE_T_FULL };
    reset.disabled = doseView.t0 === 0 && doseView.t1 === DOSE_T_FULL;
    drawChart();
  });
  reset.addEventListener('click', () => {
    doseView = { t0: 0, t1: DOSE_T_FULL };
    reset.disabled = true;
    drawChart();
  });
  // series chips: switch each material curve on and off (the y-axis does not move)
  const host = $('doseSeries');
  for (const m of MATERIAL_KEYS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'series-chip';
    b.dataset.mat = m;
    b.setAttribute('aria-pressed', 'true');
    b.textContent = CURVE_LABEL[m];
    b.addEventListener('click', () => {
      if (hiddenMat.has(m)) hiddenMat.delete(m);
      else hiddenMat.add(m);
      b.setAttribute('aria-pressed', String(!hiddenMat.has(m)));
      drawChart();
    });
    host.appendChild(b);
  }
  const lg = $<HTMLButtonElement>('legendDose');
  lg.addEventListener('click', () => {
    showDoseLabels = !showDoseLabels;
    lg.setAttribute('aria-pressed', String(showDoseLabels));
    $('doseLegend').classList.toggle('marks-off', !showDoseLabels);
    drawChart();
  });
}

// Cumulative dose over the mission (Feature 3). Linear accumulation = constant GCR rate
// (no solar-cycle variation or SPE spikes — labeled). Reference lines + career-limit crossing.
function drawTimeline(): void {
  const canvas = $<HTMLCanvasElement>('timeline');
  if (!canvas) return;
  renderTimeline(canvas, canvas.clientWidth || 900, window.devicePixelRatio || 1);
}
function renderTimeline(canvas: HTMLCanvasElement, cssW: number, dpr: number, caption?: string): void {
  const cssH = 320;
  const totalH = cssH + (caption ? EXPORT_CAPTION_H : 0);
  canvas.width = cssW * dpr;
  canvas.height = totalH * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, totalH);
  if (caption) { ctx.fillStyle = PAL.panel; ctx.fillRect(0, 0, cssW, totalH); }

  const pad = { l: 56, r: 16, t: 18, b: 36 };
  const plotW = cssW - pad.l - pad.r;
  const plotH = cssH - pad.t - pad.b;

  const rate = readout().H; // mSv/day (constant)
  const days = Math.max(1, state.duration);
  const totalSv = (rate * days) / 1000;
  const CAREER = NASA_CAREER_LIMIT_MSV / 1000; // 0.6 Sv
  const ANNUAL = 0.05; // Sv — NCRP occupational reference, not a current NASA mission limit

  const yMax = Math.max(CAREER * 1.08, totalSv * 1.12, ANNUAL * 1.4);
  const xOf = (d: number) => pad.l + (d / days) * plotW;
  const yOf = (sv: number) => pad.t + plotH - (Math.min(sv, yMax) / yMax) * plotH;

  ctx.font = TICK_FONT;
  let ystep = yMax > 0.5 ? 0.1 : 0.02;
  while ((ystep / yMax) * plotH < 16) ystep *= 2; // long, high-dose missions: no stacked tick labels
  for (let v = 0; v <= yMax + 1e-9; v += ystep) {
    const y = yOf(v);
    ctx.strokeStyle = PAL.grid; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(cssW - pad.r, y); ctx.stroke();
    ctx.fillStyle = PAL.dim; ctx.textAlign = 'right'; ctx.fillText(v.toFixed(2), pad.l - 8, y + 4);
  }
  const xstep = tickStep(ctx, days <= 30 ? 5 : days <= 200 ? 30 : 60, days, plotW, String(Math.round(days)));
  for (let d = 0; d <= days + 1e-9; d += xstep) {
    ctx.fillStyle = PAL.dim; ctx.textAlign = 'center'; ctx.fillText(String(Math.round(d)), xOf(d), cssH - pad.b + 18);
  }
  ctx.font = AXIS_LABEL_FONT;
  ctx.fillStyle = PAL.body; ctx.textAlign = 'center';
  fillFit(ctx, t('chart.timeline.x'), pad.l + plotW / 2, cssH - 4, centredRoom(pad.l + plotW / 2, cssW));
  ctx.save(); ctx.translate(14, pad.t + plotH / 2); ctx.rotate(-Math.PI / 2);
  fillFit(ctx, t('chart.timeline.y'), 0, 0, centredRoom(pad.t + plotH / 2, cssH)); ctx.restore();

  /** Text with a halo in the panel colour, so a line under it never runs through the letters. */
  const haloText = (text: string, x: number, y: number, maxW: number): void => {
    const narrow = ctx.measureText(text).width > maxW;
    ctx.save();
    ctx.strokeStyle = PAL.panel; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.setLineDash([]);
    if (narrow) ctx.strokeText(text, x, y, Math.max(1, maxW)); else ctx.strokeText(text, x, y);
    ctx.restore();
    fillFit(ctx, text, x, y, maxW);
  };
  // what is already on the plot, for placing the «limit reached» label: reference lines and their labels
  const refYs: number[] = [];
  const taken: { x0: number; x1: number; y0: number; y1: number }[] = [];
  const refLabels: (() => void)[] = []; // drawn after the lines, so none of them crosses the letters
  const refLine = (sv: number, color: string, label: string): void => {
    if (sv > yMax) return;
    const y = yOf(sv);
    ctx.strokeStyle = color; ctx.setLineDash([6, 4]); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(cssW - pad.r, y); ctx.stroke();
    ctx.setLineDash([]);
    const maxW = cssW - 2 - (pad.l + 6);
    refLabels.push(() => { ctx.font = AXIS_LABEL_FONT; ctx.fillStyle = color; ctx.textAlign = 'left'; haloText(label, pad.l + 6, y - 5, maxW); });
    refYs.push(y);
    taken.push({ x0: pad.l + 6, x1: pad.l + 6 + Math.min(ctx.measureText(label).width, maxW), y0: y - 17, y1: y - 2 });
  };
  refLine(ANNUAL, PAL.dim, t('chart.timeline.annual'));
  refLine(CAREER, PAL.warn, t('chart.timeline.career'));

  // cumulative-dose line (straight, constant rate)
  ctx.strokeStyle = PAL.dose; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(xOf(0), yOf(0)); ctx.lineTo(xOf(days), yOf(totalSv)); ctx.stroke();
  ctx.fillStyle = PAL.mark;
  ctx.beginPath(); ctx.arc(xOf(days), yOf(totalSv), 4, 0, Math.PI * 2); ctx.fill();

  if (rate > 0 && totalSv > CAREER) {
    const crossDay = (CAREER * 1000) / rate; // cumulative = 600 mSv
    if (crossDay <= days) {
      const x = xOf(crossDay);
      ctx.strokeStyle = PAL.warn; ctx.setLineDash([3, 3]); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x, pad.t + 8); ctx.lineTo(x, pad.t + plotH); ctx.stroke(); // starts below the «H above 600 mSv» label
      ctx.setLineDash([]);
      for (const draw of refLabels.splice(0)) draw();
      ctx.fillStyle = PAL.warn; ctx.font = '600 12px "Golos Text", system-ui, sans-serif';
      // The label goes beside the dashed day line, never across it, and clear of the cumulative line,
      // the reference lines and their labels. Tried in order: full text left of the day line, then
      // right of it, then the short text («307-е сутки») left and right; first on the row just above
      // the axis, then on the row above the NCRP label. If nothing is clear (very narrow screens),
      // the first choice, narrowed, on a halo.
      const day = Math.round(crossDay);
      const texts = [tf('chart.timeline.reached', { day }), tf('chart.timeline.reachedShort', { day })];
      const bottom = pad.t + plotH;
      const annualY = yOf(ANNUAL);
      const rows = [bottom - 5, annualY - 22].filter((b) => b - 11 > pad.t + 14);
      // x of the cumulative line at height y (it rises left to right)
      const xLine = (y: number): number => xOf(((bottom - y) / plotH) * yMax * 1000 / rate);
      const clear = (x0: number, x1: number, base: number): boolean => {
        const y0 = base - 11;
        const y1 = base + 3;
        if (x0 < pad.l + 2 || x1 > cssW - pad.r) return false;
        if (x1 + 3 > xLine(y1) && x0 - 3 < xLine(y0)) return false; // crosses the cumulative line
        if (refYs.some((ry) => ry > y0 - 2 && ry < y1 + 2)) return false;
        return !taken.some((b) => x0 < b.x1 + 4 && x1 > b.x0 - 4 && y0 < b.y1 && y1 > b.y0);
      };
      let placed = false;
      for (const base of rows) {
        for (const text of texts) {
          const w = ctx.measureText(text).width;
          for (const left of [true, false]) {
            const x0 = left ? x - 6 - w : x + 6;
            if (placed || !clear(x0, x0 + w, base)) continue;
            ctx.textAlign = 'left';
            haloText(text, x0, base, w);
            placed = true;
          }
        }
      }
      if (!placed) {
        const roomLeft = x - 6 - (pad.l + 2);
        const roomRight = cssW - pad.r - (x + 6);
        const left = roomLeft >= roomRight;
        ctx.textAlign = left ? 'right' : 'left';
        haloText(texts[1]!, left ? x - 6 : x + 6, bottom - 5, Math.max(1, left ? roomLeft : roomRight));
      }
    }
    ctx.fillStyle = PAL.warn; ctx.textAlign = 'right'; ctx.font = '700 13px "Golos Text", system-ui, sans-serif';
    ctx.fillText(t('chart.timeline.exceeds'), cssW - pad.r, pad.t + 2);
  }
  for (const draw of refLabels) draw(); // the mark is not reached

  if (caption) drawCaption(ctx, cssW, cssH, caption);
}

// ---- dose spectrum charts (v2.2 incident; v2.3 adds the behind-shield panel) ----
// Log–log plots of the differential dose-equivalent contribution per ion energy. Each panel
// draws the integrand of a dose the model already computes — the chart resolves in energy what
// the readout integrates — and each is drawn on ITS OWN abscissa:
//   · incident panel  → INCIDENT kinetic energy T (the argument of the Matthiä flux), 10…1e5
//   · shielded panel  → RESIDUAL energy E_out at the scoring point behind the stack, 1…1e5
// The two are different physical variables. Nothing is re-projected from one axis onto the
// other, and they are never superimposed: side by side, separately labelled, separate scales.
function fmtEnergy(T: number): string {
  if (T >= 1000) return tu(`${(T / 1000).toFixed(T >= 10000 ? 0 : 1)}k`);
  return String(Math.round(T));
}

/** Which energy variable a spectrum panel is differential in — sets the axis and its label. */
interface SpecAxis {
  lo: number; // MeV/n at the left edge
  hi: number; // MeV/n at the right edge
  xLabel: string;
}
const AXIS_INCIDENT: SpecAxis = { lo: T_INCIDENT_LO, hi: T_INCIDENT_HI, xLabel: t('chart.spec.xIncident') };
const AXIS_RESIDUAL: SpecAxis = { lo: E_RESIDUAL_LO, hi: E_RESIDUAL_HI, xLabel: t('chart.spec.xResidual') };

// View state of the two spectrum panels (display only): the visible x-window in log10 of the panel's
// own energy variable, or null for the full axis. The y-axis always spans the same five decades below
// the total's maximum, whatever the zoom.
type SpecKind = 'incident' | 'shielded';
const specView: Record<SpecKind, { lo: number; hi: number } | null> = { incident: null, shielded: null };
const specGeom: Record<SpecKind, { padL: number; plotW: number; lo: number; hi: number } | null> = { incident: null, shielded: null };
const specHover: Record<SpecKind, number | null> = { incident: null, shielded: null }; // index into data.T
const SPEC_MIN_DECADES = 0.5;

function drawSpectrum(): void {
  const canvas = $<HTMLCanvasElement>('spectrum');
  if (!canvas) return;
  renderSpectrumChart(canvas, canvas.clientWidth || 900, window.devicePixelRatio || 1, undefined, spectrum, AXIS_INCIDENT, 'incident');
}
function drawShieldedSpectrum(): void {
  const canvas = $<HTMLCanvasElement>('spectrumShielded');
  if (!canvas) return;
  renderSpectrumChart(canvas, canvas.clientWidth || 900, window.devicePixelRatio || 1, undefined, shieldedSpec, AXIS_RESIDUAL, 'shielded');
  const note = document.getElementById('shieldedSpecClosure');
  if (note) {
    note.textContent = shieldedSpec
      ? tu(`∫ over this axis = ${shieldedSpec.integral.toFixed(3)} mSv/day — the shielded dose rate of this configuration`)
      : t('index.computing');
  }
}
function renderSpectrumChart(
  canvas: HTMLCanvasElement,
  cssW: number,
  dpr: number,
  caption?: string,
  data: SpectrumData | null = spectrum,
  axis: SpecAxis = AXIS_INCIDENT,
  kind?: SpecKind, // on-screen panel: its zoom window and hover state apply (exports pass none)
): void {
  if (!data) return;
  const cssH = 340;
  const totalH = cssH + (caption ? EXPORT_CAPTION_H : 0);
  canvas.width = cssW * dpr;
  canvas.height = totalH * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, totalH);
  if (caption) { ctx.fillStyle = PAL.panel; ctx.fillRect(0, 0, cssW, totalH); }

  const pad = { l: 64, r: 16, t: 20, b: 40 };
  const plotW = cssW - pad.l - pad.r;
  const plotH = cssH - pad.t - pad.b;

  // x: this panel's own energy variable and range; y: 5 decades down from the total's maximum
  const xExpLo = Math.round(Math.log10(axis.lo));
  const xExpHi = Math.round(Math.log10(axis.hi));
  const view = kind ? specView[kind] : null;
  const vLo = view ? view.lo : xExpLo; // visible window, log10(MeV/n)
  const vHi = view ? view.hi : xExpHi;
  const xDecades = vHi - vLo;
  const vMax = Math.max(...data.total);
  const expHi = Math.ceil(Math.log10(vMax));
  const Y_DECADES = 5;
  const expLo = expHi - Y_DECADES;
  const xOf = (T: number): number => pad.l + ((Math.log10(T) - vLo) / xDecades) * plotW;
  const yOf = (v: number): number => {
    const lv = Math.log10(Math.max(v, Math.pow(10, expLo)));
    return pad.t + plotH - ((lv - expLo) / Y_DECADES) * plotH;
  };

  ctx.font = TICK_FONT;
  ctx.lineWidth = 1;
  // y grid: one line per decade
  for (let ex = expLo; ex <= expHi; ex++) {
    const y = yOf(Math.pow(10, ex));
    ctx.strokeStyle = PAL.grid;
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(cssW - pad.r, y); ctx.stroke();
    ctx.fillStyle = PAL.dim; ctx.textAlign = 'right';
    ctx.fillText(`1e${ex}`, pad.l - 8, y + 4);
  }
  // x grid: one line per decade of this panel's energy variable; a zoom narrower than about two
  // decades adds the 2× and 5× lines so the axis still carries at least two labelled ticks
  const xTicks: number[] = [];
  const mults = xDecades < 2 ? [1, 2, 5] : [1];
  for (let ex = Math.floor(vLo); ex <= Math.ceil(vHi); ex++) {
    for (const k of mults) {
      const lv = ex + Math.log10(k);
      if (lv >= vLo - 1e-9 && lv <= vHi + 1e-9) xTicks.push(k * Math.pow(10, ex));
    }
  }
  for (const T of xTicks) {
    const x = xOf(T);
    ctx.strokeStyle = PAL.gridFaint;
    ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, pad.t + plotH); ctx.stroke();
  }
  ctx.strokeStyle = PAL.edge;
  ctx.beginPath(); ctx.moveTo(pad.l, pad.t + plotH + 0.5); ctx.lineTo(cssW - pad.r, pad.t + plotH + 0.5); ctx.stroke();
  // tick labels, right to left: each kept inside the canvas, and one that would overlap its right
  // neighbour is left out (narrow screens; the Russian «тыс.» is wider than «k») — a no-op when all fit
  ctx.fillStyle = PAL.dim; ctx.textAlign = 'center';
  let leftEdge = Infinity;
  for (let i = xTicks.length - 1; i >= 0; i--) {
    const T = xTicks[i]!;
    const tick = fmtEnergy(T);
    const w = ctx.measureText(tick).width;
    const cx = Math.min(xOf(T), cssW - 2 - w / 2);
    if (cx + w / 2 + 4 > leftEdge) continue;
    ctx.fillText(tick, cx, cssH - pad.b + 18);
    leftEdge = cx - w / 2;
  }
  ctx.font = AXIS_LABEL_FONT;
  ctx.fillStyle = PAL.body; ctx.textAlign = 'center';
  fillFit(ctx, axis.xLabel, pad.l + plotW / 2, cssH - 4, centredRoom(pad.l + plotW / 2, cssW));
  ctx.save(); ctx.translate(14, pad.t + plotH / 2); ctx.rotate(-Math.PI / 2);
  fillFit(ctx, t('chart.spec.y'), 0, 0, centredRoom(pad.t + plotH / 2, cssH)); ctx.restore();

  const trace = (ys: number[], color: string, width: number, alpha = 1): void => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < data!.T.length; i++) {
      const v = ys[i]!;
      if (v <= 0) continue; // log axis: skip empty bins
      const x = xOf(data!.T[i]!);
      const y = yOf(v);
      if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  };

  ctx.save();
  ctx.beginPath(); ctx.rect(pad.l, pad.t - 4, plotW, plotH + 8); ctx.clip();
  // per-ion overlays first (under the total)
  if (showIons) {
    // opaque *-line strokes: ≥ 3:1 on the panel in both themes (base colours at alpha 0.8 were 2.1:1)
    for (const k of SPEC_ION_KEYS) trace(data.perIon[k] ?? [], PAL.specLine[k]!, 1.3, ION_OVERLAY_ALPHA);
  }
  // total — the headline trace
  trace(data.total, PAL.spectrum, 2.2);

  // hover crosshair and the hovered node (on screen only)
  const hov = kind ? specHover[kind] : null;
  if (hov !== null && data.T[hov] !== undefined) {
    const hx = xOf(data.T[hov]!);
    ctx.strokeStyle = PAL.dim; ctx.lineWidth = 1; ctx.setLineDash([2, 3]);
    ctx.beginPath(); ctx.moveTo(hx, pad.t); ctx.lineTo(hx, pad.t + plotH); ctx.stroke();
    ctx.setLineDash([]);
    if ((data.total[hov] ?? 0) > 0) {
      ctx.fillStyle = PAL.spectrum;
      ctx.beginPath(); ctx.arc(hx, yOf(data.total[hov]!), 4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = PAL.panel; ctx.lineWidth = 2; ctx.stroke();
    }
  }
  ctx.restore();

  // peak-contribution marker (drawn label; the hover read-out gives values at any energy)
  const px = xOf(data.peakT);
  if (px >= pad.l - 0.5 && px <= pad.l + plotW + 0.5) {
    ctx.strokeStyle = PAL.accent;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(px, pad.t); ctx.lineTo(px, pad.t + plotH); ctx.stroke();
    ctx.setLineDash([]);
    // right of the marker, or left of it near the right edge (as on wide screens always); on a narrow
    // screen the other side if the usual one has no room, and if neither has, kept inside the plot
    // area (never over the y-axis ticks), narrowed if it is wider than the plot
    const peakLabel = tf('chart.spec.peak', { energy: fmtEnergy(data.peakT) });
    const peakW = ctx.measureText(peakLabel).width;
    const lo = pad.l + 4;
    const hi = cssW - 2;
    const fitsRight = px + 6 + peakW <= hi;
    const fitsLeft = px - 6 - peakW >= lo;
    const usualLeft = px > pad.l + plotW * 0.7;
    const left = usualLeft ? fitsLeft || !fitsRight : !fitsRight && fitsLeft;
    ctx.fillStyle = PAL.accent;
    if (left ? fitsLeft : fitsRight) {
      ctx.textAlign = left ? 'right' : 'left';
      ctx.fillText(peakLabel, left ? px - 6 : px + 6, pad.t + 12);
    } else {
      ctx.textAlign = 'right';
      fillFit(ctx, peakLabel, hi, pad.t + 12, hi - lo);
    }
  }

  if (kind) specGeom[kind] = { padL: pad.l, plotW, lo: vLo, hi: vHi };
  if (caption) drawCaption(ctx, cssW, cssH, caption);
}

/** Hover read-out and drag zoom of one spectrum panel. Values are the computed bins, never interpolated. */
function initSpectrumPanel(kind: SpecKind, canvasId: string, resetId: string): void {
  const canvas = $<HTMLCanvasElement>(canvasId);
  const reset = $<HTMLButtonElement>(resetId);
  const tip = makeTip(canvas);
  const data = (): SpectrumData | null => (kind === 'incident' ? spectrum : shieldedSpec);
  const redraw = (): void => (kind === 'incident' ? drawSpectrum() : drawShieldedSpectrum());
  const hide = (): void => {
    specHover[kind] = null;
    tip.hidden = true;
    redraw();
  };
  canvas.addEventListener('pointerleave', hide);
  canvas.addEventListener('pointermove', (ev) => {
    const d = data();
    const g = specGeom[kind];
    if (!d || !g || zoomDragging) return;
    const rect = canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const lv = g.lo + ((px - g.padL) / g.plotW) * (g.hi - g.lo);
    if (lv < g.lo - 0.05 || lv > g.hi + 0.05) { hide(); return; }
    let best = 0;
    for (let i = 1; i < d.T.length; i++) if (Math.abs(Math.log10(d.T[i]!) - lv) < Math.abs(Math.log10(d.T[best]!) - lv)) best = i;
    if (specHover[kind] !== best) { specHover[kind] = best; redraw(); }
    const rows: TipRow[] = [{ name: t('ws.tip.total'), value: (d.total[best] ?? 0).toExponential(2), color: 'var(--spectrum)', active: true }];
    if (showIons) for (const k of SPEC_ION_KEYS) rows.push({ name: k, value: (d.perIon[k]?.[best] ?? 0).toExponential(2), color: `var(${SPEC_VAR[k]!}-line)` });
    showTip(tip, canvas, px, tf('ws.tip.energy', { energy: fmtEnergy(d.T[best]!) }), rows, t('ws.tip.specUnit'));
  });
  attachZoom(canvas, () => specGeom[kind], (f0, f1) => {
    const g = specGeom[kind];
    if (!g) return;
    const full = kind === 'incident' ? AXIS_INCIDENT : AXIS_RESIDUAL;
    const fLo = Math.round(Math.log10(full.lo));
    const fHi = Math.round(Math.log10(full.hi));
    let a = g.lo + f0 * (g.hi - g.lo);
    let b = g.lo + f1 * (g.hi - g.lo);
    if (b - a < SPEC_MIN_DECADES) { const c = (a + b) / 2; a = c - SPEC_MIN_DECADES / 2; b = c + SPEC_MIN_DECADES / 2; }
    a = Math.max(fLo, a); b = Math.min(fHi, b);
    specView[kind] = { lo: a, hi: b };
    reset.disabled = false;
    redraw();
  });
  reset.addEventListener('click', () => {
    specView[kind] = null;
    reset.disabled = true;
    redraw();
  });
}

// ---- automated self-checks (v2.2) ------------------------------------------------
// The checks run in the worker (no page language there) and report English names; the page
// translates them. An unknown name is shown as it came, never dropped.
const SELF_CHECK_KEY: Record<string, string> = {
  'Thick shielding reduces dose': 'index.self.thick',
  'Solar modulation monotonic (↑W → ↓dose)': 'index.self.mono',
  'Zero thickness = free space': 'index.self.zero',
  'Material ordering H₂ < PE < Al': 'index.self.order',
  'Stopping power within PSTAR tolerance': 'index.self.pstar',
};
const selfCheckName = (name: string): string => {
  const key = lookup(SELF_CHECK_KEY, name);
  return key ? t(key) : name;
};

function renderSelfChecks(): void {
  if (!selfChecks) return;
  const allPass = selfChecks.every((c) => c.pass);
  const nPass = selfChecks.filter((c) => c.pass).length;
  const lamp = $('selfLamp');
  lamp.dataset.state = allPass ? 'pass' : 'fail';
  lamp.title = tf('index.self.lamp', { pass: nPass, total: selfChecks.length });
  $('selfSummary').textContent = tf('index.self.count', { pass: nPass, total: selfChecks.length });
  $('selfSummary').dataset.state = allPass ? 'pass' : 'fail';
  $('selfCheckRows').innerHTML = selfChecks
    .map(
      (c) =>
        `<div class="val-row ${c.pass ? 'pass' : 'fail'}"><span class="vr-icon">${stateLabel(c.pass ? 'pass' : 'fail')}</span>` +
        `<span>${selfCheckName(c.name)}</span><span class="vr-detail">${tu(c.detail)}</span></div>`,
    )
    .join('');
  updateNumericalState();
  renderValSummary();
}

/** Group B: the live self-checks and the material order, which has no reference outside the model. */
let orderOk = true;
function updateNumericalState(): void {
  if (selfChecks) setGroupState('stateNum', orderOk && selfChecks.every((c) => c.pass) ? 'pass' : 'fail');
}

// ---- validation states (display only) ------------------------------------------------
// Five explicit states, each shown as a word, never by colour alone.
type ValState = 'pass' | 'warn' | 'fail' | 'notrun' | 'running';
const stateLabel = (s: ValState): string => t(`ws.state.${s}`);
function setGroupState(id: string, s: ValState): void {
  const el = $(id);
  el.dataset.state = s;
  el.textContent = stateLabel(s);
}
/** Acceptance bar of `npm run validate:phase4` (src/validation/runPhase4.ts: within2x). */
const within2x = (r: number): boolean => r >= 0.5 && r <= 2.0;
/** The PSTAR tolerance this panel's stopping-power row is checked against (unchanged from the suite). */
const PSTAR_UI_TOL_PCT = 5;

/** Group A: the test run recorded by the build (scripts/writeBuildInfo.ts), not a run in this page. */
function renderSoftwareTests(): void {
  const b = BUILD_INFO;
  // scripts/writeBuildInfo.ts refuses to write this stamp unless the vitest run succeeded, so a
  // stamped build had no failing tests: total − passing are skipped tests, not failures.
  const skipped = Math.max(0, b.testsTotal - b.testsPassing);
  const ok = b.testsTotal > 0 && b.testsPassing > 0;
  setGroupState('stateSoft', ok ? 'pass' : 'fail');
  const host = $('valSoft');
  host.replaceChildren();
  const row = document.createElement('div');
  row.className = `val-row ${ok ? 'pass' : 'fail'}`;
  const icon = document.createElement('span');
  icon.className = 'vr-icon';
  icon.textContent = stateLabel(ok ? 'pass' : 'fail');
  const name = document.createElement('span');
  name.textContent = t('ws.val.soft.row');
  const detail = document.createElement('span');
  detail.className = 'vr-detail';
  detail.textContent = tf('ws.val.soft.detail', { passing: b.testsPassing, skipped, total: b.testsTotal, commit: b.commit, date: b.verifiedAt });
  row.append(icon, name, detail);
  const ci = document.createElement('a');
  ci.className = 'vg-link';
  ci.href = `${REPO_URL}/actions/workflows/ci.yml`;
  ci.target = '_blank';
  ci.rel = 'noopener';
  ci.textContent = t('ws.val.soft.ci');
  host.append(row, ci);
}

/** A reference / metric / tolerance / result line under a validation row (text only, no markup). */
function specLine(items: [string, string][]): HTMLElement {
  const dl = document.createElement('dl');
  dl.className = 'val-spec';
  for (const [k, v] of items) {
    const dt = document.createElement('dt');
    dt.textContent = k;
    const dd = document.createElement('dd');
    dd.textContent = v;
    dl.append(dt, dd);
  }
  return dl;
}

// Köhler et al. 2015 (LSSR 5, 6): cruise neutron absorbed dose, mGy/day — measured 12–436 MeV and
// extrapolated to 0.1–1000 MeV (same values as scripts/reproduce_paper1.ts → summary.neutron_Kohler2015)
const NEUTRON_MEAS_MGY = 0.0038;
const NEUTRON_EXTRAP_MGY = 0.006;

function renderValidation(d: ValidationSummary): void {
  const f = (x: number, n = 2): string => x.toFixed(n);
  const check = (ok: boolean, label: string, detail: string): string =>
    `<div class="val-row ${ok ? 'pass' : 'fail'}"><span class="vr-icon">${stateLabel(ok ? 'pass' : 'fail')}</span>` +
    `<span>${label}</span><span class="vr-detail">${detail}</span></div>`;
  const r = d.rad;
  const radRow = (q: string, model: string, meas: string, ratio: string): string =>
    `<tr><td class="rt-q">${q}</td><td>${model}</td><td class="rt-meas">${meas}</td><td class="rt-ratio">${ratio}×</td></tr>`;
  // the rad-box template below is a frozen number-format template (test/ui/formatCalls.test.ts):
  // it stays byte for byte, and tu() translates the words around its numbers
  $('validationResults').innerHTML = tu(
    check(
      d.nist.maxSolidPct <= PSTAR_UI_TOL_PCT,
      t('index.val.pstar'),
      `max err ${f(d.nist.maxSolidPct)}% at 10–1000 MeV · ${f(d.nist.maxAllPct)}% at 1–1000 MeV`,
    ) +
    check(
      d.trend.ok,
      t('index.val.ranking'),
      `hydrogen beats aluminium by up to ${f(d.trend.maxBestBenefitPct, 1)}%`,
    ) +
    `<div class="rad-box">
      <div class="rad-kicker">MSL/RAD CRUISE — MODEL vs MEASURED</div>
      <div class="rad-note">W = ${d.cruiseW.toFixed(2)} (Oulu NM, SEP days excluded), behind ${d.cruiseShield} g/cm² Al-equiv · not derived from the measured dose</div>
      <div class="rad-note">φ ≈ ${d.phiLo}–${d.phiHi} MV (Guo et al. 2015a, context only)</div>
      <table class="rad-table">
        <thead><tr>
          <th>quantity</th>
          <th>model</th>
          <th>measured (RAD)</th>
          <th>ratio</th></tr></thead>
        <tbody>
          ${radRow('absorbed dose [mGy/d]', f(r.model.D, 3), `${f(r.measured.D, 3)} ± ${d.radSigma.D}`, f(r.ratioD))}
          <tr class="rt-annot"><td colspan="4">${f(r.ratioD)}× is a declared scope limit, not a defect: secondary charged particles and target fragments made in the shield are not transported. Cruise neutrons (Köhler et al. 2015: ${f(NEUTRON_MEAS_MGY * 1000, 1)} µGy/d measured, ${f(NEUTRON_EXTRAP_MGY * 1000, 0)} µGy/d extrapolated) are ≈${f((NEUTRON_MEAS_MGY / r.measured.D) * 100, 1)} % / ≈${f((NEUTRON_EXTRAP_MGY / r.measured.D) * 100, 1)} % of the measured ${f(r.measured.D * 1000, 0)} µGy/d and ≈${f((NEUTRON_MEAS_MGY / (r.measured.D - r.model.D)) * 100, 0)}–${f((NEUTRON_EXTRAP_MGY / (r.measured.D - r.model.D)) * 100, 0)} % of the absorbed-dose gap. Secondary charged particles may contribute substantially; their share is not established.</td></tr>
          ${radRow('dose-equivalent [mSv/d]', f(r.model.H), `${f(r.measured.H)} ± ${d.radSigma.H}`, f(r.ratioH))}
          ${radRow('mean quality ⟨Q⟩', f(r.model.Q), `${f(r.measured.Q)} ± ${d.radSigma.Q}`, f(r.ratioQ))}
        </tbody>
      </table>
    </div>
    <div class="limitations">
      <span class="lim-head">Limitations.</span> 1-D deterministic CSDA · GCR primaries + simplified Bradt–Peters fragmentation ·
      <span class="lim-warn">no transport of secondary charged particles, target fragments or neutrons made in the shield</span>, so absorbed dose is under-predicted (ratio ${f(r.ratioD)}×) — the honest scope limit. Not a substitute for HZETRN / OLTARIS.
    </div>`);
  // why the model H here (RAD conditions) is lower than the main readout (worst case by default);
  // added after the frozen template above, as text, so that template stays byte for byte
  const radNotes = $('validationResults').querySelectorAll('.rad-box .rad-note');
  const context = document.createElement('div');
  context.className = 'rad-note rad-context';
  context.textContent = t('index.context.rad');
  radNotes[radNotes.length - 1]?.after(context);
  distributeValidation(d);
}

/**
 * Split the rendered suite into the groups by the kind of evidence: the material order, whose only
 * reference is the model itself, into B (numerical verification); the PSTAR row into C (reference
 * data); the MSL/RAD table and its acceptance check into D (external benchmark). Nodes are moved, not
 * re-rendered, so the numbers on screen are the ones the frozen template above produced.
 */
function distributeValidation(d: ValidationSummary): void {
  const src = $('validationResults');
  const rows = [...src.querySelectorAll<HTMLElement>(':scope > .val-row')];
  const phys = $('valPhysics');
  phys.replaceChildren();
  const [pstarRow, rankRow] = rows;
  if (pstarRow) {
    phys.append(pstarRow, specLine([
      [t('ws.val.ref'), t('ws.val.pstar.ref')],
      [t('ws.val.metric'), t('ws.val.pstar.metric')],
      [t('ws.val.tol'), tf('ws.val.pstar.tol', { tol: PSTAR_UI_TOL_PCT })],
      [t('ws.val.pstar.gridK'), t('ws.val.pstar.grid')],
    ]));
  }
  if (rankRow) {
    $('valOrder').replaceChildren(rankRow, specLine([
      [t('ws.val.ref'), t('ws.val.rank.ref')],
      [t('ws.val.metric'), t('ws.val.rank.metric')],
      [t('ws.val.tol'), t('ws.val.rank.tol')],
    ]));
  }
  orderOk = d.trend.ok;
  updateNumericalState();
  setGroupState('statePhys', d.nist.maxSolidPct <= PSTAR_UI_TOL_PCT ? 'pass' : 'fail');

  const bench = $('valBenchmark');
  bench.replaceChildren();
  const r = d.rad;
  const q: { key: string; model: number; meas: number; sigma: number; ratio: number }[] = [
    { key: 'ws.val.rad.D', model: r.model.D, meas: r.measured.D, sigma: d.radSigma.D, ratio: r.ratioD },
    { key: 'ws.val.rad.H', model: r.model.H, meas: r.measured.H, sigma: d.radSigma.H, ratio: r.ratioH },
    { key: 'ws.val.rad.Q', model: r.model.Q, meas: r.measured.Q, sigma: d.radSigma.Q, ratio: r.ratioQ },
  ];
  const wrap = document.createElement('div');
  wrap.className = 'bench-grid';
  const box = src.querySelector('.rad-box');
  if (box) wrap.appendChild(box);
  const side = document.createElement('div');
  side.className = 'bench-side';
  // acceptance table: ratio, deviation in %, deviation in units of the measurement σ, criterion, state
  const tbl = document.createElement('table');
  tbl.className = 'acc-table';
  const head = document.createElement('tr');
  for (const k of ['ws.val.acc.q', 'ws.val.acc.dev', 'ws.val.acc.sigma', 'ws.val.acc.state']) {
    const th = document.createElement('th');
    th.textContent = t(k);
    head.appendChild(th);
  }
  const thead = document.createElement('thead');
  thead.appendChild(head);
  const tbody = document.createElement('tbody');
  for (const x of q) {
    const tr = document.createElement('tr');
    const ok = within2x(x.ratio);
    const cells = [t(x.key), signedPct((x.ratio - 1) * 100), `${((x.model - x.meas) / x.sigma).toFixed(1)} σ`];
    for (const c of cells) {
      const td = document.createElement('td');
      td.textContent = c;
      tr.appendChild(td);
    }
    const td = document.createElement('td');
    const st = document.createElement('span');
    st.className = 'state';
    st.dataset.state = ok ? 'pass' : 'fail';
    st.textContent = t(ok ? 'ws.val.acc.yes' : 'ws.val.acc.no'); // the column asks “within 2×?”; PASS would claim more
    td.appendChild(st);
    tr.appendChild(td);
    tbody.appendChild(tr);
  }
  tbl.append(thead, tbody);
  side.appendChild(tbl);
  const crit = document.createElement('p');
  crit.className = 'vg-foot';
  crit.textContent = t('ws.val.acc.crit');
  side.appendChild(crit);
  wrap.appendChild(side);
  bench.appendChild(wrap);
  const lim = src.querySelector('.limitations');
  if (lim) bench.appendChild(lim);
  // the gate of validate:phase4: absorbed dose and dose equivalent both within 2×. The word says that,
  // not PASS: a model with half the measured dose would meet the same bar.
  const inBar = within2x(r.ratioH) && within2x(r.ratioD);
  setGroupState('stateRad', inBar ? 'pass' : 'fail');
  if (inBar) $('stateRad').textContent = t('ws.state.within2x');
  renderValSummary();
}

/** Digest of the five evidence groups, on the Workspace view. */
function renderValSummary(): void {
  const host = document.getElementById('valSummary');
  if (!host) return;
  host.replaceChildren();
  for (const [id, key] of [['stateSoft', 'ws.val.soft.h'], ['stateNum', 'ws.val.num.h'], ['statePhys', 'ws.val.phys.h'], ['stateRad', 'ws.val.rad.h'], ['stateExp', 'ws.val.exp.h']] as const) {
    const s = $(id);
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = t(key);
    const st = document.createElement('span');
    st.className = 'state';
    st.dataset.state = s.dataset.state ?? 'notrun';
    st.textContent = s.textContent;
    li.append(name, st);
    host.appendChild(li);
  }
}

// Hero subhead — the REAL default-config mission total (aluminium · 10 g/cm² · solar min ·
// primaries · 360 d), computed live from the curve, never a typed number. Truth-over-drama
// guard: the "above the mark" wording only renders if the number is above 600, and a note after it
// says that H is not the quantity NASA's limit is set in.
function setHeroSubhead(series: CurveSeries): void {
  const days = 360; // default mission duration (matches the duration slider's default)
  const defH = interp(series.aluminum!, 10).H; // dose-equivalent [mSv/day] at the default 10 g/cm²
  const totalMsv = defH * days;
  const sv = totalMsv / 1000;
  const months = Math.round(days / 30.44);
  const el = $('heroSubhead');
  el.innerHTML = tu(
    totalMsv > NASA_CAREER_LIMIT_MSV
      ? `A ${months}-month Mars round trip delivers <span class="hero-x">~${sv.toFixed(2)} Sv</span> of dose equivalent from cosmic radiation, above the ${NASA_CAREER_LIMIT_MSV} mSv mark used here for scale.`
      : `A ${months}-month Mars round trip delivers <span class="hero-x">~${sv.toFixed(2)} Sv</span> of cosmic radiation — ${Math.round((totalMsv / NASA_CAREER_LIMIT_MSV) * 100)}% of NASA’s ${NASA_CAREER_LIMIT_MSV} mSv career limit.`,
  );
  // 600 mSv is also the number of a limit set in effective dose E; say that this is not a test of it.
  el.append(' ' + t('index.strip.limitNote'));
}

// Always-on validation strip + the hero's NIST figure — sourced from the SAME
// computeValidationSummary() that `npm run report` / generateReport.ts use. No literals typed into the markup.
function renderStrip(d: ValidationSummary): void {
  $('heroNist').textContent = `${d.nist.maxSolidPct.toFixed(2)}%`;
  $('vsNist').innerHTML = tu(`<span class="vs-ok">${d.nist.maxSolidPct.toFixed(2)}%</span> max error`);
  const r = d.rad;
  $('vsRad').innerHTML = tu(`${r.model.H.toFixed(2)} vs ${r.measured.H.toFixed(2)} mSv/day · <span class="vs-ok">${r.ratioH.toFixed(2)}×</span>`) + tf('index.strip.radD', { r: r.ratioD.toFixed(2) });
}

// ---- mission presets (Feature 2) -------------------------------------------
// Illustrative shield stacks for orientation — NOT actual spacecraft specs (labeled in the UI).
const PRESETS: Record<
  string,
  {
    duration: number;
    W: number; // Matthiä solar modulation (0 = solar min, 130 = solar max)
    mode: 'primaries' | 'fragmentation';
    single: boolean;
    l1: { mat: MaterialKey; t: number };
    l2: { mat: MaterialKey; t: number };
  }
> = {
  'mars-cruise': { duration: 360, W: W_MIN, mode: 'fragmentation', single: false, l1: { mat: 'aluminum', t: 10 }, l2: { mat: 'polyethylene', t: 5 } },
  'lunar-gateway': { duration: 180, W: W_MAX, mode: 'primaries', single: false, l1: { mat: 'aluminum', t: 8 }, l2: { mat: 'polyethylene', t: 3 } },
  'artemis-transit': { duration: 10, W: W_MIN, mode: 'fragmentation', single: true, l1: { mat: 'aluminum', t: 6 }, l2: { mat: 'polyethylene', t: 5 } },
};

function setSeg(segId: string, attr: string, val: string): void {
  $(segId).querySelectorAll('button').forEach((x) => {
    const on = (x as HTMLElement).dataset[attr] === val;
    x.classList.toggle('active', on);
    x.setAttribute('aria-pressed', String(on));
  });
}
/** Reflect a range input's value into its --fill custom property (filled-track slider). */
function syncFill(el: HTMLInputElement): void {
  const min = parseFloat(el.min);
  const pct = ((parseFloat(el.value) - min) / (parseFloat(el.max) - min)) * 100;
  el.style.setProperty('--fill', `${pct}%`);
}
function setActivePreset(key: string): void {
  state.preset = key;
  setSeg('presetSeg', 'preset', key);
}
/** When the user edits any field manually, fall back to the Custom preset. */
function markCustom(): void {
  if (!applyingPreset && state.preset !== 'custom') setActivePreset('custom');
}
/** Push the whole `state` into the controls: values, readbacks, fills, segments, layer-2 visibility. */
function reflectControls(): void {
  $<HTMLInputElement>('duration').value = String(state.duration);
  $('durationVal').textContent = String(state.duration);
  $<HTMLInputElement>('thickness').value = String(state.thickness);
  $('thicknessVal').textContent = state.thickness.toFixed(1);
  $<HTMLInputElement>('thickness2').value = String(state.layer2.thickness);
  $('thickness2Val').textContent = state.layer2.thickness.toFixed(1);
  $<HTMLInputElement>('wSlider').value = String(state.W);
  $('wVal').textContent = String(state.W);
  (['thickness', 'thickness2', 'duration', 'wSlider'] as const).forEach((id) => syncFill($<HTMLInputElement>(id)));
  setSeg('presetSeg', 'preset', state.preset);
  setSeg('modeSeg', 'mode', state.mode);
  setSeg('materialSeg', 'mat', state.material);
  setSeg('material2Seg', 'mat', state.layer2.material);
  $('totalArealVal').textContent = (state.thickness + (state.singleLayer ? 0 : state.layer2.thickness)).toFixed(1);
  renderStack();
  syncNums(true);
}

// ---- shield stack editor ------------------------------------------------------------
// The stack is the model's own: one layer, or two (outermost first). Add / remove / reorder edit
// `state` and go through refreshReadout() like any other control; the order matters physically
// (test/auditGuards: Al 10 + PE 5 differs from PE 5 + Al 10).
/** Layer cards, totals and the density-derived linear thickness (display only: ρ is a cited input). */
function renderStack(): void {
  const two = !state.singleLayer;
  $('layer2Group').toggleAttribute('hidden', !two);
  $('addLayer').toggleAttribute('hidden', two);
  $('stackNote').toggleAttribute('hidden', !two);
  for (const b of document.querySelectorAll<HTMLElement>('#layer1Group .layer-move, #layer1Group .layer-remove')) b.toggleAttribute('hidden', !two);
  const stack = layers();
  $('applicabilityNote').toggleAttribute('hidden', !beyondHalfInteracted(stack));
  let lin = 0;
  stack.forEach((l, i) => {
    const n = i + 1;
    const rho = MATERIALS[l.material]!.density;
    $(`layer${n}Group`).dataset.mat = l.material;
    $(`layer${n}Mat`).textContent = CURVE_LABEL[l.material as MaterialKey];
    $(`layer${n}Rho`).textContent = rho.toFixed(4);
    $(`layer${n}Lin`).textContent = (l.thickness / rho).toFixed(2);
    lin += l.thickness / rho;
  });
  $('stackTotal').textContent = $('totalArealVal').textContent;
  $('stackLinear').textContent = lin.toFixed(2);
}
function setLayerCount(two: boolean): void {
  state.singleLayer = !two;
  reflectControls();
  refreshReadout();
}
function swapLayers(): void {
  const outer = { material: state.material, thickness: state.thickness };
  state.material = state.layer2.material;
  state.thickness = state.layer2.thickness;
  state.layer2 = outer;
  reflectControls();
  refreshReadout();
}
function removeLayer(n: 1 | 2): void {
  if (n === 1) { // the inner layer becomes the only one
    state.material = state.layer2.material;
    state.thickness = state.layer2.thickness;
  }
  setLayerCount(false);
}

// ---- numeric entry beside each slider ---------------------------------------------------
// Each number box drives its slider: a typed value is clamped to the slider's range and snapped to
// its step by the range input itself, then the slider's own input handler runs — one code path.
const NUM_IDS = { thickness: 'thicknessNum', thickness2: 'thickness2Num', wSlider: 'wNum', duration: 'durationNum' } as const;
type SliderId = keyof typeof NUM_IDS;
/** Mirror the state into the number boxes (the one being typed in is left alone unless forced). */
function syncNums(force = false): void {
  const vals: Record<SliderId, string> = {
    thickness: state.thickness.toFixed(1),
    thickness2: state.layer2.thickness.toFixed(1),
    wSlider: String(state.W),
    duration: String(state.duration),
  };
  for (const id of Object.keys(NUM_IDS) as SliderId[]) {
    const box = $<HTMLInputElement>(NUM_IDS[id]);
    if (force || document.activeElement !== box) box.value = vals[id];
  }
}
function commitNum(id: SliderId, final: boolean): void {
  const box = $<HTMLInputElement>(NUM_IDS[id]);
  const slider = $<HTMLInputElement>(id);
  const v = parseFloat(box.value);
  const min = parseFloat(slider.min);
  const max = parseFloat(slider.max);
  if (!Number.isFinite(v) || (!final && (v < min || v > max))) {
    if (final) syncNums(true); // not a number: put the current value back
    return;
  }
  const clamped = Math.min(max, Math.max(min, v));
  if (slider.value !== String(clamped) || final) {
    slider.value = String(clamped); // the range input snaps to its own step
    slider.dispatchEvent(new Event('input'));
  }
  if (final) syncNums(true);
}
function initNumbers(): void {
  for (const id of Object.keys(NUM_IDS) as SliderId[]) {
    const box = $<HTMLInputElement>(NUM_IDS[id]);
    box.addEventListener('input', () => commitNum(id, false));
    box.addEventListener('change', () => commitNum(id, true));
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter') commitNum(id, true); });
  }
  // reset-to-default buttons: the default is the slider's own initial value in the markup
  for (const b of document.querySelectorAll<HTMLButtonElement>('.reset-btn')) {
    b.addEventListener('click', () => {
      const id = b.dataset.reset as SliderId;
      const slider = $<HTMLInputElement>(id);
      slider.value = b.dataset.default ?? slider.defaultValue;
      slider.dispatchEvent(new Event('input'));
      syncNums(true);
    });
  }
}

/** Material library: the cited inputs of src/physics/materials.ts, read, not restated. */
function renderLibrary(): void {
  const body = document.querySelector('#libTable tbody');
  if (!body) return;
  body.replaceChildren();
  for (const m of MATERIAL_KEYS) {
    const mat = MATERIALS[m]!;
    const tr = document.createElement('tr');
    tr.dataset.mat = m;
    const name = document.createElement('th');
    name.scope = 'row';
    const sw = document.createElement('span');
    sw.className = 'lib-swatch';
    name.append(sw, document.createTextNode(CURVE_LABEL[m]));
    tr.appendChild(name);
    for (const v of [mat.density.toFixed(4), mat.ZoverA.toFixed(4), mat.I_eV.toFixed(1)]) {
      const td = document.createElement('td');
      td.textContent = v;
      tr.appendChild(td);
    }
    body.appendChild(tr);
  }
}

function loadPresetFields(key: string): boolean {
  const p = PRESETS[key];
  if (!p) return false;
  state.duration = p.duration;
  state.W = p.W;
  state.mode = p.mode;
  state.singleLayer = p.single;
  state.material = p.l1.mat;
  state.thickness = p.l1.t;
  state.layer2 = { material: p.l2.mat, thickness: p.l2.t };
  return true;
}

/** True when the live physics config is exactly preset `key` (layer 2 ignored for single-layer presets). */
function stateMatchesPreset(key: string): boolean {
  const p = PRESETS[key];
  if (!p) return false;
  return (
    state.duration === p.duration &&
    state.W === p.W &&
    state.mode === p.mode &&
    state.singleLayer === p.single &&
    state.material === p.l1.mat &&
    state.thickness === p.l1.t &&
    (p.single || (state.layer2.material === p.l2.mat && state.layer2.thickness === p.l2.t))
  );
}

function applyPreset(key: string): void {
  applyingPreset = true;
  if (!loadPresetFields(key)) { applyingPreset = false; return; }
  state.preset = key;
  reflectControls();
  requestCurves(); // W/mode may have changed → refresh the chart curves
  requestSpectrum();
  requestShieldedSpectrum();
  refreshReadout();
  applyingPreset = false;
}

// ---- shareable URL (v2.1; v2.2 adds w=) ----------------------------------------
// The whole mission config round-trips through query params:
//   ?preset=mars&mat1=Al&den1=10&layers=2&mat2=PE&den2=5&w=0&model=frag&days=360
// Legacy links with solar=min|max (pre-v2.2) still restore: they map to W=0|130.
const MAT_CODE: Record<string, string> = { aluminum: 'Al', polyethylene: 'PE', water: 'H2O', hydrogen: 'H2', methane: 'CH4' };
const CODE_MAT: Record<string, MaterialKey> = { Al: 'aluminum', PE: 'polyethylene', H2O: 'water', H2: 'hydrogen', CH4: 'methane' };
const PRESET_CODE: Record<string, string> = { 'mars-cruise': 'mars', 'lunar-gateway': 'gateway', 'artemis-transit': 'artemis', custom: 'custom' };
const CODE_PRESET: Record<string, string> = { mars: 'mars-cruise', gateway: 'lunar-gateway', artemis: 'artemis-transit', custom: 'custom' };

function buildQuery(): string {
  const q = new URLSearchParams();
  q.set('preset', PRESET_CODE[state.preset] ?? 'custom');
  q.set('mat1', MAT_CODE[state.material]!);
  q.set('den1', String(state.thickness));
  q.set('layers', state.singleLayer ? '1' : '2');
  if (!state.singleLayer) {
    q.set('mat2', MAT_CODE[state.layer2.material]!);
    q.set('den2', String(state.layer2.thickness));
  }
  q.set('w', String(state.W));
  q.set('model', state.mode === 'fragmentation' ? 'frag' : 'prim');
  q.set('days', String(state.duration));
  q.set('lang', currentLang()); // read by i18n.ts, not by applyURLParams: a shared link opens in its language
  return q.toString();
}

/** Keep the URL in sync with the config — replaceState for silent updates, pushState on Copy link. */
function syncURL(push = false): void {
  const url = `${location.pathname}?${buildQuery()}${location.hash}`; // the hash is the view on screen (views.ts)
  if (push) history.pushState(null, '', url);
  else history.replaceState(null, '', url);
}

/** Own-property lookup for URL-provided keys: `?mat1=constructor` must not reach Object.prototype. */
const lookup = <T>(table: Record<string, T>, key: string | null): T | undefined =>
  key !== null && Object.hasOwn(table, key) ? table[key] : undefined;

/** snap a URL-provided areal density onto the slider grid (0.5 g/cm² steps, 0–40) */
const snapDen = (v: number): number => Math.min(40, Math.max(0, Math.round(v * 2) / 2));

/** Restore the config from query params on load (missing/invalid params keep their defaults). */
function applyURLParams(): void {
  const q = new URLSearchParams(location.search);
  // `lang` is not a calculator parameter (src/ui/i18n.ts reads it): a bare ?lang= keeps the defaults
  const known = ['preset', 'mat1', 'den1', 'mat2', 'den2', 'layers', 'w', 'solar', 'model', 'days'];
  if (!known.some((k) => q.has(k))) return;
  applyingPreset = true;
  // a named preset seeds the whole config; explicit params below override individual fields
  const presetKey = lookup(CODE_PRESET, q.get('preset')) ?? 'custom';
  loadPresetFields(presetKey);
  const m1 = lookup(CODE_MAT, q.get('mat1'));
  if (m1) state.material = m1;
  const m2 = lookup(CODE_MAT, q.get('mat2'));
  if (m2) state.layer2.material = m2;
  const den1 = parseFloat(q.get('den1') ?? '');
  if (Number.isFinite(den1)) state.thickness = snapDen(den1);
  const den2 = parseFloat(q.get('den2') ?? '');
  if (Number.isFinite(den2)) state.layer2.thickness = snapDen(den2);
  if (q.has('layers')) state.singleLayer = q.get('layers') !== '2';
  const w = parseInt(q.get('w') ?? '', 10);
  if (Number.isFinite(w)) state.W = Math.min(W_MAX, Math.max(W_MIN, w));
  else {
    const solar = q.get('solar'); // legacy pre-v2.2 links
    if (solar === 'min') state.W = W_MIN;
    else if (solar === 'max') state.W = W_MAX;
  }
  const model = q.get('model');
  if (model) state.mode = model === 'frag' ? 'fragmentation' : 'primaries';
  const days = parseInt(q.get('days') ?? '', 10);
  // floor 10 d (= slider min) so the 10-day Artemis Transit preset survives a shared link
  if (Number.isFinite(days)) state.duration = Math.min(1000, Math.max(10, Math.round(days / 10) * 10));
  // never label a config with a preset name it doesn't actually match (e.g. hand-edited den1)
  state.preset = stateMatchesPreset(presetKey) ? presetKey : 'custom';
  reflectControls();
  applyingPreset = false;
}
$('presetSeg').querySelectorAll('button').forEach((b) =>
  b.addEventListener('click', () => {
    const key = (b as HTMLElement).dataset.preset!;
    if (key === 'custom') setActivePreset('custom');
    else applyPreset(key);
  }),
);

// ---- wiring ----------------------------------------------------------------
$('materialSeg').querySelectorAll('button').forEach((b) =>
  b.addEventListener('click', () => {
    state.material = (b as HTMLElement).dataset.mat as MaterialKey;
    setSeg('materialSeg', 'mat', state.material);
    refreshReadout();
  }),
);
$('material2Seg').querySelectorAll('button').forEach((b) =>
  b.addEventListener('click', () => {
    state.layer2.material = (b as HTMLElement).dataset.mat as MaterialKey;
    setSeg('material2Seg', 'mat', state.layer2.material);
    refreshReadout();
  }),
);
$('addLayer').addEventListener('click', () => setLayerCount(true));
document.querySelectorAll<HTMLButtonElement>('.layer-move').forEach((b) => b.addEventListener('click', swapLayers));
document.querySelectorAll<HTMLButtonElement>('.layer-remove').forEach((b) =>
  b.addEventListener('click', () => removeLayer(b.dataset.remove === '1' ? 1 : 2)),
);
$('pinBaseline').addEventListener('click', pinBaseline);
$('clearBaseline').addEventListener('click', clearBaseline);
document.querySelectorAll<HTMLButtonElement>('.legend-toggle').forEach((b) =>
  b.addEventListener('click', () => {
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', String(on));
    $(b.dataset.legend!).toggleAttribute('hidden', !on);
  }),
);
$<HTMLInputElement>('thickness2').addEventListener('input', (e) => {
  state.layer2.thickness = parseFloat((e.target as HTMLInputElement).value);
  $('thickness2Val').textContent = state.layer2.thickness.toFixed(1);
  syncFill(e.target as HTMLInputElement);
  syncNums();
  refreshReadout();
});
$<HTMLInputElement>('wSlider').addEventListener('input', (e) => {
  markCustom();
  state.W = parseInt((e.target as HTMLInputElement).value, 10);
  $('wVal').textContent = String(state.W);
  syncFill(e.target as HTMLInputElement);
  syncNums();
  scheduleCurves(); // debounced — the curve set is the heavy compute
  requestSpectrum();
  refreshReadout(); // also refreshes the residual spectrum
});
$('modeSeg').querySelectorAll('button').forEach((b) =>
  b.addEventListener('click', () => {
    state.mode = (b as HTMLElement).dataset.mode as 'primaries' | 'fragmentation';
    setSeg('modeSeg', 'mode', state.mode);
    requestCurves();
    refreshReadout();
  }),
);
$<HTMLInputElement>('thickness').addEventListener('input', (e) => {
  state.thickness = parseFloat((e.target as HTMLInputElement).value);
  $('thicknessVal').textContent = state.thickness.toFixed(1);
  syncFill(e.target as HTMLInputElement);
  syncNums();
  refreshReadout();
});
$<HTMLInputElement>('duration').addEventListener('input', (e) => {
  markCustom();
  state.duration = parseInt((e.target as HTMLInputElement).value, 10);
  $('durationVal').textContent = String(state.duration);
  syncFill(e.target as HTMLInputElement);
  syncNums();
  syncURL();
  render();
});
// ---- copy shareable link (v2.1) ----------------------------------------------
$<HTMLButtonElement>('copyLink').addEventListener('click', () => {
  syncURL(true); // pushState so the copied config is a real history entry
  const btn = $<HTMLButtonElement>('copyLink');
  const done = (): void => {
    const prev = btn.textContent;
    btn.textContent = t('index.copied');
    setTimeout(() => { btn.textContent = prev; }, 1300);
  };
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(location.href).then(done, () => fallbackCopy(done));
  } else {
    fallbackCopy(done);
  }
});
function fallbackCopy(done: () => void): void {
  const ta = document.createElement('textarea');
  ta.value = location.href;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); done(); } finally { ta.remove(); }
}

// ---- export mission report (v2.1) ----------------------------------------------
// Plain-text report built ONLY from numbers computed this session (readout, organ
// depth-doses, cached validation summary) — nothing typed in, per the integrity rules.
const MAT_LABEL: Record<string, string> = {
  aluminum: t('mat.aluminum'), polyethylene: t('mat.polyethylene'), water: t('mat.water'), hydrogen: t('mat.hydrogen.long'), methane: t('mat.methane'),
};
const PRESET_LABEL: Record<string, string> = {
  'mars-cruise': t('preset.mars-cruise'), 'lunar-gateway': t('preset.lunar-gateway'), 'artemis-transit': t('preset.artemis-transit'), custom: t('preset.custom'),
};

function buildReportText(): string {
  const cur = readout();
  const totalMsv = cur.H * state.duration;
  const rule = '-'.repeat(52);
  const L: string[] = [];
  L.push('DOSEFIELD - Mission Radiation Report');
  L.push(`Generated: ${new Date().toISOString().slice(0, 10)}`);
  L.push(rule);
  L.push(`Mission preset:   ${PRESET_LABEL[state.preset] ?? state.preset} (illustrative config, not spacecraft specs)`);
  L.push(`Shield layer 1:   ${MAT_LABEL[state.material]} - ${state.thickness.toFixed(1)} g/cm2`);
  if (!state.singleLayer) L.push(`Shield layer 2:   ${MAT_LABEL[state.layer2.material]} - ${state.layer2.thickness.toFixed(1)} g/cm2`);
  L.push(`Total density:    ${(state.thickness + (state.singleLayer ? 0 : state.layer2.thickness)).toFixed(1)} g/cm2`);
  L.push(`Solar modulation: W = ${state.W} (Matthia 2013; 0 = solar min / worst GCR, 130 = solar max)`);
  L.push(`Nuclear model:    ${state.mode === 'fragmentation' ? 'Primaries + simplified fragmentation (Bradt-Peters)' : 'Primaries only'}`);
  L.push(`Duration:         ${state.duration} days`);
  L.push(rule);
  L.push('DOSE RESULTS (behind shield, free space)');
  L.push(`Daily rate:       ${cur.H.toFixed(2)} mSv/day dose-equivalent`);
  L.push(`Mission total:    ${(totalMsv / 1000).toFixed(2)} Sv (${totalMsv.toFixed(0)} mSv)`);
  L.push(`Absorbed dose:    ${cur.D.toFixed(3)} mGy/day`);
  L.push(`Mean quality <Q>: ${cur.Q.toFixed(2)}`);
  if (bandRel > 0) L.push(tf('report.band', { p: (bandRel * 100).toFixed(1) }));
  L.push(`NASA career limit (600 mSv effective): ${((totalMsv / NASA_CAREER_LIMIT_MSV) * 100).toFixed(0)}%`);
  L.push(t('report.limitNote'));
  L.push(rule);
  L.push('ORGAN ESTIMATES (approximate; NASA depth-dose convention + ICRP-60 Q)');
  if (organs && organsKey === shieldConfigKey()) {
    for (const o of ORGANS_UI) {
      const d = organs[o.key];
      if (!d) continue;
      const d30 = d.D * Math.min(30, state.duration);
      L.push(`${(o.name + ' (' + o.depth + ' g/cm2):').padEnd(34)}${d.H.toFixed(2)} mSv/day - mission ${(d.H * state.duration).toFixed(0)} mSv`);
      L.push(`${''.padEnd(34)}worst 30 d ${d30.toFixed(1)} mGy vs ${o.limit30d} mGy-Eq NASA 30-day limit (${((d30 / o.limit30d) * 100).toFixed(1)}%)`);
    }
  } else {
    L.push('(organ depth-doses not yet computed for this configuration)');
  }
  L.push('Organ estimates are approximate: 1-D depth-dose at 0.007 / 0.3 / 5 g/cm2 water');
  L.push('(skin / eye lens / BFO convention); absorbed mGy shown as a proxy for gray-');
  L.push('equivalent (RBE not modeled). Refer to HZETRN/OLTARIS for organ-level planning.');
  L.push(rule);
  L.push('MODEL');
  L.push(tf('report.version', { v: APP_VERSION, c: BUILD_INFO.commit, d: BUILD_INFO.verifiedAt }));
  L.push('GCR spectrum:     Matthia et al. 2013 (DLR-modified ISO 15390)');
  L.push('Stopping power:   Bethe-Bloch + Sternheimer density effect (CSDA)');
  L.push('Fragmentation:    Bradt-Peters charge-changing (simplified, single-collision)');
  if (lastVal) {
    L.push(
      `Compared with:    NIST PSTAR max deviation ${lastVal.nist.maxSolidPct.toFixed(2)}% (protons, 10-1000 MeV); model/RAD ratios: H ${lastVal.rad.ratioH.toFixed(2)}` +
        `, D ${lastVal.rad.ratioD.toFixed(2)}, <Q> ${lastVal.rad.ratioQ.toFixed(2)} (see the comparison below)`,
    );
  } else {
    L.push('Compared with:    NIST PSTAR and NASA MSL/RAD - results not computed yet, see the Validation page');
  }
  L.push(t('report.missing'));
  if (!state.singleLayer) L.push('Note: the two-layer stack has not been compared with any measurement.');
  L.push(rule);
  L.push(t('report.cmp.h'));
  if (lastVal) {
    const { model: m, measured: r, ratioD, ratioH, ratioQ } = lastVal.rad;
    const sd = lastVal.radSigma;
    L.push(tf('report.cmp.setup', { w: lastVal.cruiseW.toFixed(2), t: lastVal.cruiseShield }));
    L.push(tf('report.cmp.D', { m: m.D.toFixed(3), r: r.D.toFixed(3), s: sd.D.toFixed(3), q: ratioD.toFixed(2) }));
    L.push(tf('report.cmp.H', { m: m.H.toFixed(3), r: r.H.toFixed(2), s: sd.H.toFixed(2), q: ratioH.toFixed(2) }));
    L.push(tf('report.cmp.Q', { m: m.Q.toFixed(2), r: r.Q.toFixed(2), s: sd.Q.toFixed(2), q: ratioQ.toFixed(2) }));
    L.push(tf('report.cmp.sigma', { n: ((r.D - m.D) / sd.D).toFixed(1) }));
    L.push(tf('report.cmp.offset', { q: ratioH.toFixed(2) }));
    L.push(t('report.cmp.si'));
  }
  L.push(t('report.cmp.missing'));
  L.push(rule);
  L.push('DOSEFIELD - https://izbanovj3-prog.github.io/DOSEFIELD/');
  // the lines above are frozen number-format templates; tu() translates the words around them
  return tu(L.join('\n') + '\n');
}

$<HTMLButtonElement>('exportReport').addEventListener('click', () => {
  const blob = new Blob([buildReportText()], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `dosefield_report_${PRESET_CODE[state.preset] ?? 'custom'}_${new Date().toISOString().slice(0, 10)}.txt`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);
  const btn = $<HTMLButtonElement>('exportReport');
  const prev = btn.textContent;
  btn.textContent = t('index.export.saved');
  setTimeout(() => { btn.textContent = prev; }, 1300);
});

$<HTMLButtonElement>('runValidation').addEventListener('click', () => {
  const btn = $<HTMLButtonElement>('runValidation');
  btn.disabled = true;
  btn.textContent = t('index.validation.running');
  $('validationResults').innerHTML = `<p class="val-hint">${t('index.validation.runningHint')}</p>`;
  setGroupState('statePhys', 'running');
  setGroupState('stateRad', 'running');
  renderValSummary();
  worker.postMessage({ type: 'validate' });
  setTimeout(() => {
    btn.disabled = false;
    btn.textContent = t('index.validation.run');
  }, 600);
});
(['exportDose', 'exportTimeline', 'exportSpectrum', 'exportSpectrumShielded', 'exportSens'] as const).forEach((id) => {
  const kind = {
    exportDose: 'dose',
    exportTimeline: 'timeline',
    exportSpectrum: 'spectrum',
    exportSpectrumShielded: 'spectrumShielded',
    exportSens: 'sensitivity',
  }[id] as 'dose' | 'timeline' | 'spectrum' | 'spectrumShielded' | 'sensitivity';
  $<HTMLButtonElement>(id).addEventListener('click', (e) => exportChartPNG(kind, e.currentTarget as HTMLButtonElement));
});
$<HTMLButtonElement>('ionToggle').addEventListener('click', () => {
  showIons = !showIons;
  const btn = $<HTMLButtonElement>('ionToggle');
  btn.setAttribute('aria-pressed', String(showIons));
  btn.classList.toggle('active', showIons);
  $('specIonLegend').toggleAttribute('hidden', !showIons);
  drawSpectrum();
  drawShieldedSpectrum();
});
window.addEventListener('resize', () => { drawChart(); drawTimeline(); drawSpectrum(); drawShieldedSpectrum(); });

/* The canvases cannot inherit CSS, so the theme switch has to hand them the new palette
   and ask for a repaint. Everything else on the page re-colours itself. */
window.addEventListener('themechange', () => {
  PAL = readPalette();
  for (const k of MATERIAL_KEYS) TRACE[k] = PAL.trace[k];
  for (const k of MATERIAL_KEYS) LINE[k] = PAL.line[k];
  drawChart();
  drawTimeline();
  drawSpectrum();
  drawShieldedSpectrum();
  renderSensitivity();
  renderGeometry();
});

renderVersion();
initDoseTooltip();
initDoseZoom();
initSpectrumPanel('incident', 'spectrum', 'resetSpectrum');
initSpectrumPanel('shielded', 'spectrumShielded', 'resetShielded');
initNumbers();
renderLibrary();
renderSoftwareTests();
renderValSummary();
initTheme(); // before the first paint, so the charts are drawn in the remembered theme
initLangToggle();
PAL = readPalette();
for (const k of MATERIAL_KEYS) TRACE[k] = PAL.trace[k];
for (const k of MATERIAL_KEYS) LINE[k] = PAL.line[k];
renderProvenance(document.getElementById('provenance'));
applyURLParams(); // restore a shared configuration before the first compute
(['thickness', 'thickness2', 'duration', 'wSlider'] as const).forEach((id) => syncFill($<HTMLInputElement>(id)));
renderGeometry(); // independent of the physics run — draw it immediately
renderStack();
syncNums(true);
updateCalcState();
setStatus('busy', t('index.status.computing'));
requestCurves();
if (!state.singleLayer) { mlSent++; worker.postMessage({ type: 'multiLayer', layers: layers(), W: state.W, mode: state.mode }); }
requestOrgans();
requestSpectrum();
requestShieldedSpectrum();
worker.postMessage({ type: 'validate' }); // populate the validation panel on load
// the hero quotes the DEFAULT config; a preset/shared-link load never requests it otherwise
if (curveKey() !== `${W_MIN}:primaries`) worker.postMessage({ type: 'curves', W: W_MIN, mode: 'primaries' });
initStudio(); // the five views, drawn from the snapshots published above

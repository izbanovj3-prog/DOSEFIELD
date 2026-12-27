/**
 * Evidence page — the hypotheses table and the ten stand figures.
 *
 * Everything shown is read at BUILD time from committed files (no fetch, no network):
 *  - evidence/daryn/hypotheses.json (written by `npm run hypotheses` from the committed results),
 *  - figures/stand/figures.json + the SVGs (written by `npm run figures:stand`).
 * The page builds its DOM with textContent only: no data string reaches innerHTML.
 */
import './styles.css';
import { REPO_URL, renderProvenance } from './provenance.js';
import { renderVersion } from './version.js';
import { initTheme } from './theme.js';
import { applyStatic, initLangToggle, t, tf } from './i18n.js';
import hypothesesRaw from '../../evidence/daryn/hypotheses.json?raw';
import figuresRaw from '../../figures/stand/figures.json?raw';
// type only (erased at build time): the figures.json entry type, shared with src/report/standFigures.ts
import type { ManifestEntry } from '../report/palette.js';

interface Hypothesis {
  id: string;
  statement: string;
  prediction: string;
  falsifiedIf: string;
  posthoc: boolean;
  preregFile: string | null;
  preregCommit: string | null;
  verdict: 'confirmed' | 'falsified' | 'no-data';
  verdictRu: string;
  value: string;
}

// One literal `new URL(…)` per file so Vite copies (and fingerprints) exactly these ten SVGs.
const SVG_URL: Record<string, string> = {
  fig01_model: new URL('../../figures/stand/fig01_model.svg', import.meta.url).href,
  fig02_gcr_spectrum: new URL('../../figures/stand/fig02_gcr_spectrum.svg', import.meta.url).href,
  fig03_pstar_residuals: new URL('../../figures/stand/fig03_pstar_residuals.svg', import.meta.url).href,
  fig04_rad_comparison: new URL('../../figures/stand/fig04_rad_comparison.svg', import.meta.url).href,
  fig05_mc_histograms: new URL('../../figures/stand/fig05_mc_histograms.svg', import.meta.url).href,
  fig06_sobol: new URL('../../figures/stand/fig06_sobol.svg', import.meta.url).href,
  fig07_thickness_family: new URL('../../figures/stand/fig07_thickness_family.svg', import.meta.url).href,
  fig08_deficit_waterfall: new URL('../../figures/stand/fig08_deficit_waterfall.svg', import.meta.url).href,
  fig09_shielding_curves: new URL('../../figures/stand/fig09_shielding_curves.svg', import.meta.url).href,
  fig10_hypotheses: new URL('../../figures/stand/fig10_hypotheses.svg', import.meta.url).href,
};

applyStatic(); // first: the static frame in the page's language before anything is drawn
// the page's one <h1> carries no data-i18n attribute (its markup is pinned by test/ui/evidencePage.test.ts)
const pageTitle = document.querySelector('#doc > h1');
if (pageTitle) pageTitle.textContent = t('evidence.h1');

const hypotheses = JSON.parse(hypothesesRaw) as Hypothesis[];
const figures = JSON.parse(figuresRaw) as ManifestEntry[];

/** Russian label of a hypothesis id as used on the stand: P1 → П1, H0 stays. */
const label = (id: string): string => id.replace(/^P/, 'П');

/** Where the verdict of a hypothesis comes from (a path in the repository, shown as text). */
function resultPath(h: Hypothesis): string {
  if (h.preregFile) return h.preregFile.replace(/^prereg\//, 'evidence/daryn/').replace(/\.md$/, '/results.json');
  return 'evidence/paper1_results_0130722.json'; // H0: the frozen published comparison
}

/**
 * The result-source line under a verdict. A path is shown only for a file that exists: when
 * hypotheses.json says the result file is missing (verdict «нет данных», its value names the
 * missing file), the line says so instead of pointing at a file that is not in the repository.
 */
function resultSource(h: Hypothesis): HTMLElement {
  const p = resultPath(h);
  if (h.verdict === 'no-data' && /нет файла/.test(h.value)) {
    const when = /08_second_measurement/.test(p) ? 'после внесения второго измерения' : 'после расчёта';
    return el('p', { cls: 'hyp-src', lang: 'ru', text: `нет данных — файл появится ${when}` });
  }
  return el('p', { cls: 'hyp-src' }, pathLink(p));
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, opts: { text?: string; cls?: string; lang?: string } = {}, ...kids: Node[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (opts.text !== undefined) e.textContent = opts.text;
  if (opts.cls) e.className = opts.cls;
  if (opts.lang) e.lang = opts.lang;
  for (const k of kids) e.append(k);
  return e;
}
const code = (s: string): HTMLElement => el('code', { text: s });

/** A link to the repository on GitHub that opens in a new tab; its text is set by the caller. */
function ghLink(href: string, ...kids: Node[]): HTMLAnchorElement {
  const a = el('a', {}, ...kids);
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener';
  return a;
}
/** A repository path as code, linked to the file on the main branch (a pattern like «01…07» stays text). */
const pathLink = (p: string): Node => (/^[\w./-]+$/.test(p) ? ghLink(`${REPO_URL}/blob/main/${p}`, code(p)) : code(p));

function commitLink(full: string): HTMLAnchorElement {
  const a = ghLink(`${REPO_URL}/commit/${full}`, code(full.slice(0, 7)));
  a.title = tf('evidence.commitTitle', { commit: full });
  return a;
}

function renderHypotheses(host: HTMLElement): void {
  const head = [t('evidence.col.hypothesis'), t('evidence.col.prediction'), t('evidence.col.result'), t('evidence.col.verdict'), t('evidence.col.prereg')];
  const table = el('table', { cls: 'hyp-table' });
  table.append(el('caption', { cls: 'sr-only', text: t('evidence.table.caption') }));
  const thead = el('thead');
  const hr = el('tr');
  for (const h of head) {
    const th = el('th', { text: h });
    th.scope = 'col';
    hr.append(th);
  }
  thead.append(hr);
  table.append(thead);
  const tbody = el('tbody');
  for (const h of hypotheses) {
    const tr = el('tr');
    const cell = (name: string, ...kids: Node[]): HTMLTableCellElement => {
      const td = el('td', {}, ...kids);
      td.dataset.label = name;
      return td;
    };
    const idCell = el('th', {}, el('strong', { lang: 'ru', text: label(h.id) }));
    idCell.scope = 'row';
    if (h.posthoc) idCell.append(el('span', { cls: 'hyp-posthoc', text: t('evidence.posthoc') }));
    tr.append(idCell);
    // П2: the registered text names a cause that its test did not check. The text and the verdict stay as
    // recorded; the notes separate what was tested from what is not established.
    const notes = (...keys: string[]): Node[] => (h.id === 'P2' ? keys.map((k) => el('p', { cls: 'hyp-note', text: t(k) })) : []);
    tr.append(cell(head[1]!, el('p', { lang: 'ru', text: h.statement }), ...notes('evidence.P2.text'), el('p', { lang: 'ru', cls: 'hyp-pred', text: h.prediction })));
    tr.append(cell(head[2]!, el('p', { lang: 'ru', text: h.value }), resultSource(h)));
    // post hoc (H0): neutral colour, like on the stand figure 10
    tr.append(cell(head[3]!, el('span', { cls: `verdict verdict-${h.verdict}${h.posthoc ? ' verdict-posthoc' : ''}`, lang: 'ru', text: h.verdictRu }), ...notes('evidence.P2.test', 'evidence.P2.cause')));
    tr.append(
      cell(
        head[4]!,
        // the commit that fixed the prediction, and the pre-registration file exactly as it was committed
        h.preregCommit && h.preregFile
          ? el(
              'span',
              {},
              commitLink(h.preregCommit),
              el('br'),
              el('span', { cls: 'hyp-src' }, ghLink(`${REPO_URL}/blob/${h.preregCommit}/${h.preregFile}`, document.createTextNode(h.preregFile))),
            )
          : el('span', { text: t('evidence.notPrereg') }),
      ),
    );
    tbody.append(tr);
  }
  table.append(tbody);
  host.replaceChildren(table);
}

function renderFigures(host: HTMLElement): void {
  const list = el('div', { cls: 'fig-list' });
  for (const f of figures) {
    const url = SVG_URL[f.file];
    if (!url) {
      console.error(`evidence: no SVG for ${f.file} — run npm run figures:stand and add it to SVG_URL`);
      continue;
    }
    const img = el('img');
    img.src = url;
    img.alt = f.title; // Russian, like everything in this <figure lang="ru">
    img.width = f.width;
    img.height = f.height;
    img.loading = 'lazy';
    img.decoding = 'async';
    const link = el('a', { cls: 'fig-open' }, img);
    link.href = url;
    link.setAttribute('aria-label', `${f.title} — открыть SVG в полном размере`);
    const sources = el('p', { cls: 'fig-src' }, document.createTextNode('Источник: '));
    f.sources.forEach((s, i) => {
      if (i) sources.append(document.createTextNode(', '));
      sources.append(pathLink(s));
    });
    const cap = el('figcaption', {}, el('strong', { text: f.title }), el('p', { text: f.caption }), sources);
    // the whole figure is Russian: image alt, link label and caption
    const fig = el('figure', { cls: 'stand-fig', lang: 'ru' }, link, cap);
    fig.id = `fig-${String(f.n).padStart(2, '0')}`;
    list.append(fig);
  }
  host.replaceChildren(list);
}

const hypHost = document.getElementById('hypTable');
if (hypHost) renderHypotheses(hypHost);
const note = document.getElementById('hypNote');
if (note) {
  const waiting = hypotheses.filter((h) => h.verdict === 'no-data').map((h) => label(h.id));
  note.textContent = (waiting.length ? tf('evidence.note.waiting', { ids: waiting.join(', ') }) : '') + t('evidence.note.fig10');
}
const figHost = document.getElementById('figList');
if (figHost) renderFigures(figHost);

renderVersion();
initTheme();
initLangToggle();
renderProvenance(document.getElementById('provenance'));

if (location.hash) {
  let id = location.hash.slice(1);
  try {
    id = decodeURIComponent(id);
  } catch {
    /* malformed escape: try the raw id */
  }
  document.getElementById(id)?.scrollIntoView();
}

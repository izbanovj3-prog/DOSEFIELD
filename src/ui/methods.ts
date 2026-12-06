/**
 * Methods & Limitations page — renders the repo's ACTUAL METHODS.md plus the README's
 * "Limitations, structured" table, imported as raw text at build time. Nothing is retyped
 * or summarized here: the page cannot drift from the documents because it IS the documents.
 *
 * In Russian (the default) it renders the committed translations METHODS.ru.md and
 * LIMITATIONS.ru.md instead; their first line names the source and its hash (checked by
 * test/i18n against the current originals) and is stripped before rendering.
 */
import './styles.css';
import { marked } from 'marked';
import { renderProvenance } from './provenance.js';
import { renderVersion } from './version.js';
import { initTheme } from './theme.js';
import { applyStatic, currentLang, initLangToggle, t } from './i18n.js';
import { extractSection, stripTranslationHeader } from './mdSection.js';
import methodsMd from '../../METHODS.md?raw';
import readmeMd from '../../README.md?raw';
import methodsRuMd from '../../METHODS.ru.md?raw';
import limitationsRuMd from '../../LIMITATIONS.ru.md?raw';

applyStatic(); // first: the static frame in the page's language before anything is drawn

const russian = currentLang() === 'ru';
const methods = russian ? stripTranslationHeader(methodsRuMd) : methodsMd;
const limitations = russian ? stripTranslationHeader(limitationsRuMd) : extractSection(readmeMd, 'Limitations, structured');
const note = t('methods.limitationsNote.html');

const doc = document.getElementById('doc');
if (doc) {
  const methodsHtml = marked.parse(methods, { async: false });
  // the #limitations anchor (linked from the dosimeter page) exists in both languages
  const limitationsHtml = limitations.trim()
    ? `<section id="limitations">${marked.parse(limitations, { async: false })}</section>`
    : '';
  doc.innerHTML = methodsHtml + (limitationsHtml ? `<hr />${limitationsHtml}<p class="doc-note">${note}</p>` : '');
}

renderVersion();
initTheme();
initLangToggle();
renderProvenance(document.getElementById('provenance'));

// Support deep links like methods.html#limitations arriving before render completed.
// The hash is an element id, not a selector: `querySelector('#1x')` or a stray `%` would throw.
if (location.hash) {
  let id = location.hash.slice(1);
  try {
    id = decodeURIComponent(id);
  } catch {
    /* malformed escape: try the raw id */
  }
  document.getElementById(id)?.scrollIntoView();
}

/**
 * Light / dark theme switch.
 *
 * Dark is the default (2026-12 workstation redesign): the instrument is read as a dense, quiet
 * workstation, and its dark palette (styles.css, `:root[data-theme="dark"]`) was built for that.
 * Light stays one click away for a projector, a stand under room lights and print: the bare
 * `:root` block is the light theme and is also the palette of the printed stand figures
 * (src/report/palette.ts mirrors it), so it is kept exactly as it was.
 *
 * The inline <head> script of each page sets data-theme="dark" before the first paint unless
 * light was chosen, so the dark default never flashes light. The system `prefers-color-scheme`
 * is deliberately NOT followed. The storage key carries a version suffix (v4) so that a "light"
 * remembered under the earlier light-by-default design does not override the new default.
 *
 * Canvas charts cannot inherit CSS, so a `themechange` event is dispatched on `window`
 * for main.ts to re-read its palette and redraw.
 */

import { t } from './i18n.js';

export type Theme = 'dark' | 'light';

/** Also read by the inline <head> script of the three pages (same key, same default). */
export const STORAGE_KEY = 'dosefield.theme.v4';

/** localStorage throws in some privacy modes — a theme preference is never worth a crash. */
function readStored(): Theme | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === 'light' || v === 'dark' ? v : null;
  } catch {
    return null;
  }
}

function store(theme: Theme): void {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* ignore — the theme still applies for this session */
  }
}

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  if (theme === 'dark') root.dataset.theme = 'dark';
  else delete root.dataset.theme; // light is the bare :root, not an override
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f4f5f7' : '#0b1016');
  // The label names the action ("Dark" switches to dark), so no aria-pressed: a toggle state on
  // top of a changing label would be announced as "Light, pressed".
  for (const btn of document.querySelectorAll<HTMLButtonElement>('.theme-toggle')) {
    btn.textContent = t(theme === 'light' ? 'common.theme.toDark' : 'common.theme.toLight');
    btn.title = t(theme === 'light' ? 'common.theme.toDarkTitle' : 'common.theme.toLightTitle');
  }
  window.dispatchEvent(new CustomEvent('themechange', { detail: theme }));
}

/** Wire every `.theme-toggle` on the page and apply the remembered choice. */
export function initTheme(): void {
  applyTheme(readStored() ?? 'dark');
  for (const btn of document.querySelectorAll<HTMLButtonElement>('.theme-toggle')) {
    btn.addEventListener('click', () => {
      const next: Theme = currentTheme() === 'light' ? 'dark' : 'light';
      applyTheme(next);
      store(next);
    });
  }
}

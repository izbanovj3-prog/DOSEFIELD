/**
 * Light / dark theme switch.
 *
 * Light is the project's default: the instrument is shown on a projector, on a stand under
 * room lights and on paper, where a light page holds its detail and a dark panel does not.
 * Dark is an opt-in for a dim room. Both palettes are one design: the same colour per
 * material, the same red only for the limit, the same mono numerals; only the ground is
 * inverted and every value re-derived for it (the bare `:root` block in styles.css is the
 * light theme, `:root[data-theme="dark"]` overrides it).
 *
 * The system `prefers-color-scheme` is deliberately NOT followed: a viewer whose OS is in
 * dark mode should still meet the instrument as it is meant to look, and switch only if
 * they want to. The choice, once made, is remembered. The storage key carries a version
 * suffix so that a "dark" remembered from the earlier dark-by-default design does not
 * override the new light default.
 *
 * Canvas charts cannot inherit CSS, so a `themechange` event is dispatched on `window`
 * for main.ts to re-read its palette and redraw.
 */

import { t } from './i18n.js';

export type Theme = 'dark' | 'light';

const STORAGE_KEY = 'dosefield.theme.v3';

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
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f4f5f7' : '#0f1115');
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
  applyTheme(readStored() ?? 'light');
  for (const btn of document.querySelectorAll<HTMLButtonElement>('.theme-toggle')) {
    btn.addEventListener('click', () => {
      const next: Theme = currentTheme() === 'light' ? 'dark' : 'light';
      applyTheme(next);
      store(next);
    });
  }
}

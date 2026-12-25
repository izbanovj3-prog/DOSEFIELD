/** Start the five views and repaint the one on screen when the calculation, its size or a font changes. */
import { model, onModel } from './model.js';
import { currentView, initViews, onView } from './views.js';
import { initWorkspace, paintWorkspace } from './workspace.js';
import { initShield, paintShield } from './shield.js';
import { initAnalytics, paintAnalytics } from './analytics.js';
import { initValidationView, paintValidation } from './validationView.js';
import { initTalk, paintTalk } from './talk.js';

function paint(resized = false): void {
  const m = model();
  if (!m) return;
  ({
    workspace: () => paintWorkspace(m, resized),
    shield: () => paintShield(m),
    analytics: () => paintAnalytics(m),
    validation: () => paintValidation(m),
    talk: () => paintTalk(m),
  })[currentView()]();
}

export function initStudio(): void {
  initWorkspace();
  initShield();
  initAnalytics();
  initValidationView();
  initTalk(() => currentView() === 'talk');
  initViews();
  onView(() => paint(true));
  onModel(() => paint());
  paint(true);
  let size = '';
  const resized = (): void => {
    // phones fire `resize` whenever the address bar slides: redraw only when the page got a new width
    const now = `${window.innerWidth}:${document.fullscreenElement ? window.innerHeight : ''}`;
    if (now === size) return;
    size = now;
    requestAnimationFrame(() => paint(true));
  };
  window.addEventListener('resize', resized);
  // figures measured before the web fonts arrived are drawn again with them (main.ts's canvases too)
  void document.fonts?.ready.then(() => { window.dispatchEvent(new Event('resize')); paint(true); });
}

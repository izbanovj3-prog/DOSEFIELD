/**
 * The five views of index.html. The address hash names the one on screen (`#shield`), so a view can
 * be linked, bookmarked and reached with Back; the calculator's own state stays in the query string.
 * An unknown hash changes nothing. Values from the address are only compared with a fixed list.
 */
export const VIEWS = ['workspace', 'shield', 'analytics', 'validation', 'talk'] as const;
export type View = (typeof VIEWS)[number];
const isView = (v: string): v is View => (VIEWS as readonly string[]).includes(v);

let shown: View = 'workspace';
const listeners: ((v: View) => void)[] = [];
export const currentView = (): View => shown;
/** Runs when a view comes on screen, after it has a size (its charts could not be drawn before). */
export function onView(f: (v: View) => void): void {
  listeners.push(f);
}

function show(v: View, jump: boolean): void {
  shown = v;
  document.body.dataset.page = v;
  for (const id of VIEWS) document.getElementById(id)!.hidden = id !== v;
  for (const a of document.querySelectorAll<HTMLAnchorElement>('.site-nav [data-view]')) {
    if (a.dataset.view === v) {
      a.setAttribute('aria-current', 'page');
      // on a narrow screen the row of views scrolls: bring the current one into it, without moving the page
      const row = a.parentElement!;
      row.scrollLeft = a.offsetLeft - (row.clientWidth - a.offsetWidth) / 2;
    } else a.removeAttribute('aria-current');
  }
  if (jump) window.scrollTo(0, 0);
  window.dispatchEvent(new Event('resize')); // main.ts sizes its canvases on resize
  for (const f of listeners) f(v);
}

export function initViews(): void {
  const main = document.getElementById('deck')!;
  // the skip link must not replace the view in the address
  document.querySelector('.skip-link')?.addEventListener('click', (e) => {
    e.preventDefault();
    main.focus();
  });
  window.addEventListener('hashchange', () => {
    const id = location.hash.slice(1);
    if (isView(id) && id !== shown) show(id, true);
  });
  const id = location.hash.slice(1);
  show(isView(id) ? id : 'workspace', false);
}

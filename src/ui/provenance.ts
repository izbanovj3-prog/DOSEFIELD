/**
 * Provenance footer (shared by the dosimeter page and the Methods page).
 * Every value comes from the generated BUILD_INFO (git + a real vitest run at build time)
 * — nothing here is typed by hand, so the footer cannot silently drift.
 */
import { BUILD_INFO } from './buildInfo.js';
import { tf } from './i18n.js';

export const REPO_URL = 'https://github.com/izbanovj3-prog/DOSEFIELD';

export function renderProvenance(el: HTMLElement | null): void {
  if (!el) return;
  const b = BUILD_INFO;
  // the values are generated build constants (commit hash, counts, date), not user data
  el.innerHTML = tf('common.provenance.html', {
    repo: REPO_URL,
    commit: b.commit,
    passing: b.testsPassing,
    total: b.testsTotal,
    date: b.verifiedAt,
  });
}

/**
 * The English site must stay the site as it was before stage 2 (ARCHITECTURE.md §10). The
 * enFallback test pins the strings the HTML also carries; about seventy strings live only in the
 * scripts (charts, self-checks, sensitivity rows, preset names, "Saved ✓" …). This test pins the
 * whole EN dictionary to a frozen copy, test/i18n/fixtures/en.frozen.json.
 *
 * How the copy was checked when it was made (stage 2, fix round 2): 189 of its 191 values occur
 * verbatim, with whitespace collapsed and {placeholders} as gaps, in the pre-stage-2 sources
 * (84b1a97: src/ui/*.ts and the three pages); the other two are the new language button
 * ("Switch to English") and index.scope.html, whose visible text enFallback checks against the
 * markup. The Critic compared the rendered English pages, canvases, PNG exports and the text
 * report with 84b1a97 as well.
 *
 * Changing an English string on purpose means changing this copy in the same commit.
 */
import { it, expect } from 'vitest';
import { loadDicts, rd } from './helpers.js';

it('EN dictionary == the frozen pre-stage-2 English (test/i18n/fixtures/en.frozen.json)', async () => {
  const { EN } = await loadDicts();
  const frozen = JSON.parse(rd('test/i18n/fixtures/en.frozen.json')) as Record<string, string>;
  const changed = Object.keys(frozen).filter((k) => EN[k] !== frozen[k]).map((k) => `${k}\n    frozen: ${frozen[k]}\n    now:    ${EN[k]}`);
  const added = Object.keys(EN).filter((k) => !Object.hasOwn(frozen, k));
  expect({ changed, added }).toEqual({ changed: [], added: [] });
  expect(Object.keys(frozen).length).toBeGreaterThan(150);
});

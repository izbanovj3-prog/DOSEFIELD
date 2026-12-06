/**
 * Pure markdown helpers for the Methods page (no DOM): used by src/ui/methods.ts, by the tests
 * and by the source hash of the translated README section (ARCHITECTURE.md §10).
 */

/** Extract one `#### Heading` section (heading line included) from README markdown; '' if absent. */
export function extractSection(md: string, heading: string): string {
  const start = md.indexOf(`#### ${heading}`);
  if (start === -1) return '';
  const rest = md.slice(start + 5 + heading.length);
  const next = rest.search(/\n#{2,4} /); // next heading of depth 2–4
  return `#### ${heading}\n${next === -1 ? rest : rest.slice(0, next)}`;
}

/**
 * Drop the leading `<!-- translation-of: … -->` line of a translated file (its source and hash,
 * for the staleness test) before rendering. Anything else is returned unchanged.
 */
export function stripTranslationHeader(md: string): string {
  return md.replace(/^﻿?[ \t]*<!--\s*translation-of:[\s\S]*?-->[ \t]*(\r?\n)*/, '');
}

/**
 * Language-independent "facts" of a markdown text, for checking a translation against its original
 * (test/i18n/translations.test.ts, ARCHITECTURE.md §10): what a faithful translation must carry over
 * unchanged. A small line-based scanner, not a CommonMark parser; the same scanner reads the
 * original and the translation, so both are read alike.
 */
import { CYRILLIC } from './helpers.js';

export interface MdFacts {
  /** every `\d+(?:\.\d+)?` token in the whole text (code included) */
  numbers: string[];
  /** `$$…$$` blocks */
  displayMath: string[];
  /** `$…$` inline math (outside code) */
  inlineMath: string[];
  /** inline code spans (content, whitespace collapsed — line wrapping may differ) */
  codeSpans: string[];
  /** fenced code blocks (info string + content, each line trimmed — list indentation may differ) */
  fences: string[];
  /** indented code blocks (≥ 4 spaces after a blank line, outside lists): the formulas of METHODS.md */
  indentedCode: string[];
  /** link targets: `](target)`, reference definitions `[x]: target`, autolinks `<https://…>` */
  links: string[];
  /** raw HTML tags that carry attributes, whitespace collapsed (ids / anchors live here) */
  htmlTags: string[];
  /** ATX heading count per depth, e.g. { 2: 14, 3: 20 } */
  headings: Record<number, number>;
  /** markdown tables in order: column count (from the delimiter row) and row count */
  tables: Array<{ cols: number; rows: number }>;
  /** prose units (paragraph / list item / table row / heading) with code, math, links, tags removed */
  units: string[];
}

const FENCE_OPEN = /^(\s*)(`{3,}|~{3,})(.*)$/;
const DELIM_ROW = /^\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/;
const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s+/;

const collapse = (s: string): string => s.replace(/\s+/g, ' ').trim();

/** Count cells of a table row; `\|` and pipes inside code spans do not split. */
export function tableCells(row: string): number {
  let s = row.trim().replace(/\\\|/g, '').replace(/(`+)[\s\S]*?\1/g, 'x');
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  return s.split('|').length;
}

export function mdFacts(md: string): MdFacts {
  const text = md.replace(/\r\n?/g, '\n');
  const lines = text.split('\n');

  // 1. fenced and indented code blocks out, prose lines kept (a code block becomes a blank line)
  const fences: string[] = [];
  const indentedCode: string[] = [];
  const prose: string[] = [];
  let inList = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (LIST_ITEM.test(line)) inList = true;
    else if (/^\S/.test(line)) inList = false;
    if (!inList && /^ {4,}\S/.test(line) && (i === 0 || lines[i - 1]!.trim() === '')) {
      const body: string[] = [];
      let j = i;
      for (; j < lines.length && (/^ {4,}\S/.test(lines[j]!) || (lines[j]!.trim() === '' && /^ {4,}\S/.test(lines[j + 1] ?? ''))); j++) {
        body.push(lines[j]!.trim());
      }
      indentedCode.push(body.join('\n'));
      prose.push('');
      i = j - 1;
      continue;
    }
    const open = FENCE_OPEN.exec(line);
    if (!open) {
      prose.push(line);
      continue;
    }
    const marker = open[2]!;
    const body: string[] = [open[3]!.trim()];
    let j = i + 1;
    for (; j < lines.length; j++) {
      const l = lines[j]!.trim();
      if (l.startsWith(marker[0]!.repeat(marker.length)) && /^(`+|~+)$/.test(l)) break;
      body.push(lines[j]!.trim());
    }
    fences.push(body.join('\n'));
    prose.push('');
    i = j;
  }

  // 2. headings and tables from prose lines
  const headings: Record<number, number> = {};
  const tables: Array<{ cols: number; rows: number }> = [];
  for (let i = 0; i < prose.length; i++) {
    const h = /^ {0,3}(#{1,6})[ \t]+\S/.exec(prose[i]!);
    if (h) headings[h[1]!.length] = (headings[h[1]!.length] ?? 0) + 1;
    if (prose[i]!.trim().startsWith('|') && !(i > 0 && prose[i - 1]!.trim().startsWith('|'))) {
      let j = i;
      while (j < prose.length && prose[j]!.trim().startsWith('|')) j++;
      const delim = prose[i + 1]?.trim() ?? '';
      if (j - i >= 2 && DELIM_ROW.test(delim)) tables.push({ cols: tableCells(delim), rows: j - i });
    }
  }

  // 3. inline constructs, removed in order so that later scans do not see earlier ones
  let p = prose.join('\n');
  const displayMath: string[] = [];
  p = p.replace(/\$\$([\s\S]+?)\$\$/g, (_m, x: string) => (displayMath.push(collapse(x)), ' '));
  const codeSpans: string[] = [];
  p = p.replace(/(`+)(?!`)([\s\S]*?[^`])\1(?!`)/g, (_m, _t: string, x: string) => (codeSpans.push(collapse(x)), ' '));
  const inlineMath: string[] = [];
  p = p.replace(/\$([^$\n]+?)\$/g, (_m, x: string) => (inlineMath.push(collapse(x)), ' '));
  const links: string[] = [];
  p = p.replace(/\]\(\s*<?([^)\s>]*)>?(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g, (_m, x: string) => (links.push(x), '] '));
  p = p.replace(/^\s*\[[^\]]+\]:\s*<?(\S+?)>?(?:\s.*)?$/gm, (_m, x: string) => (links.push(x), ' '));
  p = p.replace(/<((?:https?|mailto):[^>\s]+)>/g, (_m, x: string) => (links.push(x), ' '));
  const htmlTags: string[] = [];
  p = p.replace(/<!--[\s\S]*?-->/g, ' ');
  p = p.replace(/<\/?[A-Za-z][\w-]*(?:\s+[^<>]*?)?\/?>/g, (m) => {
    if (/^<[A-Za-z][\w-]*\s+[^<>]*=/.test(m)) htmlTags.push(collapse(m));
    return ' ';
  });

  // 4. prose units: blank lines end a unit; headings and table rows are units; list items start one
  const units: string[] = [];
  let cur: string[] = [];
  const flush = (): void => {
    if (cur.length) units.push(collapse(cur.join(' ')));
    cur = [];
  };
  for (const l of p.split('\n')) {
    if (l.trim() === '') flush();
    else if (/^ {0,3}#{1,6}\s/.test(l) || l.trim().startsWith('|')) {
      flush();
      units.push(collapse(l));
    } else {
      if (LIST_ITEM.test(l)) flush();
      cur.push(l);
    }
  }
  flush();

  return {
    numbers: text.match(/\d+(?:\.\d+)?/g) ?? [],
    displayMath,
    inlineMath,
    codeSpans,
    fences,
    indentedCode,
    links,
    htmlTags,
    headings,
    tables,
    units,
  };
}

/**
 * A prose unit is "Latin prose" when it has a Latin word followed by a lower-case Latin word
 * ("cruise comparison", "Physical constants"); citations ("et al.") and bare URLs are ignored.
 * Units that are only proper names, symbols or numbers ("DOSEFIELD — Methods", "Hassler & Norbury
 * 2017", "| 13 | 1.55 % |") are not prose.
 */
export function isLatinProse(unit: string): boolean {
  const s = unit.replace(/\bet al\./g, ' ').replace(/\bhttps?:\/\/\S+/g, ' ');
  return /\b[A-Za-z][a-z]*[ ,]+[a-z]{2,}\b/.test(s);
}

/** Prose units that look untranslated: Latin prose and no Cyrillic at all. */
export function untranslatedUnits(f: MdFacts): string[] {
  return f.units.filter((u) => isLatinProse(u) && !CYRILLIC.test(u));
}

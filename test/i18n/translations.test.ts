/**
 * Russian copies of the Methods page sources — ARCHITECTURE.md §10:
 *   METHODS.ru.md      translates METHODS.md (the whole file);
 *   LIMITATIONS.ru.md  translates extractSection(README.md, 'Limitations, structured').
 *
 * The first line of each is `<!-- translation-of: <file>[#<section>] sha256:<hex> -->`, the hash
 * being sha256 of the UTF-8 source text; a changed original turns this test red until the
 * translation and its hash are updated. Below that line the translation must carry over, unchanged:
 * every number, `$$…$$` / `$…$` math, inline code and fenced code, link targets, raw HTML tags with
 * attributes (anchors / ids), the heading count per depth, and every table's shape. Prose units
 * (paragraphs, list items, table rows, headings) that are Latin prose with no Cyrillic at all are
 * reported as untranslated. Missing translation files are a failure, not a skip: they are part of
 * the deliverable.
 */
import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, multisetDiff, refExtractSection } from './helpers.js';
import { isLatinProse, mdFacts, tableCells, untranslatedUnits, type MdFacts } from './mdFacts.js';

const sha256 = (b: Buffer | string): string => createHash('sha256').update(b).digest('hex');
const STALE = 'перевод устарел: оригинал изменился — обновите перевод и хеш';

interface Spec {
  file: string;
  header: RegExp;
  /** UTF-8 bytes of the source text the hash is defined over */
  source: () => Buffer;
}

const SPECS: Spec[] = [
  {
    file: 'METHODS.ru.md',
    header: /^<!-- translation-of: METHODS\.md sha256:([0-9a-f]{64}) -->$/,
    source: () => readFileSync(join(ROOT, 'METHODS.md')),
  },
  {
    file: 'LIMITATIONS.ru.md',
    header: /^<!-- translation-of: README\.md#Limitations, structured sha256:([0-9a-f]{64}) -->$/,
    source: () => Buffer.from(refExtractSection(readFileSync(join(ROOT, 'README.md'), 'utf8'), 'Limitations, structured'), 'utf8'),
  },
];

describe('mdFacts (sanity on snippets)', () => {
  const md = [
    '# Title',
    '',
    'Text with 1.55% and `code 2`, $x^2$ and a [link](https://a.b/c "t") <a id="limitations" href="#x">x</a>.',
    '',
    '$$E = mc^2$$',
    '',
    '- item one',
    '- item two',
    '',
    '   | a | b \\| c | `d|e` |',
    '   |---|:--:|---:|',
    '   | 1 | 2 | 3 |',
    '',
    '```ts',
    '## not a heading',
    '```',
    '',
    '### Sub',
  ].join('\n');
  const f = mdFacts(md);
  it('extracts every kind of fact', () => {
    expect(f.numbers).toEqual(['1.55', '2', '2', '2', '1', '2', '3']);
    expect(f.codeSpans).toEqual(['code 2', 'd|e']);
    expect(f.inlineMath).toEqual(['x^2']);
    expect(f.displayMath).toEqual(['E = mc^2']);
    expect(f.links).toEqual(['https://a.b/c']);
    expect(f.htmlTags).toEqual(['<a id="limitations" href="#x">']);
    expect(f.fences).toEqual(['ts\n## not a heading']);
    expect(f.headings).toEqual({ 1: 1, 3: 1 });
    expect(f.tables).toEqual([{ cols: 3, rows: 3 }]);
    expect(tableCells('| a | b \\| c | `d|e` |')).toBe(3);
  });
  it('splits prose units and spots untranslated ones', () => {
    expect(f.units).toContain('- item one');
    expect(isLatinProse('MSL/RAD cruise comparison')).toBe(true);
    expect(isLatinProse('DOSEFIELD — Methods')).toBe(false);
    expect(isLatinProse('Zeitlin et al. 2013; Hassler & Norbury 2017, *LSSR* **14**, 1')).toBe(false);
    expect(isLatinProse('| Aluminium | 13 | **1.55 %** @ 10 MeV |')).toBe(false);
    expect(untranslatedUnits(mdFacts('Перевод, Zeitlin et al.\n\nnot translated here\n\n# DOSEFIELD'))).toEqual(['not translated here']);
  });
});

describe.each(SPECS)('$file', (spec) => {
  const path = join(ROOT, spec.file);
  const load = (): { header: string; body: string } => {
    if (!existsSync(path)) throw new Error(`${spec.file} is missing — it is part of the stage-2 deliverable (ARCHITECTURE.md §10)`);
    const text = readFileSync(path, 'utf8');
    const nl = text.indexOf('\n');
    return { header: (nl === -1 ? text : text.slice(0, nl)).replace(/\r$/, ''), body: nl === -1 ? '' : text.slice(nl + 1) };
  };
  const original = (): MdFacts => mdFacts(spec.source().toString('utf8'));

  it('exists', () => {
    expect(existsSync(path), `${spec.file} is missing — it is part of the stage-2 deliverable`).toBe(true);
  });

  it('first line names the source and its current sha256', () => {
    const { header } = load();
    const m = spec.header.exec(header);
    expect(m, `first line ${JSON.stringify(header)} does not match ${spec.header}`).not.toBeNull();
    expect(m![1], STALE).toBe(sha256(spec.source()));
  });

  it('is a non-trivial Russian text', () => {
    const { body } = load();
    const cyr = (body.match(/[Ѐ-ӿ]/g) ?? []).length;
    const lat = (body.match(/[A-Za-z]/g) ?? []).length;
    expect(cyr, 'Cyrillic letters in the translation').toBeGreaterThan(lat / 2);
  });

  const kinds = ['numbers', 'displayMath', 'inlineMath', 'codeSpans', 'fences', 'indentedCode', 'links', 'htmlTags'] as const;
  it.each(kinds)('same multiset of %s as the original', (kind) => {
    const a = original()[kind];
    const b = mdFacts(load().body)[kind];
    const d = multisetDiff(a, b);
    expect({ onlyInOriginal: d.onlyA, onlyInTranslation: d.onlyB }, `${spec.file}: ${kind} differ from the original`).toEqual({
      onlyInOriginal: [],
      onlyInTranslation: [],
    });
  });

  it('same number of headings per depth', () => {
    expect(mdFacts(load().body).headings, `${spec.file}: headings per depth`).toEqual(original().headings);
  });

  it('same tables: count, column count and row count of each, in order', () => {
    expect(mdFacts(load().body).tables, `${spec.file}: tables`).toEqual(original().tables);
  });

  // multisets alone would accept two numbers swapped between the rows or cells of a table (Critic,
  // stage 2, round 2): table rows line up one to one, so each row's numbers must keep their order
  it('table rows: the same numbers in the same order, row by row', () => {
    const rows = (md: string): string[] => {
      const out: string[] = [];
      let fence = false;
      for (const line of md.replace(/\r\n?/g, '\n').split('\n')) {
        if (/^\s*(```|~~~)/.test(line)) fence = !fence;
        else if (!fence && /^\s*\|/.test(line) && !/^\s*\|[\s|:-]+\|\s*$/.test(line)) out.push(line);
      }
      return out;
    };
    // numbers in code spans (file names such as `test/phase3.test.ts`) are compared as a multiset above
    const nums = (row: string): string => (row.replace(/`[^`]*`/g, ' ').match(/\d+(?:\.\d+)?/g) ?? []).join(' ');
    const a = rows(spec.source().toString('utf8'));
    const b = rows(load().body);
    expect(b.length, `${spec.file}: table rows`).toBe(a.length);
    const diffs = a.flatMap((row, i) => (nums(row) === nums(b[i]!) ? [] : [`row ${i + 1}\n    original:    ${nums(row)}\n    translation: ${nums(b[i]!)}`]));
    expect(diffs, `${spec.file}: numbers out of order in a table row`).toEqual([]);
  });

  it('no untranslated prose (Latin prose without any Cyrillic)', () => {
    expect(original().units.some(isLatinProse), 'original has prose (sanity)').toBe(true);
    expect(untranslatedUnits(mdFacts(load().body)), `${spec.file}: paragraphs / rows / headings left in English`).toEqual([]);
  });
});

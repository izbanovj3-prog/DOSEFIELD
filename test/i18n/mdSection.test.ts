/**
 * src/ui/mdSection.ts `extractSection` — §10 moves the function out of methods.ts into a DOM-free
 * module. It must behave exactly like the original (reference copy: helpers.refExtractSection,
 * verbatim from src/ui/methods.ts at 2b50466), because the hash in LIMITATIONS.ru.md is defined over
 * its output and the English Methods page must render the same section as before.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { importRepo, prng, rd, refExtractSection } from './helpers.js';

let extractSection: (md: string, heading: string) => string;
beforeAll(async () => {
  const m = await importRepo<{ extractSection?: unknown }>('src/ui/mdSection.ts');
  if (typeof m.extractSection !== 'function') throw new Error('src/ui/mdSection.ts must export function extractSection(md, heading)');
  extractSection = m.extractSection as typeof extractSection;
});

const same = (md: string, h: string): void => {
  expect(extractSection(md, h), `extractSection(…, ${JSON.stringify(h)})`).toBe(refExtractSection(md, h));
};

describe('reference behaviour (sanity: these pin the old function itself)', () => {
  it('missing heading → empty string', () => {
    expect(refExtractSection('# A\n\ntext\n', 'Nope')).toBe('');
  });
  it('depth-5 heading is not a boundary, depth 2–4 are', () => {
    const md = '#### S\n\na\n\n##### sub\n\nb\n\n### Next\n\nc\n';
    expect(refExtractSection(md, 'S')).toBe('#### S\n\n\na\n\n##### sub\n\nb\n');
  });
});

describe('extractSection == reference', () => {
  it('on the real README, for every #### heading in it and for the Limitations section used by Methods', () => {
    const readme = rd('README.md');
    const headings = [...readme.matchAll(/^#### (.+)$/gm)].map((m) => m[1]!);
    expect(headings).toContain('Limitations, structured');
    expect(refExtractSection(readme, 'Limitations, structured').length).toBeGreaterThan(500);
    for (const h of headings) same(readme, h);
    for (const h of ['No such heading', '', 'Limitations', 'Limitations, structured and more']) same(readme, h);
  });

  it('missing heading → ""', () => {
    expect(extractSection('# A\n\n#### B\n\ntext', 'C')).toBe('');
    same('', 'X');
  });

  it('heading at the end of the file (with and without trailing newline / body)', () => {
    for (const md of ['# A\n\ntext\n\n#### End', '# A\n\n#### End\n', '#### End\n\nlast line', '#### End\n\nlast\n\n']) same(md, 'End');
  });

  it('stops at the next heading of depth 2, 3 or 4 (and not at depth 1 or 5)', () => {
    for (const next of ['## N', '### N', '#### N', '# N', '##### N', '###### N']) {
      same(`intro\n\n#### S\n\nbody 1\n\n${next}\n\nafter\n\n## Z\n`, 'S');
    }
  });

  it('quirks are preserved bit for bit (substring match, "#x" without space, CRLF)', () => {
    const cases: Array<[string, string]> = [
      ['##### S\n\nfive\n\n#### S\n\nfour\n', 'S'], // first textual hit wins, inside a depth-5 line
      ['#### Sx\n\nwrong\n\n#### S\n\nright\n', 'S'], // prefix of a longer heading
      ['text #### S inline\n\nmore\n## N\n', 'S'],
      ['#### S\n\na\n##no-space\nb\n### N\n', 'S'],
      ['#### S\r\n\r\na\r\n### N\r\n', 'S'],
      ['#### S\n```\n## in code\n```\n', 'S'],
    ];
    for (const [md, h] of cases) same(md, h);
  });

  it('on 500 random documents', () => {
    const r = prng(4242);
    const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
    const names = ['S', 'Limitations, structured', 'A b', 'S2', 'Lim'];
    const lines = ['text', '', '- item', '| a | b |', '```', '#x', 'more text #### S', '\t## tab'];
    for (let i = 0; i < 500; i++) {
      const parts: string[] = [];
      const n = 1 + Math.floor(r() * 12);
      for (let j = 0; j < n; j++) {
        parts.push(r() < 0.4 ? `${'#'.repeat(1 + Math.floor(r() * 6))} ${pick(names)}` : pick(lines));
      }
      const md = parts.join(r() < 0.1 ? '\r\n' : '\n') + (r() < 0.5 ? '\n' : '');
      same(md, pick(names));
    }
  });
});

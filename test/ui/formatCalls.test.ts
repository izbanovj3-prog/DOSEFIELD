/**
 * The site redesign must not change how any number is formatted (CONTEXT.md, constraint 6;
 * ARCHITECTURE.md §7, §9). Every number-formatting expression of the port base
 * (33e3277:src/ui/main.ts, frozen in fixtures/format_calls.pre_port.json) must still be present in
 * the current src/ui/main.ts, and every new one must be listed, with a reason, in
 * fixtures/format_calls.allowed_additions.json. The words of a template may change only through
 * fixtures/format_calls.approved_rewordings.json, and never the numbers in it.
 */
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from '../../src/validation/experimentLog.js';
import { extractFormatExpressions, multisetMinus } from './extractFormatCalls.js';
import { commitAvailable, REQUIRE_HISTORY } from '../daryn/gitHistory.js';

interface PrePort {
  source: { commit: string; file: string };
  calls: string[];
  templates: string[];
}
interface Addition {
  kind: 'call' | 'template';
  expr: string;
  count?: number;
  reason: string;
}

interface Rewording {
  from: string;
  to: string;
  approved: string;
  reason: string;
}

const FIX = join(REPO_ROOT, 'test', 'ui', 'fixtures');
const prePort = JSON.parse(readFileSync(join(FIX, 'format_calls.pre_port.json'), 'utf8')) as PrePort;
const allowed = (JSON.parse(readFileSync(join(FIX, 'format_calls.allowed_additions.json'), 'utf8')) as { additions: Addition[] }).additions;
const rewordings = (JSON.parse(readFileSync(join(FIX, 'format_calls.approved_rewordings.json'), 'utf8')) as { rewordings: Rewording[] }).rewordings;
/** The pre-port templates with every approved rewording applied; the calls stay as they were. */
const expected = {
  calls: prePort.calls,
  templates: [...multisetMinus(prePort.templates, rewordings.map((r) => r.from)), ...rewordings.map((r) => r.to)],
};
const placeholders = (s: string): string[] => s.match(/\$\{[^}]*\}/g) ?? [];
const current = extractFormatExpressions(readFileSync(join(REPO_ROOT, 'src', 'ui', 'main.ts'), 'utf8'));

const kinds = ['calls', 'templates'] as const;
const kindOf = { calls: 'call', templates: 'template' } as const;

describe('extractFormatExpressions (the extractor itself)', () => {
  it('finds calls with their receivers and the template literal around them', () => {
    const src = [
      '// x.toFixed(9) in a comment is ignored',
      "const s = 'y.toFixed(9) in a string is ignored';",
      'const re = /`/g;',
      'el.textContent = (a + (b ? 0 : c.d)).toFixed(1);',
      'const t = `${p >= 0 ? "+" : ""}${p.toFixed(1)}%`;',
      'const u = `outer ${`inner ${q.v!.toPrecision(3)}`} end`;',
      'const n = Math.min(100,   pct)',
      '  .toFixed(1);',
      'const f = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(z);',
      'const l = big.toLocaleString();',
    ].join('\n');
    const r = extractFormatExpressions(src);
    expect(r.calls).toEqual([
      '(a + (b ? 0 : c.d)).toFixed(1)',
      'p.toFixed(1)',
      'q.v!.toPrecision(3)',
      'Math.min(100, pct).toFixed(1)',
      'big.toLocaleString()',
      'new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(z)',
    ]);
    expect(r.templates).toEqual(['`${p >= 0 ? "+" : ""}${p.toFixed(1)}%`', '`inner ${q.v!.toPrecision(3)}`']);
  });

  it('multisetMinus counts duplicates', () => {
    expect(multisetMinus(['a', 'a', 'b'], ['a'])).toEqual(['a', 'b']);
    expect(multisetMinus(['a'], ['a', 'a'])).toEqual([]);
  });
});

describe('format_calls.pre_port.json (fixture from 33e3277:src/ui/main.ts)', () => {
  it('names its source commit and is non-trivial', () => {
    expect(prePort.source.commit).toMatch(/^33e3277[0-9a-f]{33}$/);
    expect(prePort.source.file).toBe('src/ui/main.ts');
    expect(prePort.calls.length).toBeGreaterThan(40);
    expect(prePort.templates.length).toBeGreaterThan(20);
  });

  const haveBase = commitAvailable(REPO_ROOT, prePort.source.commit);
  it.skipIf(!haveBase && !REQUIRE_HISTORY)(
    `equals a fresh extraction from 33e3277:src/ui/main.ts${haveBase ? '' : ' (SKIPPED: commit 33e3277 not in this clone — shallow checkout)'}`,
    () => {
      const old = execFileSync('git', ['show', `${prePort.source.commit}:src/ui/main.ts`], { cwd: REPO_ROOT, encoding: 'utf8' });
      const r = extractFormatExpressions(old);
      expect(r.calls).toEqual(prePort.calls);
      expect(r.templates).toEqual(prePort.templates);
    },
  );
});

describe('current src/ui/main.ts keeps every pre-port number format', () => {
  for (const k of kinds) {
    it(`every pre-port ${kindOf[k]} expression is still present (multiset)`, () => {
      const missing = multisetMinus(expected[k], current[k]);
      expect(missing, `pre-port ${k} missing from src/ui/main.ts`).toEqual([]);
    });

    it(`every new ${kindOf[k]} expression is listed in format_calls.allowed_additions.json`, () => {
      const extra = multisetMinus(current[k], expected[k]);
      const budget = new Map<string, number>();
      for (const a of allowed.filter((x) => x.kind === kindOf[k])) budget.set(a.expr, (budget.get(a.expr) ?? 0) + (a.count ?? 1));
      const unlisted: string[] = [];
      for (const e of extra) {
        const left = budget.get(e) ?? 0;
        if (left > 0) budget.set(e, left - 1);
        else unlisted.push(e);
      }
      expect(unlisted, `new ${k} in src/ui/main.ts not in allowed_additions.json`).toEqual([]);
    });
  }

  it('an approved rewording changes words only: same expressions, same order', () => {
    expect(multisetMinus(rewordings.map((r) => r.from), prePort.templates)).toEqual([]);
    for (const r of rewordings) {
      expect(placeholders(r.from).length).toBeGreaterThan(0);
      expect(placeholders(r.to)).toEqual(placeholders(r.from));
      expect(r.approved).toMatch(/^author, \d{4}-\d{2}-\d{2}$/);
      expect(r.reason.trim().length).toBeGreaterThan(10);
    }
  });

  it('every allowed addition has a kind, an expression and a reason', () => {
    for (const a of allowed) {
      expect(['call', 'template']).toContain(a.kind);
      expect(a.expr.length).toBeGreaterThan(0);
      expect(a.reason.trim().length).toBeGreaterThan(10);
      if (a.count !== undefined) expect(Number.isInteger(a.count) && a.count > 0).toBe(true);
    }
  });
});

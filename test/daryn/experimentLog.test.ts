/**
 * Run journal and result schema (ARCHITECTURE.md §2): validateAnalysisResult, startRun/finishRun,
 * writeEvidence, hashDataDir, preregCommitOf.
 */
import { describe, it, expect, afterAll } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import {
  REPO_ROOT,
  finishRun,
  hashDataDir,
  preregCommitOf,
  startRun,
  validateAnalysisResult,
  writeEvidence,
  type AnalysisResult,
} from '../../src/validation/experimentLog.js';
import { preregHistoryProblem, REQUIRE_HISTORY } from './gitHistory.js';

const HEX40 = /^[0-9a-f]{40}$/;
const HEX64 = /^[0-9a-f]{64}$/;

const tmpDirs: string[] = [];
const tmp = (prefix: string): string => {
  const d = mkdtempSync(join(tmpdir(), prefix));
  tmpDirs.push(d);
  return d;
};
afterAll(() => {
  for (const d of tmpDirs) rmSync(d, { recursive: true, force: true });
});

function validResult(): AnalysisResult {
  return {
    id: '04_sobol',
    preregCommit: 'a'.repeat(40),
    manifest: {
      gitSha: 'b'.repeat(40),
      dirty: false,
      node: 'v22.0.0',
      os: 'linux 6.0 x64',
      seed: 20261207,
      command: 'npx tsx scripts/sobol_rad.ts',
      startedUtc: '2026-12-05T07:00:00.000Z',
      finishedUtc: '2026-12-05T07:01:00.000Z',
      inputs: { N: 2048 },
      dataSha256: { 'data/pstar/aluminum.ts': 'c'.repeat(64) },
    },
    summary: { H_S_flux: 0.8, topInputH: 'flux', ishigamiCheckPassed: true },
    tables: { rows: [{ input: 'flux', S: 0.8 }] },
  };
}

/** Deep-cloned valid result with one defect applied. */
function broken(mutate: (r: Record<string, any>) => void): unknown {
  const r = structuredClone(validResult()) as Record<string, any>;
  mutate(r);
  return r;
}

describe('validateAnalysisResult', () => {
  it('accepts a valid result, with and without tables and seed', () => {
    expect(validateAnalysisResult(validResult())).toEqual([]);
    expect(validateAnalysisResult(broken((r) => delete r.tables))).toEqual([]);
    expect(validateAnalysisResult(broken((r) => delete r.manifest.seed))).toEqual([]);
  });

  const defects: Array<[string, () => unknown]> = [
    ['not an object (null)', () => null],
    ['not an object (string)', () => 'results'],
    ['id missing', () => broken((r) => delete r.id)],
    ['id without NN_ prefix', () => broken((r) => (r.id = 'sobol'))],
    ['preregCommit short', () => broken((r) => (r.preregCommit = 'abc1234'))],
    ['preregCommit not hex', () => broken((r) => (r.preregCommit = 'z'.repeat(40)))],
    ['manifest missing', () => broken((r) => delete r.manifest)],
    ['manifest.gitSha empty', () => broken((r) => (r.manifest.gitSha = ''))],
    ['manifest.node missing', () => broken((r) => delete r.manifest.node)],
    ['manifest.os missing', () => broken((r) => delete r.manifest.os)],
    ['manifest.command missing', () => broken((r) => delete r.manifest.command)],
    ['manifest.dirty not boolean', () => broken((r) => (r.manifest.dirty = 'no'))],
    ['manifest.seed not an integer', () => broken((r) => (r.manifest.seed = 1.5))],
    ['manifest.inputs missing', () => broken((r) => delete r.manifest.inputs)],
    ['manifest.startedUtc not a date', () => broken((r) => (r.manifest.startedUtc = 'yesterday'))],
    ['manifest.finishedUtc missing', () => broken((r) => delete r.manifest.finishedUtc)],
    ['manifest.dataSha256 empty', () => broken((r) => (r.manifest.dataSha256 = {}))],
    ['manifest.dataSha256 value not SHA-256', () => broken((r) => (r.manifest.dataSha256['data/x.ts'] = 'abc'))],
    ['summary missing', () => broken((r) => delete r.summary)],
    ['summary is an array', () => broken((r) => (r.summary = [1, 2]))],
    ['summary value NaN', () => broken((r) => (r.summary.x = NaN))],
    ['summary value Infinity', () => broken((r) => (r.summary.x = Infinity))],
    ['summary value nested object', () => broken((r) => (r.summary.x = { a: 1 }))],
    ['summary value null', () => broken((r) => (r.summary.x = null))],
    ['tables not an object', () => broken((r) => (r.tables = null))],
    ['tables entry not an array', () => broken((r) => (r.tables.rows = { a: 1 }))],
    ['tables row not an object', () => broken((r) => (r.tables.rows = [3]))],
    ['tables cell NaN', () => broken((r) => (r.tables.rows = [{ a: NaN }]))],
    ['tables cell nested', () => broken((r) => (r.tables.rows = [{ a: [1] }]))],
    ['tables cell boolean', () => broken((r) => (r.tables.rows = [{ a: true }]))],
  ];
  for (const [name, make] of defects) {
    it(`rejects: ${name}`, () => {
      const errors = validateAnalysisResult(make());
      expect(errors.length).toBeGreaterThan(0);
      for (const e of errors) expect(typeof e).toBe('string');
    });
  }
});

describe('startRun / finishRun / writeEvidence', () => {
  it('write manifest.json and results.json into runs/<UTC>_<name>/ and return a valid result', () => {
    const runsDir = tmp('daryn-runs-');
    const inputs = { N: 3, note: 'test' };
    const run = startRun('test_run', inputs, { seed: 42, command: 'vitest experimentLog', runsDir });
    expect(run.name).toBe('test_run');
    expect(relative(runsDir, run.dir)).toMatch(/^\d{8}T\d{6}Z_test_run$/);
    expect(run.manifest.seed).toBe(42);
    expect(run.manifest.command).toBe('vitest experimentLog');
    expect(run.manifest.inputs).toEqual(inputs);
    expect(run.manifest.gitSha).toMatch(HEX40);
    expect(typeof run.manifest.dirty).toBe('boolean');
    expect(run.manifest.node).toBe(process.version);

    const result = finishRun(run, {
      id: '99_test_run',
      preregCommit: 'd'.repeat(40),
      summary: { a: 1, b: 'two', c: true },
      tables: { t: [{ x: 1, y: 'y' }] },
    });
    expect(validateAnalysisResult(result)).toEqual([]);
    expect(Date.parse(result.manifest.finishedUtc)).toBeGreaterThanOrEqual(Date.parse(result.manifest.startedUtc));

    expect(readdirSync(run.dir).sort()).toEqual(['manifest.json', 'results.json']);
    const onDisk = JSON.parse(readFileSync(join(run.dir, 'results.json'), 'utf8'));
    expect(onDisk).toEqual(result);
    expect(JSON.parse(readFileSync(join(run.dir, 'manifest.json'), 'utf8'))).toEqual(result.manifest);
    expect(result.manifest.dataSha256).toEqual(hashDataDir());
  });

  it('finishRun refuses a summary that breaks the schema', () => {
    const run = startRun('bad_run', {}, { runsDir: tmp('daryn-runs-') });
    expect(() => finishRun(run, { id: '99_bad_run', preregCommit: 'e'.repeat(40), summary: { x: NaN } })).toThrow();
  });

  it('writeEvidence copies the result to evidence/daryn/<id>/results.json under the given root', () => {
    const root = tmp('daryn-root-');
    const r = validResult();
    const path = writeEvidence(r, root);
    expect(path).toBe(join(root, 'evidence', 'daryn', '04_sobol', 'results.json'));
    expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual(r);
  });
});

describe('hashDataDir', () => {
  const walk = (d: string): string[] =>
    readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));

  it('covers every file under data/ with its 64-hex SHA-256, keyed by repo-relative POSIX path', () => {
    const h = hashDataDir();
    const files = walk(join(REPO_ROOT, 'data')).map((f) => relative(REPO_ROOT, f).split(sep).join('/'));
    expect(Object.keys(h).sort()).toEqual(files.sort());
    expect(h['data/pstar/aluminum.ts']).toBeDefined();
    expect(h['data/gcr/matthia2013.ts']).toBeDefined();
    for (const [k, v] of Object.entries(h)) {
      expect(k.startsWith('data/')).toBe(true);
      expect(v).toMatch(HEX64);
    }
    const al = createHash('sha256').update(readFileSync(join(REPO_ROOT, 'data', 'pstar', 'aluminum.ts'))).digest('hex');
    expect(h['data/pstar/aluminum.ts']).toBe(al);
  });
});

describe('preregCommitOf', () => {
  it("returns a 40-hex commit hash for '01_pstar_stats'", () => {
    expect(preregCommitOf('01_pstar_stats')).toMatch(HEX40);
  });

  const problem = preregHistoryProblem(REPO_ROOT);
  it.skipIf(problem !== null && !REQUIRE_HISTORY)(
    `returns the commit that ADDED prereg/01_pstar_stats.md${problem ? ` (SKIPPED: ${problem})` : ''}`,
    () => {
      // prereg(01) was committed as 4fb66fc on 2026-12-05 (git log -- prereg/01_pstar_stats.md)
      expect(preregCommitOf('01_pstar_stats')).toBe('4fb66fc9fcb644f07a510d19e98eab35f1a2343f');
    },
  );

  it('throws for an unknown id', () => {
    expect(() => preregCommitOf('99_no_such_prereg')).toThrow();
  });

  it('throws outside a git repository', () => {
    const root = tmp('daryn-nogit-');
    expect(existsSync(join(root, '.git'))).toBe(false);
    expect(() => preregCommitOf('01_pstar_stats', root)).toThrow();
  });
});

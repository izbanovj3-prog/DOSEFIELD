/**
 * Strict flags of the analysis CLIs (round 2, minor 13) and the overwrite guard of
 * scripts/hypotheses.ts (round 2, M3b):
 *   - parseFlags: `--quick`, `--quick=true|false` only; any other value, an unknown flag, a stray
 *     positional argument, a repeated flag or a string flag without a value is an error;
 *   - the CLIs exit 2 on such an error BEFORE any work, so `--quick=yes` can never start the official
 *     run (which writes into evidence/daryn/);
 *   - scripts/hypotheses.ts (official mode, on a throw-away repo through --repo) refuses — exit 1,
 *     nothing written — to replace a confirmed/falsified verdict in an existing hypotheses.json by
 *     «нет данных» (here: a stray untracked file in prereg/), writes with --force, and is not
 *     disturbed by a git-ignored prereg/.DS_Store.
 */
import { describe, it, expect, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from '../../src/validation/experimentLog.js';
import { CliArgError, parseFlags, type FlagSpec } from '../../src/validation/cliArgs.js';
import { cleanupTempDirs, TempRepo } from './tempRepo.js';

afterAll(cleanupTempDirs);

const SPEC: FlagSpec = { out: 'string', quick: 'boolean' };
const errorOf = (argv: string[], spec: FlagSpec = SPEC): string => {
  try {
    parseFlags(argv, spec);
  } catch (e) {
    expect(e).toBeInstanceOf(CliArgError);
    return (e as Error).message;
  }
  throw new Error(`no error for ${JSON.stringify(argv)}`);
};

describe('parseFlags', () => {
  it('accepts --quick, --quick=true, --quick=false, --out <dir>, --out=<dir>, and nothing', () => {
    expect(parseFlags([], SPEC)).toEqual({});
    expect(parseFlags(['--quick'], SPEC)).toEqual({ quick: true });
    expect(parseFlags(['--quick=true'], SPEC)).toEqual({ quick: true });
    expect(parseFlags(['--quick=false'], SPEC)).toEqual({ quick: false });
    expect(parseFlags(['--out', '/tmp/x', '--quick'], SPEC)).toEqual({ out: '/tmp/x', quick: true });
    expect(parseFlags(['--out=/tmp/x=y'], SPEC)).toEqual({ out: '/tmp/x=y' });
  });

  for (const v of ['yes', 'no', '1', '0', 'TRUE', 'True', '']) {
    it(`--quick=${v} → error`, () => {
      expect(errorOf([`--quick=${v}`])).toContain('--quick');
    });
  }

  it('--quick foo → error: foo is a stray argument (a boolean flag takes no separate value)', () => {
    expect(errorOf(['--quick', 'foo'])).toContain('«foo»');
  });

  it('a positional argument → error', () => {
    expect(errorOf(['quick'])).toContain('«quick»');
    expect(errorOf(['-q'])).toContain('«-q»');
    expect(errorOf(['--'])).toContain('«--»');
  });

  it('unknown flags → error naming the flag (typos included)', () => {
    expect(errorOf(['--quik'])).toContain('--quik');
    expect(errorOf(['--Quick'])).toContain('--Quick');
    expect(errorOf(['--toString'])).toContain('--toString');
    expect(errorOf(['--seed=1'])).toContain('--seed');
  });

  it('a string flag without a value → error', () => {
    expect(errorOf(['--out'])).toContain('--out');
    expect(errorOf(['--out='])).toContain('--out');
    expect(errorOf(['--out', '--quick'])).toContain('--out');
  });

  it('a flag given twice → error', () => {
    expect(errorOf(['--quick', '--quick=false'])).toContain('дважды');
  });
});

const tsx = (script: string, args: string[]) =>
  spawnSync('npx', ['tsx', `scripts/${script}`, ...args], { cwd: REPO_ROOT, encoding: 'utf8', timeout: 120_000 });

/** stat of every evidence file a mistyped flag could have overwritten */
function evidenceState(): Record<string, number> {
  const out: Record<string, number> = {};
  const dir = join(REPO_ROOT, 'evidence', 'daryn');
  for (const d of readdirSync(dir)) {
    const f = join(dir, d, 'results.json');
    if (existsSync(f)) out[f] = statSync(f).mtimeMs;
  }
  return out;
}

describe('analysis CLIs refuse a mistyped flag before doing anything (exit 2)', () => {
  const cases: Array<[string, string[]]> = [
    ['ranking_robustness.ts', ['--quick=yes']],
    ['ranking_robustness.ts', ['--quick', 'foo']],
    ['mc_deficit.ts', ['--quick=1']],
    ['sobol_rad.ts', ['--quik']],
    ['repeatability.ts', ['quick']],
    ['perf_bench.ts', ['--quick=no']],
    ['pstar_stats.ts', ['--quick=yes']],
    ['deficit_budget.ts', ['--mc']],
    ['hypotheses.ts', ['--quick=yes']],
    ['hypotheses.ts', ['--worktre']],
    ['validate_benchmark.ts', ['--id=no-such-id-test', '--dry=yes']],
    ['prereg_check.ts', ['--repo']],
    ['runs_list.ts', ['extra']],
    ['w_from_monitor.ts', ['--check-rad=yes']],
  ];
  it.each(cases)('%s %j → exit 2, «Ошибка», nothing written', (script, args) => {
    const before = evidenceState();
    const r = tsx(script, args);
    expect(r.status, r.stdout + r.stderr).toBe(2);
    expect(r.stderr).toContain('Ошибка');
    expect(r.stderr).toContain('Использование');
    expect(evidenceState()).toEqual(before);
    // refused before any work: no run journal entry, nothing written (runs/ is shared with other test files, so checked through the output)
    expect(r.stdout).not.toMatch(/written|Записано|samples/);
  }, 120_000);

  // Critic round 3, minor 4: --quick with --out inside evidence/ would replace an official result
  it.each([
    ['mc_deficit.ts', ['--quick', '--out', 'evidence/daryn/03_mc_deficit']],
    ['ranking_robustness.ts', ['--quick', '--out=evidence/daryn/02_ranking_robustness']],
    ['pstar_stats.ts', ['--quick', '--out', 'evidence']],
  ] as Array<[string, string[]]>)('%s %j → exit 1, nothing written', (script, args) => {
    const before = evidenceState();
    const r = tsx(script, args);
    expect(r.status, r.stdout + r.stderr).toBe(1);
    expect(r.stderr).toContain('--quick пишет только вне evidence/');
    expect(evidenceState()).toEqual(before);
    expect(r.stdout).not.toMatch(/written|Записано|samples/);
  }, 120_000);

  it('scripts/hypotheses.ts --help → exit 0 and documents --force', () => {
    const r = tsx('hypotheses.ts', ['--help']);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('--force');
  }, 120_000);
});

// ---------------------------------------------------------------------------------------------
// scripts/hypotheses.ts overwrite guard on a throw-away repository

type Json = Record<string, any>;
const P1_FILE = 'evidence/daryn/02_ranking_robustness/results.json';
const HYP = 'evidence/daryn/hypotheses.json';

/** The committed official 02 result with all independent-scenario fractions 0.97 (P1 confirmed). */
function p1Confirmed(preregCommit: string, gitSha: string): Json {
  const r = JSON.parse(readFileSync(join(REPO_ROOT, P1_FILE), 'utf8')) as Json;
  const s = r.summary;
  for (const t of [5, 10, 20, 30, 40]) {
    for (const f of ['correlated', 'independent']) s[`preserved_independent_${f}_t${t}`] = 0.97;
    s[`preserved_independent_t${t}`] = 0.97;
  }
  s.minPreservedFraction_independent = 0.97;
  s.p1Holds = true;
  return { ...r, preregCommit, manifest: { ...r.manifest, gitSha, dirty: false } };
}

describe('scripts/hypotheses.ts never silently replaces official verdicts by «нет данных»', () => {
  const verdicts = (dir: string): Record<string, string> =>
    Object.fromEntries((JSON.parse(readFileSync(join(dir, HYP), 'utf8')) as Json[]).map((h) => [h.id, h.verdict]));
  const run = (dir: string, ...extra: string[]) => tsx('hypotheses.ts', ['--repo', dir, ...extra]);

  it('stray prereg file → exit 1 and nothing written; --force writes; an ignored .DS_Store changes nothing', () => {
    const repo = new TempRepo();
    const pc = repo.commit({ '.gitignore': '.DS_Store\n', 'prereg/02_ranking_robustness.md': '# 02\n' }, 'prereg');
    const code = repo.commit({ 'src/analysis.ts': 'export {};\n' }, 'code');
    repo.commit({ [P1_FILE]: JSON.stringify(p1Confirmed(pc, code), null, 1) + '\n' }, 'results');

    // 1. official run on a clean repo: P1 confirmed (the others have no data in this repo)
    const first = run(repo.dir);
    expect(first.status, first.stderr).toBe(0);
    expect(verdicts(repo.dir).P1).toBe('confirmed');
    const json1 = readFileSync(join(repo.dir, HYP), 'utf8');
    const md1 = readFileSync(join(repo.dir, 'evidence/daryn/hypotheses.md'), 'utf8');

    // 2. a git-ignored prereg/.DS_Store: same verdicts, byte-identical JSON (deterministic)
    repo.write({ 'prereg/.DS_Store': 'finder junk\n' });
    const ignored = run(repo.dir);
    expect(ignored.status, ignored.stderr).toBe(0);
    expect(readFileSync(join(repo.dir, HYP), 'utf8')).toBe(json1);
    expect(readFileSync(join(repo.dir, 'evidence/daryn/hypotheses.md'), 'utf8')).toBe(md1);

    // 3. an untracked, not ignored prereg/notes.txt: the prereg check fails, P1 would become no-data → refused
    repo.write({ 'prereg/notes.txt': 'stray\n' });
    const refused = run(repo.dir);
    expect(refused.status).toBe(1);
    expect(refused.stderr).toContain('ОТКАЗ');
    expect(refused.stderr).toContain('П1');
    expect(refused.stderr).toContain('--force');
    expect(readFileSync(join(repo.dir, HYP), 'utf8')).toBe(json1);
    expect(readFileSync(join(repo.dir, 'evidence/daryn/hypotheses.md'), 'utf8')).toBe(md1);

    // 4. --quick and --worktree never write, whatever happens
    expect(run(repo.dir, '--worktree').status).toBe(0);
    expect(readFileSync(join(repo.dir, HYP), 'utf8')).toBe(json1);

    // 5. --force: written, P1 no-data
    const forced = run(repo.dir, '--force');
    expect(forced.status, forced.stderr).toBe(0);
    expect(verdicts(repo.dir).P1).toBe('no-data');

    // 6. stray file removed: no-data → confirmed is allowed without --force
    unlinkSync(join(repo.dir, 'prereg/notes.txt'));
    const back = run(repo.dir);
    expect(back.status, back.stderr).toBe(0);
    expect(readFileSync(join(repo.dir, HYP), 'utf8')).toBe(json1);
  }, 180_000);
});

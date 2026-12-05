/**
 * Pre-registration order check (ARCHITECTURE.md §3) on throw-away git repositories built in a
 * temp dir, plus the real repository. Commit dates are set through GIT_AUTHOR_DATE /
 * GIT_COMMITTER_DATE so the "prereg date later than results" rule can be exercised.
 */
import { describe, it, expect, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { checkPreregistrations } from '../../src/validation/preregistration.js';
import { REPO_ROOT } from '../../src/validation/experimentLog.js';
import { preregHistoryProblem, REQUIRE_HISTORY } from './gitHistory.js';

const ID = '01_demo';
const PREREG = `prereg/${ID}.md`;
const EVID = `evidence/daryn/${ID}`;

const tmpDirs: string[] = [];
afterAll(() => {
  for (const d of tmpDirs) rmSync(d, { recursive: true, force: true });
});

/** Isolated environment: no global/system git config (no signing hooks, no templates). */
const baseEnv = (): NodeJS.ProcessEnv => ({
  ...process.env,
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_GLOBAL: '/dev/null',
});

class TempRepo {
  readonly dir: string;
  private day = 1;

  constructor() {
    this.dir = mkdtempSync(join(tmpdir(), 'daryn-prereg-'));
    tmpDirs.push(this.dir);
    this.git(['init', '-q']);
    this.git(['config', 'user.name', 'Test Author']);
    this.git(['config', 'user.email', 'test@example.invalid']);
    this.git(['config', 'commit.gpgsign', 'false']);
    this.commit({ 'README.md': '# demo\n' }, 'init');
  }

  git(args: string[], env: NodeJS.ProcessEnv = baseEnv()): string {
    return execFileSync('git', args, { cwd: this.dir, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  }

  write(files: Record<string, string | null>): void {
    for (const [p, content] of Object.entries(files)) {
      const abs = join(this.dir, p);
      if (content === null) unlinkSync(abs);
      else {
        mkdirSync(dirname(abs), { recursive: true });
        writeFileSync(abs, content);
      }
    }
  }

  /**
   * Commit `files` (null = delete). Dates advance one day per commit unless `date` is given
   * (ISO, used for both author and committer date). Returns the full commit hash.
   */
  commit(files: Record<string, string | null>, msg: string, date?: string): string {
    this.write(files);
    this.git(['add', '-A']);
    const when = date ?? `2026-11-${String(this.day++).padStart(2, '0')}T12:00:00Z`;
    this.git(['commit', '-q', '-m', msg], { ...baseEnv(), GIT_AUTHOR_DATE: when, GIT_COMMITTER_DATE: when });
    return this.git(['rev-parse', 'HEAD']);
  }

  check() {
    return checkPreregistrations(this.dir);
  }
}

/** A schema-valid results.json for `id`, pointing at `preregCommit`. */
function resultsJson(id: string, preregCommit: string): string {
  return (
    JSON.stringify(
      {
        id,
        preregCommit,
        manifest: {
          gitSha: 'f'.repeat(40),
          dirty: false,
          node: 'v22.0.0',
          os: 'linux test x64',
          seed: 1,
          command: 'test',
          startedUtc: '2026-11-10T00:00:00.000Z',
          finishedUtc: '2026-11-10T00:00:01.000Z',
          inputs: {},
          dataSha256: { 'data/x.ts': '0'.repeat(64) },
        },
        summary: { x: 1 },
      },
      null,
      1,
    ) + '\n'
  );
}

const itemOf = (res: ReturnType<typeof checkPreregistrations>, id: string) => res.items.find((i) => i.id === id);

describe('checkPreregistrations on temporary git repositories', () => {
  it('correct order (prereg → results with the right preregCommit) → ok', () => {
    const repo = new TempRepo();
    const pc = repo.commit({ [PREREG]: '# demo prereg\n' }, 'prereg');
    repo.commit({ 'src/analysis.ts': 'export {};\n' }, 'code');
    const ec = repo.commit({ [`${EVID}/results.json`]: resultsJson(ID, pc), [`${EVID}/RESULTS.md`]: 'ok\n' }, 'results');
    const res = repo.check();
    const item = itemOf(res, ID)!;
    expect(item, 'item for the prereg').toBeDefined();
    expect(item.problems).toEqual([]);
    expect(item.ok).toBe(true);
    expect(item.preregCommit).toBe(pc);
    expect(item.evidenceCommit).toBe(ec);
    expect(item.resultsPreregCommit).toBe(pc);
    expect(res.ok).toBe(true);
  });

  it('prereg without any evidence yet → ok, evidenceCommit null', () => {
    const repo = new TempRepo();
    const pc = repo.commit({ [PREREG]: '# demo prereg\n' }, 'prereg');
    const res = repo.check();
    const item = itemOf(res, ID)!;
    expect(item.ok).toBe(true);
    expect(item.preregCommit).toBe(pc);
    expect(item.evidenceCommit).toBeNull();
    expect(item.resultsPreregCommit).toBeNull();
    expect(res.ok).toBe(true);
  });

  it('evidence committed before the prereg → not ok', () => {
    const repo = new TempRepo();
    repo.commit({ [`${EVID}/RESULTS.md`]: 'numbers first\n' }, 'results first');
    repo.commit({ [PREREG]: '# demo prereg\n' }, 'prereg after');
    const res = repo.check();
    expect(itemOf(res, ID)?.ok).toBe(false);
    expect(itemOf(res, ID)!.problems.length).toBeGreaterThan(0);
    expect(res.ok).toBe(false);
  });

  it('prereg and evidence in the same commit → not ok (must be a strict ancestor)', () => {
    const repo = new TempRepo();
    const c = repo.commit({ [PREREG]: '# demo prereg\n', [`${EVID}/RESULTS.md`]: 'same commit\n' }, 'both');
    const res = repo.check();
    expect(itemOf(res, ID)?.preregCommit).toBe(c);
    expect(itemOf(res, ID)?.ok).toBe(false);
    expect(res.ok).toBe(false);
  });

  it('prereg commit dated later than the results commit → not ok, even if it is an ancestor', () => {
    const repo = new TempRepo();
    repo.commit({ [PREREG]: '# demo prereg\n' }, 'prereg', '2026-11-20T12:00:00Z');
    repo.commit({ [`${EVID}/RESULTS.md`]: 'backdated\n' }, 'results', '2026-11-10T12:00:00Z');
    const res = repo.check();
    expect(itemOf(res, ID)?.ok).toBe(false);
    expect(res.ok).toBe(false);
  });

  it('prereg edited after its creating commit → not ok', () => {
    const repo = new TempRepo();
    repo.commit({ [PREREG]: '# demo prereg\nprediction: < 0.95\n' }, 'prereg');
    repo.commit({ [PREREG]: '# demo prereg\nprediction: < 0.90\n' }, 'edit prereg');
    const res = repo.check();
    expect(itemOf(res, ID)?.ok).toBe(false);
    expect(res.ok).toBe(false);
  });

  it('results.json with a wrong preregCommit → not ok', () => {
    const repo = new TempRepo();
    const other = repo.git(['rev-parse', 'HEAD']); // the init commit — a real commit, but not the prereg's
    const pc = repo.commit({ [PREREG]: '# demo prereg\n' }, 'prereg');
    repo.commit({ [`${EVID}/results.json`]: resultsJson(ID, other) }, 'results');
    const res = repo.check();
    const item = itemOf(res, ID)!;
    expect(item.preregCommit).toBe(pc);
    expect(item.resultsPreregCommit).toBe(other);
    expect(item.ok).toBe(false);
    expect(res.ok).toBe(false);
  });

  it('evidence without any prereg → not ok', () => {
    const repo = new TempRepo();
    repo.commit({ [`${EVID}/results.json`]: resultsJson(ID, 'a'.repeat(40)) }, 'orphan results');
    const res = repo.check();
    const item = itemOf(res, ID);
    expect(item, 'the orphan evidence folder is reported as an item').toBeDefined();
    expect(item!.ok).toBe(false);
    expect(item!.preregCommit).toBeNull();
    expect(res.ok).toBe(false);
  });

  it('uncommitted edit of a committed prereg in the working tree → not ok', () => {
    const repo = new TempRepo();
    repo.commit({ [PREREG]: '# demo prereg\n' }, 'prereg');
    expect(repo.check().ok).toBe(true);
    repo.write({ [PREREG]: '# demo prereg\nquietly changed\n' });
    const res = repo.check();
    expect(itemOf(res, ID)?.ok).toBe(false);
    expect(res.ok).toBe(false);
  });

  it('prereg present only in the working tree (never committed) → not ok', () => {
    const repo = new TempRepo();
    repo.write({ [PREREG]: '# demo prereg, not committed\n' });
    const res = repo.check();
    expect(itemOf(res, ID)?.ok).toBe(false);
    expect(res.ok).toBe(false);
  });

  it('an addendum file is allowed and is not a pre-registration item of its own', () => {
    const repo = new TempRepo();
    const pc = repo.commit({ [PREREG]: '# demo prereg\n' }, 'prereg');
    repo.commit({ [`prereg/${ID}.addendum-1.md`]: '# addendum 1\nreason: clarification\n' }, 'addendum');
    repo.commit({ [`${EVID}/results.json`]: resultsJson(ID, pc) }, 'results');
    const res = repo.check();
    expect(itemOf(res, ID)?.ok).toBe(true);
    expect(res.items.some((i) => i.id.includes('addendum'))).toBe(false);
    expect(res.ok).toBe(true);
  });

  it('an addendum written after the results is still allowed (flagged post hoc, not a failure)', () => {
    const repo = new TempRepo();
    const pc = repo.commit({ [PREREG]: '# demo prereg\n' }, 'prereg');
    repo.commit({ [`${EVID}/results.json`]: resultsJson(ID, pc) }, 'results');
    repo.commit({ [`prereg/${ID}.addendum-1.md`]: '# addendum 1\nreason: typo\n' }, 'addendum after results');
    const res = repo.check();
    expect(itemOf(res, ID)?.ok).toBe(true);
    expect(res.ok).toBe(true);
    // Implementation detail beyond the §3 signature: addenda are listed separately when exposed.
    const addenda = (res as { addenda?: Array<{ id: string; posthoc?: boolean }> }).addenda;
    if (addenda) expect(addenda.find((a) => a.id.includes('addendum-1'))?.posthoc).toBe(true);
  });

  it('an addendum edited after its creation → not ok (rules 1–2 apply to addenda)', () => {
    const repo = new TempRepo();
    repo.commit({ [PREREG]: '# demo prereg\n' }, 'prereg');
    repo.commit({ [`prereg/${ID}.addendum-1.md`]: '# addendum 1\n' }, 'addendum');
    repo.commit({ [`prereg/${ID}.addendum-1.md`]: '# addendum 1, rewritten\n' }, 'edit addendum');
    expect(repo.check().ok).toBe(false);
  });

  it('one bad item makes the whole check fail while the good one stays ok', () => {
    const repo = new TempRepo();
    const pc = repo.commit({ [PREREG]: '# demo prereg\n' }, 'prereg');
    repo.commit({ [`${EVID}/results.json`]: resultsJson(ID, pc) }, 'results');
    repo.commit({ 'evidence/daryn/02_other/RESULTS.md': 'no prereg\n' }, 'orphan');
    const res = repo.check();
    expect(itemOf(res, ID)?.ok).toBe(true);
    expect(itemOf(res, '02_other')?.ok).toBe(false);
    expect(res.ok).toBe(false);
  });
});

describe('checkPreregistrations on this repository', () => {
  const problem = preregHistoryProblem(REPO_ROOT);
  it.skipIf(problem !== null && !REQUIRE_HISTORY)(
    `every pre-registration is in order${problem ? ` (SKIPPED: ${problem})` : ''}`,
    () => {
      const res = checkPreregistrations(REPO_ROOT);
      const bad = res.items.filter((i) => !i.ok).map((i) => `${i.id}: ${i.problems.join('; ')}`);
      expect(bad).toEqual([]);
      expect(res.ok).toBe(true);
      const ids = res.items.map((i) => i.id);
      for (const id of ['01_pstar_stats', '02_ranking_robustness', '03_mc_deficit', '04_sobol', '05_repeatability', '06_deficit_budget', '07_perf_bench', '08_second_measurement'])
        expect(ids).toContain(id);
    },
  );
});

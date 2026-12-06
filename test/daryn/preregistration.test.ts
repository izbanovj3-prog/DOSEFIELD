/**
 * Pre-registration order check (ARCHITECTURE.md §3) on throw-away git repositories built in a
 * temp dir, plus the real repository. Commit dates are set through GIT_AUTHOR_DATE /
 * GIT_COMMITTER_DATE so the "prereg date later than results" rule can be exercised.
 */
import { describe, it, expect, afterAll } from 'vitest';
import { appendFileSync, readFileSync, rmSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { checkPreregistrations } from '../../src/validation/preregistration.js';
import { REPO_ROOT } from '../../src/validation/experimentLog.js';
import { preregHistoryProblem, REQUIRE_HISTORY } from './gitHistory.js';
import { baseEnv, cleanupTempDirs, tempDir, TempRepo } from './tempRepo.js';

const ID = '01_demo';
const PREREG = `prereg/${ID}.md`;
const EVID = `evidence/daryn/${ID}`;

afterAll(cleanupTempDirs);

/**
 * A schema-valid results.json for `id`, pointing at `preregCommit`, made by a run at commit
 * `run.gitSha` (a real commit of the temp repo that already contains the prereg) on a clean tree
 * unless `run.dirty` says otherwise.
 */
function resultsObject(id: string, preregCommit: string, run: { gitSha: string; dirty?: boolean }): Record<string, any> {
  return {
    id,
    preregCommit,
    manifest: {
      gitSha: run.gitSha,
      dirty: run.dirty ?? false,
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
  };
}
const toJson = (o: unknown): string => JSON.stringify(o, null, 1) + '\n';
const resultsJson = (id: string, preregCommit: string, run: { gitSha: string; dirty?: boolean }): string => toJson(resultsObject(id, preregCommit, run));

const itemOf = (res: ReturnType<typeof checkPreregistrations>, id: string) => res.items.find((i) => i.id === id);

describe('checkPreregistrations on temporary git repositories', () => {
  it('correct order (prereg → results with the right preregCommit) → ok', () => {
    const repo = new TempRepo();
    const pc = repo.commit({ [PREREG]: '# demo prereg\n' }, 'prereg');
    const code = repo.commit({ 'src/analysis.ts': 'export {};\n' }, 'code');
    const ec = repo.commit({ [`${EVID}/results.json`]: resultsJson(ID, pc, { gitSha: code }), [`${EVID}/RESULTS.md`]: 'ok\n' }, 'results');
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
    repo.commit({ [`${EVID}/results.json`]: resultsJson(ID, other, { gitSha: pc }) }, 'results');
    const res = repo.check();
    const item = itemOf(res, ID)!;
    expect(item.preregCommit).toBe(pc);
    expect(item.resultsPreregCommit).toBe(other);
    expect(item.ok).toBe(false);
    expect(res.ok).toBe(false);
  });

  it('evidence without any prereg → not ok', () => {
    const repo = new TempRepo();
    const init = repo.git(['rev-parse', 'HEAD']);
    repo.commit({ [`${EVID}/results.json`]: resultsJson(ID, 'a'.repeat(40), { gitSha: init }) }, 'orphan results');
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
    repo.commit({ [`${EVID}/results.json`]: resultsJson(ID, pc, { gitSha: pc }) }, 'results');
    const res = repo.check();
    expect(itemOf(res, ID)?.ok).toBe(true);
    expect(res.items.some((i) => i.id.includes('addendum'))).toBe(false);
    expect(res.ok).toBe(true);
  });

  it('an addendum written after the results is still allowed (flagged post hoc, not a failure)', () => {
    const repo = new TempRepo();
    const pc = repo.commit({ [PREREG]: '# demo prereg\n' }, 'prereg');
    repo.commit({ [`${EVID}/results.json`]: resultsJson(ID, pc, { gitSha: pc }) }, 'results');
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
    repo.commit({ [`${EVID}/results.json`]: resultsJson(ID, pc, { gitSha: pc }) }, 'results');
    repo.commit({ 'evidence/daryn/02_other/RESULTS.md': 'no prereg\n' }, 'orphan');
    const res = repo.check();
    expect(itemOf(res, ID)?.ok).toBe(true);
    expect(itemOf(res, '02_other')?.ok).toBe(false);
    expect(res.ok).toBe(false);
  });
});

const hasProblem = (problems: string[], text: string): boolean => problems.some((p) => p.includes(text));

describe('line endings and worktrees (B1)', () => {
  it('core.autocrlf=true checkout (CRLF on disk) is not an edit; appending text is', () => {
    const repo = new TempRepo();
    const P = 'prereg/02_x.md';
    repo.commit({ [P]: '# prereg 02\nline two\n' }, 'prereg');
    repo.git(['config', 'core.autocrlf', 'true']);
    unlinkSync(join(repo.dir, P));
    repo.git(['checkout', '--', P]);
    expect(readFileSync(join(repo.dir, P), 'utf8')).toContain('\r\n'); // the case under test really happened
    const res = repo.check();
    expect(itemOf(res, '02_x')?.problems).toEqual([]);
    expect(itemOf(res, '02_x')?.ok).toBe(true);
    expect(res.ok).toBe(true);

    appendFileSync(join(repo.dir, P), 'appended\r\n');
    const res2 = repo.check();
    const item = itemOf(res2, '02_x')!;
    expect(item.ok).toBe(false);
    expect(hasProblem(item.problems, 'в рабочем дереве отличается от HEAD')).toBe(true);
    expect(res2.ok).toBe(false);
  });

  it('works inside a `git worktree add` checkout (no shallow/structure error)', () => {
    const repo = new TempRepo();
    const pc = repo.commit({ [PREREG]: '# demo prereg\n' }, 'prereg');
    repo.commit({ [`${EVID}/results.json`]: resultsJson(ID, pc, { gitSha: pc }) }, 'results');
    const wt = tempDir('daryn-wt-');
    rmSync(wt, { recursive: true, force: true }); // git worktree add wants a fresh path
    repo.git(['worktree', 'add', '-q', '-b', 'wt-branch', wt]);
    const res = checkPreregistrations(wt);
    expect(res.problems).toEqual([]);
    expect(res.shallow).toBe(false);
    expect(itemOf(res, ID)?.ok).toBe(true);
    expect(res.ok).toBe(true);
  });
});

describe('pre-registration touched by exactly one commit; no stray files (M2)', () => {
  it('edit then revert (P → Q → P) → not ok, "менялся в 3 коммитах"', () => {
    const repo = new TempRepo();
    repo.commit({ [PREREG]: 'P\n' }, 'prereg');
    repo.commit({ [PREREG]: 'Q\n' }, 'edit');
    repo.commit({ [PREREG]: 'P\n' }, 'revert');
    const item = itemOf(repo.check(), ID)!;
    expect(item.ok).toBe(false);
    expect(hasProblem(item.problems, 'менялся в 3 коммитах')).toBe(true);
  });

  it('the same edit + revert on a side branch merged back → not ok', () => {
    const repo = new TempRepo();
    repo.commit({ [PREREG]: 'P\n' }, 'prereg');
    const main = repo.git(['rev-parse', '--abbrev-ref', 'HEAD']);
    repo.git(['checkout', '-q', '-b', 'side']);
    repo.commit({ [PREREG]: 'Q\n' }, 'edit on side');
    repo.commit({ [PREREG]: 'P\n' }, 'revert on side');
    repo.git(['checkout', '-q', main]);
    repo.commit({ 'notes/other.md': 'unrelated\n' }, 'main moves on');
    const when = '2026-11-28T12:00:00Z';
    repo.git(['merge', '-q', '--no-ff', '-m', 'merge side', 'side'], { ...baseEnv(), GIT_AUTHOR_DATE: when, GIT_COMMITTER_DATE: when });
    expect(readFileSync(join(repo.dir, PREREG), 'utf8')).toBe('P\n'); // HEAD content equals the original
    const item = itemOf(repo.check(), ID)!;
    expect(item.ok).toBe(false);
    expect(hasProblem(item.problems, 'менялся в 3 коммитах')).toBe(true);
  });

  it('an addendum edited once after its creation → not ok', () => {
    const repo = new TempRepo();
    repo.commit({ [PREREG]: 'P\n' }, 'prereg');
    repo.commit({ [`prereg/${ID}.addendum-1.md`]: 'A1\n' }, 'addendum');
    repo.commit({ [`prereg/${ID}.addendum-1.md`]: 'A1 edited\n' }, 'edit addendum');
    const res = repo.check();
    const add = res.addenda.find((a) => a.id === `${ID}.addendum-1`)!;
    expect(add.ok).toBe(false);
    expect(hasProblem(add.problems, 'менялся в 2 коммитах')).toBe(true);
    expect(res.ok).toBe(false);
  });

  for (const [name, committed] of [
    ['02_x.addendum.md', true],
    ['notes.txt', true],
    ['02_x.addendum.md', false],
    ['notes.txt', false],
  ] as const) {
    it(`a stray ${committed ? 'committed' : 'untracked'} prereg/${name} → listed in strayFiles, ok false`, () => {
      const repo = new TempRepo();
      repo.commit({ [PREREG]: 'P\n' }, 'prereg');
      if (committed) repo.commit({ [`prereg/${name}`]: 'stray\n' }, 'stray');
      else repo.write({ [`prereg/${name}`]: 'stray\n' });
      const res = repo.check();
      expect(res.strayFiles).toContain(`prereg/${name}`);
      expect(itemOf(res, ID)?.ok).toBe(true); // the real prereg itself is fine
      expect(res.ok).toBe(false);
    });
  }
});

describe('git-ignored files in prereg/ are not stray; everything git sees still is (round 2, M3a)', () => {
  /** prereg committed together with a .gitignore that ignores .DS_Store, as in this repository */
  function repoWithIgnore(): TempRepo {
    const repo = new TempRepo();
    repo.commit({ '.gitignore': '.DS_Store\n*.log\n', [PREREG]: 'P\n' }, 'prereg');
    return repo;
  }

  it('an ignored, untracked prereg/.DS_Store → not stray, check ok', () => {
    const repo = repoWithIgnore();
    repo.write({ 'prereg/.DS_Store': 'finder junk\n', 'prereg/sub/.DS_Store': 'more junk\n', 'prereg/run.log': 'log\n' });
    const res = repo.check();
    expect(res.strayFiles).toEqual([]);
    expect(itemOf(res, ID)?.ok).toBe(true);
    expect(res.ok).toBe(true);
  });

  it('an ignored file next to a new, untracked, NOT ignored prereg/foo.md → only foo.md is stray', () => {
    const repo = repoWithIgnore();
    repo.write({ 'prereg/.DS_Store': 'junk\n', 'prereg/foo.md': 'draft\n' });
    const res = repo.check();
    expect(res.strayFiles).toEqual(['prereg/foo.md']);
    expect(res.ok).toBe(false);
  });

  it('a .DS_Store force-added to git (tracked) → stray', () => {
    const repo = repoWithIgnore();
    repo.write({ 'prereg/.DS_Store': 'junk\n' });
    repo.git(['add', '-f', 'prereg/.DS_Store']);
    const staged = repo.check();
    expect(staged.strayFiles).toEqual(['prereg/.DS_Store']);
    expect(staged.ok).toBe(false);
    repo.git(['commit', '-q', '-m', 'tracked junk']);
    const committed = repo.check();
    expect(committed.strayFiles).toEqual(['prereg/.DS_Store']);
    expect(committed.ok).toBe(false);
  });

  it('an untracked, not ignored file in a subdirectory of prereg/ → stray (with its path)', () => {
    const repo = repoWithIgnore();
    repo.write({ 'prereg/sub/03_x.md': 'nested\n' });
    const res = repo.check();
    expect(res.strayFiles).toEqual(['prereg/sub/03_x.md']);
    expect(res.ok).toBe(false);
  });

  it('a pre-registration that is untracked but NOT ignored is still an item (and fails: not committed)', () => {
    const repo = repoWithIgnore();
    repo.write({ 'prereg/02_new.md': 'new prereg\n' });
    const res = repo.check();
    expect(res.strayFiles).toEqual([]);
    expect(itemOf(res, '02_new')?.ok).toBe(false);
    expect(res.ok).toBe(false);
  });
});

describe('committed results.json must come from a clean run at a commit after the prereg (M3)', () => {
  /** prereg → code → results with the given results object; returns the check of the item. */
  function withResults(make: (pc: string, code: string, init: string) => unknown) {
    const repo = new TempRepo();
    const init = repo.git(['rev-parse', 'HEAD']);
    const pc = repo.commit({ [PREREG]: '# demo prereg\n' }, 'prereg');
    const code = repo.commit({ 'src/analysis.ts': 'export {};\n' }, 'code');
    repo.commit({ [`${EVID}/results.json`]: toJson(make(pc, code, init)) }, 'results');
    return itemOf(repo.check(), ID)!;
  }

  it('control: a clean run at a commit after the prereg → ok', () => {
    expect(withResults((pc, code) => resultsObject(ID, pc, { gitSha: code })).ok).toBe(true);
  });

  it('manifest.dirty: true → not ok', () => {
    const item = withResults((pc, code) => resultsObject(ID, pc, { gitSha: code, dirty: true }));
    expect(item.ok).toBe(false);
    expect(hasProblem(item.problems, 'manifest.dirty')).toBe(true);
  });

  it('manifest.gitSha = a commit older than the prereg → not ok', () => {
    const item = withResults((pc, _code, init) => resultsObject(ID, pc, { gitSha: init }));
    expect(item.ok).toBe(false);
    expect(hasProblem(item.problems, 'не является предком коммита, на котором сделан прогон')).toBe(true);
  });

  it("manifest.gitSha = 'b'.repeat(40) (not in the repository) → not ok", () => {
    const item = withResults((pc) => resultsObject(ID, pc, { gitSha: 'b'.repeat(40) }));
    expect(item.ok).toBe(false);
    expect(hasProblem(item.problems, 'отсутствует в истории')).toBe(true);
  });

  it('no manifest → not ok', () => {
    const item = withResults((pc, code) => {
      const r = resultsObject(ID, pc, { gitSha: code });
      delete r.manifest;
      return r;
    });
    expect(item.ok).toBe(false);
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

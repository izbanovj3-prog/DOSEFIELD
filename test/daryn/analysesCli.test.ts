/**
 * Output rules of the analysis CLIs (ARCHITECTURE.md §6; Critic findings on --out / --quick / --mc):
 *   - `--out` takes a directory; a path ending in .json is refused (exit 1, «--out ожидает папку»);
 *   - `--quick` without `--out` writes under runs/, never into evidence/daryn/;
 *   - scripts/deficit_budget.ts refuses a quick 03 result given with `--mc`, and marks a run on a
 *     non-quick `--mc` file as not official (official = false, mcSource = 'flag').
 * One cheap CLI (scripts/pstar_stats.ts, ≈0.5 s) stands for the shared argument handling. Every
 * runs/ entry these runs create is removed afterwards.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from '../../src/validation/experimentLog.js';
import { cleanupTempDirs, tempDir } from './tempRepo.js';

const RUNS = join(REPO_ROOT, 'runs');
const OURS = /_(01_pstar_stats|06_deficit_budget)(_quick)?$/;
let runsExisted = false;
let runsBefore = new Set<string>();

beforeAll(() => {
  runsExisted = existsSync(RUNS);
  runsBefore = new Set(runsExisted ? readdirSync(RUNS) : []);
});
afterAll(() => {
  if (existsSync(RUNS)) {
    for (const n of readdirSync(RUNS)) if (!runsBefore.has(n) && OURS.test(n)) rmSync(join(RUNS, n), { recursive: true, force: true });
    if (!runsExisted && readdirSync(RUNS).length === 0) rmSync(RUNS, { recursive: true, force: true });
  }
  cleanupTempDirs();
});

const tsx = (script: string, args: string[]) =>
  spawnSync('npx', ['tsx', `scripts/${script}`, ...args], { cwd: REPO_ROOT, encoding: 'utf8', timeout: 60_000 });

describe('scripts/pstar_stats.ts output location', () => {
  it('--out x.json → exit 1 with «--out ожидает папку»', () => {
    const r = tsx('pstar_stats.ts', ['--out', join(tempDir('daryn-cli-'), 'x.json')]);
    expect(r.status).toBe(1);
    expect(r.stderr + r.stdout).toContain('--out ожидает папку');
  }, 60_000);

  it('--quick without --out writes under runs/, not into evidence/daryn/', () => {
    const evidenceFile = join(REPO_ROOT, 'evidence', 'daryn', '01_pstar_stats', 'results.json');
    const before = existsSync(evidenceFile) ? { text: readFileSync(evidenceFile, 'utf8'), mtime: statSync(evidenceFile).mtimeMs } : null;
    const r = tsx('pstar_stats.ts', ['--quick']);
    expect(r.status, r.stderr).toBe(0);
    const created = readdirSync(RUNS).filter((n) => !runsBefore.has(n) && /_01_pstar_stats_quick$/.test(n));
    expect(created).toHaveLength(1);
    expect(existsSync(join(RUNS, created[0]!, 'results.json'))).toBe(true);
    if (before) {
      expect(readFileSync(evidenceFile, 'utf8')).toBe(before.text);
      expect(statSync(evidenceFile).mtimeMs).toBe(before.mtime);
    } else expect(existsSync(evidenceFile)).toBe(false);
  }, 60_000);
});

const MC_COMMITTED = join(REPO_ROOT, 'evidence', 'daryn', '03_mc_deficit', 'results.json');

describe.skipIf(!existsSync(MC_COMMITTED))('scripts/deficit_budget.ts --mc', () => {
  const dir = tempDir('daryn-cli-');
  const mc = JSON.parse(readFileSync(MC_COMMITTED, 'utf8')) as { summary: Record<string, unknown> };

  it('a quick 03 file → refused (exit 1)', () => {
    const quick = join(dir, 'mc_quick.json');
    writeFileSync(quick, JSON.stringify({ ...mc, summary: { ...mc.summary, quick: true } }));
    const out = join(dir, 'out_quick');
    const r = tsx('deficit_budget.ts', ['--mc', quick, '--out', out]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('быстрый прогон');
    expect(existsSync(join(out, 'results.json'))).toBe(false);
  }, 60_000);

  it('a non-quick copy → written, but marked official = false, mcSource = "flag"', () => {
    const copy = join(dir, 'mc_copy.json');
    writeFileSync(copy, JSON.stringify(mc));
    const out = join(dir, 'out_flag');
    const r = tsx('deficit_budget.ts', ['--mc', copy, '--out', out]);
    expect(r.status, r.stderr).toBe(0);
    const res = JSON.parse(readFileSync(join(out, 'results.json'), 'utf8')) as { summary: Record<string, unknown> };
    expect(res.summary.official).toBe(false);
    expect(res.summary.mcSource).toBe('flag');
  }, 60_000);
});

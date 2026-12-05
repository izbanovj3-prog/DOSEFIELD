/**
 * Throw-away git repositories for tests (pre-registration order, verdict gates). Commit dates are
 * set through GIT_AUTHOR_DATE / GIT_COMMITTER_DATE; global and system git config are ignored so a
 * developer's signing hooks or templates cannot interfere. Call `cleanupTempDirs()` in afterAll.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { checkPreregistrations } from '../../src/validation/preregistration.js';

const tmpDirs: string[] = [];

/** A fresh temp dir, removed by cleanupTempDirs(). */
export function tempDir(prefix: string): string {
  const d = mkdtempSync(join(tmpdir(), prefix));
  tmpDirs.push(d);
  return d;
}

export function cleanupTempDirs(): void {
  for (const d of tmpDirs.splice(0)) rmSync(d, { recursive: true, force: true });
}

/** Isolated environment: no global/system git config (no signing hooks, no templates). */
export const baseEnv = (): NodeJS.ProcessEnv => ({
  ...process.env,
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_GLOBAL: '/dev/null',
});

export class TempRepo {
  readonly dir: string;
  private day = 1;

  constructor() {
    this.dir = tempDir('daryn-prereg-');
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

/**
 * Git-history helpers for tests that need real commits of this repository.
 *
 * CI checks out with fetch-depth 1, and `npm test` runs before the workflow's
 * `git fetch --unshallow` step. Tests that read old commits therefore skip (with a reason) when
 * the commits they need are missing or are shallow-boundary commits. The workflow re-runs
 * test/daryn and test/ui after unshallowing with DARYN_REQUIRE_HISTORY=1, which turns every such
 * skip into a hard failure.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';

export const REQUIRE_HISTORY = process.env.DARYN_REQUIRE_HISTORY === '1';

function git(args: string[], cwd: string): string | null {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

/** Commits at the shallow boundary (their parents are missing); empty for a full clone. */
export function shallowBoundary(repoRoot: string): Set<string> {
  const p = git(['rev-parse', '--git-path', 'shallow'], repoRoot);
  if (!p) return new Set();
  const abs = isAbsolute(p) ? p : join(repoRoot, p);
  if (!existsSync(abs)) return new Set();
  return new Set(readFileSync(abs, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean));
}

/** True when `rev` names a commit present in the object store. */
export function commitAvailable(repoRoot: string, rev: string): boolean {
  return git(['cat-file', '-e', `${rev}^{commit}`], repoRoot) !== null;
}

/**
 * Null when every prereg/*.md of the repository was added by a commit that is present and not a
 * shallow-boundary commit (so "the commit that created the file" is meaningful); otherwise a
 * human-readable reason. With `only` (a file name in prereg/) just that file is looked at.
 */
export function preregHistoryProblem(repoRoot: string, only?: string): string | null {
  const boundary = shallowBoundary(repoRoot);
  const dir = join(repoRoot, 'prereg');
  if (!existsSync(dir)) return null;
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.md') && (only === undefined || n === only))) {
    const out = git(['log', '--diff-filter=A', '--format=%H', '--', `prereg/${f}`], repoRoot);
    const sha = out?.split('\n').filter(Boolean).pop();
    if (!sha) return `prereg/${f}: no commit adds it in the available history`;
    if (boundary.has(sha)) return `prereg/${f}: its creating commit ${sha.slice(0, 7)} is a shallow-clone boundary (run git fetch --unshallow)`;
  }
  return null;
}

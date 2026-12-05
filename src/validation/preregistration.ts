/**
 * Pre-registration order check (ARCHITECTURE.md §3).
 *
 * For every prereg/NN_<name>.md (and every committed evidence/daryn/NN_<name>/) the git history
 * must show: the pre-registration was committed, never edited afterwards, and created strictly
 * before the first commit of its results; a committed results.json must name the commit that
 * created its pre-registration. Addenda (prereg/NN_<name>.addendum-<k>.md) are checked for rules
 * 1–2 and flagged as post-hoc when created after the first results commit.
 *
 * Works on any repository root (tests run it on throw-away repos). Needs the history down to the
 * pre-registration commits: in a shallow clone, a pre-registration or results commit that sits on
 * the shallow boundary makes the item fail (its "first adding commit" is meaningless there).
 * Problem texts are user-facing and therefore in Russian.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface PreregCheckItem {
  id: string;
  preregCommit: string | null;
  evidenceCommit: string | null;
  resultsPreregCommit: string | null;
  ok: boolean;
  problems: string[];
}

export interface AddendumCheckItem {
  /** file name without .md, e.g. "02_ranking_robustness.addendum-1" */
  id: string;
  /** base pre-registration id, e.g. "02_ranking_robustness" */
  baseId: string;
  commit: string | null;
  /** created after the first commit of the base analysis' results */
  posthoc: boolean;
  ok: boolean;
  problems: string[];
}

export interface PreregCheckResult {
  ok: boolean;
  items: PreregCheckItem[];
  addenda: AddendumCheckItem[];
  /** repository-level problems (not a git repo, shallow history, no HEAD) */
  problems: string[];
  /** the clone is shallow; items fail only if a commit they rely on is a boundary commit */
  shallow: boolean;
}

const PREREG_RE = /^(\d{2}_[A-Za-z0-9_-]+)\.md$/;
const ADDENDUM_RE = /^(\d{2}_[A-Za-z0-9_-]+)\.addendum-(\d+)\.md$/;
const EVIDENCE_RE = /^evidence\/daryn\/(\d{2}_[^/]+)\//;

function gitText(repoRoot: string, args: string[]): string {
  return execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 256 * 1024 * 1024 }).trim();
}

function gitBuf(repoRoot: string, args: string[]): Buffer | null {
  try {
    return execFileSync('git', args, { cwd: repoRoot, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 256 * 1024 * 1024 });
  } catch {
    return null;
  }
}

function gitOk(repoRoot: string, args: string[]): boolean {
  try {
    execFileSync('git', args, { cwd: repoRoot, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** Oldest commit that added `path` (a file, or anything under a directory); null if none. */
function firstAddingCommit(repoRoot: string, path: string): string | null {
  let out = '';
  try {
    out = gitText(repoRoot, ['log', '--diff-filter=A', '--format=%H', '--', path]);
  } catch {
    return null;
  }
  const shas = out.split('\n').filter((s) => /^[0-9a-f]{40}$/.test(s));
  return shas.length ? shas[shas.length - 1]! : null;
}

function commitTime(repoRoot: string, sha: string): number {
  return Number(gitText(repoRoot, ['show', '-s', '--format=%ct', sha]));
}

/** `a` is a strict ancestor of `b`. */
function isStrictAncestor(repoRoot: string, a: string, b: string): boolean {
  return a !== b && gitOk(repoRoot, ['merge-base', '--is-ancestor', a, b]);
}

/** Rules 1–2 for one prereg-like file; returns the creating commit and pushes problems. */
function checkFileFrozen(repoRoot: string, relPath: string, problems: string[]): string | null {
  const head = gitBuf(repoRoot, ['show', `HEAD:${relPath}`]);
  const creating = firstAddingCommit(repoRoot, relPath);
  const abs = join(repoRoot, relPath);
  if (head === null) {
    problems.push(`${relPath} не закоммичен (нет в HEAD)`);
    return creating;
  }
  if (!existsSync(abs)) problems.push(`${relPath} удалён из рабочего дерева`);
  else if (!readFileSync(abs).equals(head)) problems.push(`${relPath} в рабочем дереве отличается от HEAD (незакоммиченная правка)`);
  if (creating === null) {
    problems.push(`не найден коммит, создавший ${relPath}`);
    return null;
  }
  const original = gitBuf(repoRoot, ['show', `${creating}:${relPath}`]);
  if (original === null || !original.equals(head)) {
    problems.push(`${relPath} изменён после создавшего коммита ${creating.slice(0, 7)} (поправки — только аддендумом)`);
  }
  return creating;
}

function listDirNames(dir: string): string[] {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}

export function checkPreregistrations(repoRoot: string): PreregCheckResult {
  const res: PreregCheckResult = { ok: false, items: [], addenda: [], problems: [], shallow: false };
  if (!gitOk(repoRoot, ['rev-parse', '--git-dir'])) {
    res.problems.push(`${repoRoot} — не git-репозиторий`);
    return res;
  }
  if (!gitOk(repoRoot, ['rev-parse', '--verify', 'HEAD'])) {
    res.problems.push('в репозитории нет ни одного коммита (HEAD)');
    return res;
  }
  try {
    res.shallow = gitText(repoRoot, ['rev-parse', '--is-shallow-repository']) === 'true';
  } catch {
    res.shallow = false;
  }
  // In a shallow clone a boundary commit appears to ADD every file it contains, so "the first commit
  // that added X" is only trustworthy when it is not a boundary commit. Commits above the boundary
  // keep their real parents, so ancestry and dates between them stay exact.
  const boundary = new Set<string>();
  if (res.shallow) {
    try {
      const p = gitText(repoRoot, ['rev-parse', '--git-path', 'shallow']);
      for (const s of readFileSync(join(repoRoot, p), 'utf8').split('\n')) if (/^[0-9a-f]{40}$/.test(s.trim())) boundary.add(s.trim());
    } catch {
      res.problems.push('история git неполная (shallow clone), и её граница не читается: выполните `git fetch --unshallow`');
      return res;
    }
  }
  const shallowProblem = (sha: string | null, what: string, problems: string[]): void => {
    if (sha && boundary.has(sha)) {
      problems.push(`${what} ${sha.slice(0, 7)} — граница неполной истории (shallow clone); выполните \`git fetch --unshallow\``);
    }
  };

  // Ids: prereg files in HEAD or in the working tree, plus committed evidence directories.
  const headPrereg = gitText(repoRoot, ['ls-tree', '--name-only', 'HEAD', 'prereg/'])
    .split('\n').filter(Boolean).map((p) => p.replace(/^prereg\//, ''));
  const preregNames = new Set([...headPrereg, ...listDirNames(join(repoRoot, 'prereg'))]);
  const headEvidence = gitText(repoRoot, ['ls-tree', '-r', '--name-only', 'HEAD', '--', 'evidence/daryn/']).split('\n').filter(Boolean);
  const evidenceIds = new Set<string>();
  for (const p of headEvidence) {
    const m = EVIDENCE_RE.exec(p);
    if (m) evidenceIds.add(m[1]!);
  }
  const ids = new Set<string>(evidenceIds);
  const addendumNames: string[] = [];
  for (const name of preregNames) {
    const m = PREREG_RE.exec(name);
    if (m) ids.add(m[1]!);
    else if (ADDENDUM_RE.test(name)) addendumNames.push(name);
  }

  const evidenceCommitOf = new Map<string, string | null>();
  for (const id of [...ids].sort()) {
    const problems: string[] = [];
    const preregPath = `prereg/${id}.md`;
    const inHead = headPrereg.includes(`${id}.md`);
    const inTree = existsSync(join(repoRoot, preregPath));
    let preregCommit: string | null = null;
    if (inHead || inTree) preregCommit = checkFileFrozen(repoRoot, preregPath, problems);
    if (!inHead) preregCommit = null;

    const evidenceCommit = firstAddingCommit(repoRoot, `evidence/daryn/${id}`);
    evidenceCommitOf.set(id, evidenceCommit);
    shallowProblem(preregCommit, 'коммит пререга', problems);
    shallowProblem(evidenceCommit, 'первый коммит результатов', problems);
    if (evidenceIds.has(id) && !inHead) problems.push(`есть закоммиченные результаты evidence/daryn/${id}/, но нет пререга ${preregPath}`);

    if (preregCommit && evidenceCommit) {
      if (!isStrictAncestor(repoRoot, preregCommit, evidenceCommit)) {
        problems.push(`коммит пререга ${preregCommit.slice(0, 7)} не является строгим предком первого коммита результатов ${evidenceCommit.slice(0, 7)}`);
      }
      if (commitTime(repoRoot, preregCommit) > commitTime(repoRoot, evidenceCommit)) {
        problems.push(`дата коммита пререга ${preregCommit.slice(0, 7)} позже даты первого коммита результатов ${evidenceCommit.slice(0, 7)}`);
      }
    }

    let resultsPreregCommit: string | null = null;
    const resultsBuf = gitBuf(repoRoot, ['show', `HEAD:evidence/daryn/${id}/results.json`]);
    if (resultsBuf !== null) {
      try {
        const parsed = JSON.parse(resultsBuf.toString('utf8')) as { preregCommit?: unknown };
        resultsPreregCommit = typeof parsed.preregCommit === 'string' ? parsed.preregCommit : null;
      } catch {
        problems.push(`evidence/daryn/${id}/results.json в HEAD — не JSON`);
      }
      if (resultsPreregCommit === null) problems.push(`в evidence/daryn/${id}/results.json нет поля preregCommit`);
      else if (resultsPreregCommit !== preregCommit) {
        problems.push(`preregCommit в results.json (${resultsPreregCommit.slice(0, 7)}) не равен коммиту, создавшему пререг (${preregCommit ? preregCommit.slice(0, 7) : 'нет'})`);
      }
    }

    res.items.push({ id, preregCommit, evidenceCommit, resultsPreregCommit, ok: problems.length === 0, problems });
  }

  for (const name of addendumNames.sort()) {
    const m = ADDENDUM_RE.exec(name)!;
    const baseId = m[1]!;
    const problems: string[] = [];
    const relPath = `prereg/${name}`;
    const inHead = headPrereg.includes(name);
    let commit = checkFileFrozen(repoRoot, relPath, problems);
    if (!inHead) commit = null;
    shallowProblem(commit, 'коммит аддендума', problems);
    if (!ids.has(baseId) || !headPrereg.includes(`${baseId}.md`)) problems.push(`аддендум к несуществующему пререгу prereg/${baseId}.md`);
    let posthoc = false;
    const ev = evidenceCommitOf.get(baseId) ?? firstAddingCommit(repoRoot, `evidence/daryn/${baseId}`);
    if (commit && ev) {
      posthoc = !isStrictAncestor(repoRoot, commit, ev) || commitTime(repoRoot, commit) > commitTime(repoRoot, ev);
    }
    res.addenda.push({ id: name.replace(/\.md$/, ''), baseId, commit, posthoc, ok: problems.length === 0, problems });
  }

  res.ok = res.problems.length === 0 && res.items.every((i) => i.ok) && res.addenda.every((a) => a.ok);
  return res;
}

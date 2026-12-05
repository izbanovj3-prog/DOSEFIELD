/**
 * Run journal for the Daryn evidence package (ARCHITECTURE.md §2).
 *
 *   const run = startRun('04_sobol', inputs, { seed, command });
 *   const result = finishRun(run, { id: '04_sobol', preregCommit, summary, tables });
 *   writeEvidence(result);   // → evidence/daryn/04_sobol/results.json
 *
 * Every run gets runs/<UTC>_<name>/{manifest,results}.json (runs/ is git-ignored); the final
 * copy lives under evidence/daryn/. The manifest records the commit, whether tracked files were
 * modified, the runtime, the seed, the inputs and the SHA-256 of every file under data/, so a
 * result can be traced to exactly the code and data that produced it. Changes no number.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { platform, release, arch } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Decimal comma and a true minus sign, for Russian prose (RESULTS.md, verdict texts). */
export function ru(x: number, digits: number): string {
  return x.toFixed(digits).replace('.', ',').replace(/^-/, '−');
}

export interface RunManifest {
  gitSha: string;
  dirty: boolean;
  node: string;
  os: string;
  seed?: number;
  command: string;
  startedUtc: string;
  finishedUtc: string;
  inputs: Record<string, unknown>;
  dataSha256: Record<string, string>;
}

export type SummaryValue = number | string | boolean;

export interface AnalysisResult {
  id: string;
  preregCommit: string;
  manifest: RunManifest;
  summary: Record<string, SummaryValue>;
  tables?: Record<string, Array<Record<string, number | string>>>;
}

export interface Run {
  name: string;
  dir: string;
  manifest: Omit<RunManifest, 'finishedUtc'>;
}

function git(args: string[], cwd: string): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

function gitState(repoRoot: string): { sha: string; dirty: boolean } {
  try {
    const sha = git(['rev-parse', 'HEAD'], repoRoot);
    // Modified OR untracked files count (new, uncommitted analysis code makes a run dirty);
    // outputs under evidence/ are excluded, since a run writes there itself.
    const status = execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const dirty = status
      .split('\n')
      .filter((l) => l.length > 3 && !l.slice(3).startsWith('evidence/'))
      .length > 0;
    return { sha, dirty };
  } catch {
    return { sha: 'unknown', dirty: true };
  }
}

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...listFiles(p));
    else out.push(p);
  }
  return out;
}

/** SHA-256 of every file under <repoRoot>/data, keyed by repo-relative POSIX path. */
export function hashDataDir(repoRoot: string = REPO_ROOT): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of listFiles(join(repoRoot, 'data'))) {
    out[relative(repoRoot, f).split(sep).join('/')] = createHash('sha256').update(readFileSync(f)).digest('hex');
  }
  return out;
}

const utcStamp = (d: Date): string => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

export function startRun(
  name: string,
  inputs: Record<string, unknown>,
  opts: { seed?: number; command?: string; runsDir?: string; repoRoot?: string } = {},
): Run {
  const repoRoot = opts.repoRoot ?? REPO_ROOT;
  const started = new Date();
  const dir = join(opts.runsDir ?? join(repoRoot, 'runs'), `${utcStamp(started)}_${name}`);
  mkdirSync(dir, { recursive: true });
  const { sha, dirty } = gitState(repoRoot);
  const manifest: Omit<RunManifest, 'finishedUtc'> = {
    gitSha: sha,
    dirty,
    node: process.version,
    os: `${platform()} ${release()} ${arch()}`,
    ...(opts.seed !== undefined ? { seed: opts.seed } : {}),
    command: opts.command ?? process.argv.slice(1).map((a) => relative(repoRoot, a) || a).join(' '),
    startedUtc: started.toISOString(),
    inputs,
    dataSha256: hashDataDir(repoRoot),
  };
  return { name, dir, manifest };
}

export function finishRun(
  run: Run,
  outputs: { id: string; preregCommit: string; summary: AnalysisResult['summary']; tables?: AnalysisResult['tables'] },
): AnalysisResult {
  const manifest: RunManifest = { ...run.manifest, finishedUtc: new Date().toISOString() };
  const result: AnalysisResult = {
    id: outputs.id,
    preregCommit: outputs.preregCommit,
    manifest,
    summary: outputs.summary,
    ...(outputs.tables ? { tables: outputs.tables } : {}),
  };
  const errors = validateAnalysisResult(result);
  if (errors.length) throw new Error(`invalid AnalysisResult:\n  ${errors.join('\n  ')}`);
  writeFileSync(join(run.dir, 'manifest.json'), JSON.stringify(manifest, null, 1));
  writeFileSync(join(run.dir, 'results.json'), JSON.stringify(result, null, 1));
  return result;
}

/** Copy a result to evidence/daryn/<id>/results.json (or to `outPath`); returns the path written. */
export function writeEvidence(result: AnalysisResult, repoRoot: string = REPO_ROOT, outPath?: string): string {
  const target = outPath ?? join(repoRoot, 'evidence', 'daryn', result.id, 'results.json');
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, JSON.stringify(result, null, 1) + '\n');
  return target;
}

/** Full hash of the commit that ADDED prereg/<id>.md. Throws if the file is not committed. */
export function preregCommitOf(id: string, repoRoot: string = REPO_ROOT): string {
  let sha = '';
  try {
    sha = git(['log', '--diff-filter=A', '--format=%H', '--', `prereg/${id}.md`], repoRoot).split('\n').filter(Boolean).pop() ?? '';
  } catch {
    sha = '';
  }
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error(`prereg/${id}.md is not committed — commit the pre-registration before running the analysis`);
  return sha;
}

const isFlat = (v: unknown): boolean =>
  (typeof v === 'number' && Number.isFinite(v)) || typeof v === 'string' || typeof v === 'boolean';

/** Schema check for an AnalysisResult (ARCHITECTURE.md §2). Returns [] when valid. */
export function validateAnalysisResult(x: unknown): string[] {
  const e: string[] = [];
  if (typeof x !== 'object' || x === null) return ['not an object'];
  const r = x as Record<string, unknown>;
  if (typeof r.id !== 'string' || !/^\d{2}_[a-z0-9_]+$/.test(r.id)) e.push('id must look like "NN_name"');
  if (typeof r.preregCommit !== 'string' || !/^[0-9a-f]{40}$/.test(r.preregCommit)) e.push('preregCommit must be a 40-hex commit hash');
  const m = r.manifest as Record<string, unknown> | undefined;
  if (typeof m !== 'object' || m === null) e.push('manifest missing');
  else {
    for (const k of ['gitSha', 'node', 'os', 'command', 'startedUtc', 'finishedUtc'] as const)
      if (typeof m[k] !== 'string' || (m[k] as string).length === 0) e.push(`manifest.${k} must be a non-empty string`);
    if (typeof m.dirty !== 'boolean') e.push('manifest.dirty must be boolean');
    if (m.seed !== undefined && !(typeof m.seed === 'number' && Number.isInteger(m.seed))) e.push('manifest.seed must be an integer');
    if (typeof m.inputs !== 'object' || m.inputs === null) e.push('manifest.inputs must be an object');
    const d = m.dataSha256 as Record<string, unknown> | undefined;
    if (typeof d !== 'object' || d === null || Object.keys(d).length === 0) e.push('manifest.dataSha256 must list the data files');
    else for (const [k, v] of Object.entries(d)) if (typeof v !== 'string' || !/^[0-9a-f]{64}$/.test(v)) e.push(`manifest.dataSha256["${k}"] is not a SHA-256`);
    for (const k of ['startedUtc', 'finishedUtc'] as const)
      if (typeof m[k] === 'string' && Number.isNaN(Date.parse(m[k] as string))) e.push(`manifest.${k} is not an ISO date`);
  }
  const s = r.summary as Record<string, unknown> | undefined;
  if (typeof s !== 'object' || s === null || Array.isArray(s)) e.push('summary must be an object');
  else for (const [k, v] of Object.entries(s)) if (!isFlat(v)) e.push(`summary.${k} must be a finite number, string or boolean`);
  if (r.tables !== undefined) {
    const t = r.tables as Record<string, unknown>;
    if (typeof t !== 'object' || t === null) e.push('tables must be an object');
    else
      for (const [name, rows] of Object.entries(t)) {
        if (!Array.isArray(rows)) { e.push(`tables.${name} must be an array`); continue; }
        rows.forEach((row, i) => {
          if (typeof row !== 'object' || row === null) e.push(`tables.${name}[${i}] must be an object`);
          else for (const [k, v] of Object.entries(row)) if (!(typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v)))) e.push(`tables.${name}[${i}].${k} must be a finite number or string`);
        });
      }
  }
  return e;
}

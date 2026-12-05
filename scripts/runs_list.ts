/**
 * Table of the run journal runs/<UTC>_<name>/manifest.json (ARCHITECTURE.md §2).
 *
 *   npx tsx scripts/runs_list.ts [--runs <dir>]      (npm run runs:list)
 *
 * A run directory without manifest.json (still running or interrupted) is listed as unfinished.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { REPO_ROOT } from '../src/validation/experimentLog.js';

function argValue(name: string): string | undefined {
  const pre = process.argv.find((a) => a.startsWith(`${name}=`));
  if (pre) return pre.slice(name.length + 1);
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const runsDir = resolve(argValue('--runs') ?? join(REPO_ROOT, 'runs'));
const dirs = existsSync(runsDir) ? readdirSync(runsDir).filter((n) => statSync(join(runsDir, n)).isDirectory()).sort() : [];
if (dirs.length === 0) {
  console.log(`журнал пуст (${runsDir})`);
  process.exit(0);
}

const STAMP = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z_(.+)$/;
const rows = dirs.map((d) => {
  const m = STAMP.exec(d);
  const name = m ? m[7]! : d;
  let utc = m ? `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:${m[6]}` : '?';
  const mf = join(runsDir, d, 'manifest.json');
  if (!existsSync(mf)) return [utc, name, '—', '—', '—', 'не завершён'];
  try {
    const j = JSON.parse(readFileSync(mf, 'utf8')) as { startedUtc?: string; seed?: number; gitSha?: string; dirty?: boolean; finishedUtc?: string };
    if (j.startedUtc) utc = j.startedUtc.replace('T', ' ').replace(/\.\d+Z$|Z$/, '');
    return [utc, name, j.seed !== undefined ? String(j.seed) : '—', (j.gitSha ?? '?').slice(0, 7), j.dirty === undefined ? '?' : j.dirty ? 'да' : 'нет', j.finishedUtc ? 'да' : 'нет'];
  } catch {
    return [utc, name, '?', '?', '?', 'manifest.json повреждён'];
  }
});

const head = ['UTC', 'имя', 'seed', 'gitSha', 'dirty', 'завершён'];
const len = (s: string): number => [...s].length;
const widths = head.map((h, k) => Math.max(len(h), ...rows.map((r) => len(r[k]!))));
const line = (cells: string[]): string => cells.map((c, k) => c + ' '.repeat(widths[k]! - len(c))).join('  ').trimEnd();
console.log(line(head));
console.log(widths.map((w) => '-'.repeat(w)).join('  '));
for (const r of rows) console.log(line(r));
console.log(`\n${rows.length} прогонов в ${runsDir}`);

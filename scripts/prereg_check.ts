/**
 * Pre-registration order check (ARCHITECTURE.md §3).
 *
 *   npx tsx scripts/prereg_check.ts [--repo <path>]      (npm run prereg:check)
 *
 * Prints a table and exits 0 only if every pre-registration (and addendum) passes; 1 otherwise;
 * 2 if the directory is not a git repository or has no commits. In a shallow clone it warns and
 * fails only the items whose commits sit on the shallow boundary.
 */
import { resolve } from 'node:path';
import { REPO_ROOT } from '../src/validation/experimentLog.js';
import { checkPreregistrations } from '../src/validation/preregistration.js';

function argValue(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  if (i >= 0) return process.argv[i + 1];
  const pre = process.argv.find((a) => a.startsWith(`${name}=`));
  return pre ? pre.slice(name.length + 1) : undefined;
}

const repo = resolve(argValue('--repo') ?? REPO_ROOT);
const r = checkPreregistrations(repo);

if (r.problems.length) {
  for (const p of r.problems) console.error(`ОШИБКА: ${p}`);
  process.exit(2);
}

const short = (s: string | null): string => (s ? s.slice(0, 7) : '—');
const pad = (s: string, n: number): string => s + ' '.repeat(Math.max(0, n - [...s].length));
const rows = r.items.map((i) => [i.id, short(i.preregCommit), short(i.evidenceCommit), short(i.resultsPreregCommit), i.ok ? 'ok' : 'НЕ ОК']);
const head = ['пререг', 'коммит пререга', 'первый коммит результатов', 'preregCommit в results.json', 'статус'];
const widths = head.map((h, k) => Math.max([...h].length, ...rows.map((row) => [...row[k]!].length)));
const line = (cells: string[]): string => cells.map((c, k) => pad(c, widths[k]!)).join('  ');

console.log(`Проверка предрегистрации: ${repo}\n`);
if (r.shallow) {
  console.log('ВНИМАНИЕ: история git неполная (shallow clone). Проверка точна, пока коммиты пререгов и');
  console.log('результатов выше границы истории; для полной проверки: git fetch --unshallow.\n');
}
console.log(line(head));
console.log(widths.map((w) => '-'.repeat(w)).join('  '));
for (const row of rows) console.log(line(row));

if (r.addenda.length) {
  console.log('\nАддендумы:');
  for (const a of r.addenda) {
    const flag = a.posthoc ? ' — апостериорная правка (создан после первого коммита результатов)' : '';
    console.log(`  ${a.id}  коммит ${short(a.commit)}  ${a.ok ? 'ok' : 'НЕ ОК'}${flag}`);
  }
}

const bad = [...r.items.filter((i) => !i.ok), ...r.addenda.filter((a) => !a.ok)];
if (bad.length || r.strayFiles.length) {
  console.log('\nНарушения:');
  for (const f of r.strayFiles) console.log(`  ${f}: посторонний файл в prereg/ — допускаются только NN_<имя>.md и NN_<имя>.addendum-<k>.md`);
  for (const b of bad) for (const p of b.problems) console.log(`  ${b.id}: ${p}`);
}
console.log(`\nИтог: ${r.ok ? 'все пререги в порядке' : 'есть нарушения'} (${r.items.length} пререгов, ${r.addenda.length} аддендумов).`);
process.exit(r.ok ? 0 : 1);

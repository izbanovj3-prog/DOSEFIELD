/**
 * Verdicts of H0 and P1–P3 (ARCHITECTURE.md §4).
 *
 *   npx tsx scripts/hypotheses.ts              official: reads COMMITTED results, writes
 *                                              evidence/daryn/hypotheses.{json,md}
 *   npx tsx scripts/hypotheses.ts --quick      recomputes P1/P2 at small N, prints only (CI smoke test)
 *   npx tsx scripts/hypotheses.ts --worktree   reads uncommitted results, prints only (draft)
 *   [--repo <path>] [--force] [--help]
 *
 * The official run refuses (exit 1, nothing written) to overwrite an existing hypotheses.json in
 * which a hypothesis is confirmed or falsified while the new run gives «нет данных» for it (e.g. the
 * pre-registration check fails because of a stray file in prereg/); --force writes anyway.
 * Unknown flags, stray arguments and boolean flags with a value other than true/false: exit 2.
 * The JSON is deterministic for a given HEAD; the .md also records the HEAD hash.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { REPO_ROOT } from '../src/validation/experimentLog.js';
import { flagBool, flagString, parseFlagsOrExit } from '../src/validation/cliArgs.js';
import { evaluateAll, overwriteBlockers, preregCommitFor, VERDICT_RU } from '../src/validation/hypotheses.js';

const USAGE = 'npx tsx scripts/hypotheses.ts [--quick | --worktree] [--repo <путь>] [--force] [--help]';
const HELP = [
  `Использование: ${USAGE}`,
  '',
  '  (без флагов)  официальный вердикт по закоммиченным результатам; пишет evidence/daryn/hypotheses.{json,md}',
  '  --quick       П1/П2 пересчитываются на малых N; только печать, ничего не записывается (дымовой тест)',
  '  --worktree    черновик по незакоммиченным файлам; только печать, ничего не записывается',
  '  --repo <путь> другой корень репозитория',
  '  --force       записать, даже если подтверждённая или опровергнутая гипотеза стала «нет данных»',
  '                (без него такой прогон завершается с кодом 1 и ничего не пишет)',
  '  --help        эта справка',
].join('\n');

const flags = parseFlagsOrExit(process.argv.slice(2), { quick: 'boolean', worktree: 'boolean', force: 'boolean', help: 'boolean', repo: 'string' }, USAGE);
if (flagBool(flags, 'help')) {
  console.log(HELP);
  process.exit(0);
}
const repoRoot = resolve(flagString(flags, 'repo') ?? REPO_ROOT);
const quick = flagBool(flags, 'quick');
const worktree = flagBool(flags, 'worktree');
const force = flagBool(flags, 'force');
const official = !quick && !worktree;

const t0 = Date.now();
const results = evaluateAll({ repoRoot, quick, source: worktree ? 'worktree' : 'head' });
/** Russian label for people: П1–П3 (ids in JSON stay P1–P3 as in the contract). */
const label = (id: string): string => id.replace(/^P/, 'П');
const rows = results.map((h) => {
  const preregCommit = preregCommitFor(h, repoRoot);
  return {
    id: h.id,
    statement: h.statement,
    prediction: h.prediction,
    falsifiedIf: h.falsifiedIf,
    posthoc: h.posthoc,
    preregFile: h.preregFile,
    preregCommit,
    verdict: h.outcome.verdict,
    verdictRu: VERDICT_RU[h.outcome.verdict],
    value: h.outcome.value,
    details: h.outcome.details,
  };
});

if (quick) console.log('Режим quick, не официальный вердикт: П1 и П2 пересчитаны на малых N, ничего не записано.\n');
if (worktree) console.log('Черновик по незакоммиченным файлам, не официальный вердикт: ничего не записано.\n');

for (const r of rows) {
  const tag = r.posthoc ? ' (апостериорная, не прогноз)' : '';
  const commit = r.preregCommit ? `пререг ${r.preregFile} @ ${r.preregCommit.slice(0, 7)}` : r.preregFile ? `пререг ${r.preregFile} не закоммичен` : 'без пререга';
  const quickTag = r.details.quick === true ? ' (quick, не официальный вердикт)' : '';
  console.log(`${label(r.id)}${tag}: ${r.verdictRu.toUpperCase()}${quickTag}`);
  console.log(`  ${r.statement}`);
  console.log(`  результат: ${r.value}`);
  console.log(`  ${commit}`);
}
console.log(`\n(${((Date.now() - t0) / 1000).toFixed(1)} с)`);

if (official) {
  const dir = join(repoRoot, 'evidence', 'daryn');
  mkdirSync(dir, { recursive: true });
  const jsonPath = join(dir, 'hypotheses.json');
  // Never silently replace an official verdict by «нет данных» (e.g. a failing prereg check).
  const blockers = overwriteBlockers(existsSync(jsonPath) ? readFileSync(jsonPath, 'utf8') : null, rows);
  if (blockers.length) {
    console.error(`\n${force ? 'ВНИМАНИЕ (--force)' : 'ОТКАЗ'}: в ${relative(repoRoot, jsonPath)} есть официальные вердикты, которые этот прогон заменил бы на «нет данных»:`);
    for (const b of blockers) console.error(`  - ${b}`);
    if (!force) {
      console.error('Ничего не записано. Исправьте причину (например, `npm run prereg:check`) или, если замена намеренная, запустите с --force.');
      process.exit(1);
    }
  }
  writeFileSync(jsonPath, JSON.stringify(rows, null, 1) + '\n');

  let head = 'unknown';
  try {
    head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch { /* not a git checkout */ }
  const cell = (s: string): string => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const md = [
    '# Гипотезы и вердикты',
    '',
    `Сформировано командой \`npm run hypotheses\` по закоммиченным результатам (HEAD \`${head.slice(0, 7)}\`).`,
    'Вердикт П1–П3 берётся из `evidence/daryn/<NN>_*/results.json`, H0 — из замороженного',
    '`evidence/paper1_results_0130722.json`. «Нет данных» — файла результатов ещё нет в HEAD или он не',
    'прошёл проверку (пререг, чистое дерево, не quick, пересчёт); причина — в столбце «результат».',
    '',
    '| гипотеза | прогноз | коммит пререга | результат | вердикт |',
    '|---|---|---|---|---|',
    ...rows.map((r) => {
      const name = r.posthoc ? `**${label(r.id)}** (апостериорная, не прогноз): ${r.statement}` : `**${label(r.id)}**: ${r.statement}`;
      const commit = r.posthoc ? 'апостериорная, не прогноз' : r.preregCommit ? `\`${r.preregCommit.slice(0, 7)}\`` : 'не закоммичен';
      return `| ${cell(name)} | ${cell(r.prediction)} | ${commit} | ${cell(r.value)} | ${r.verdictRu} |`;
    }),
    '',
    'Критерии опровержения (из пререгов):',
    '',
    ...rows.map((r) => `- **${label(r.id)}**: ${r.falsifiedIf}`),
    '',
  ].join('\n');
  const mdPath = join(dir, 'hypotheses.md');
  writeFileSync(mdPath, md);
  console.log(`Записано: ${relative(repoRoot, jsonPath)}, ${relative(repoRoot, mdPath)}`);
}

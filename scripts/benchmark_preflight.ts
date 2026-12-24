/**
 * Blind check of a second-measurement record (src/validation/benchmarks/preflight.ts):
 *
 *   npm run validate:preflight -- --id=<id>
 *
 * Prints problems of the record, the Oulu file and the commit order. Never computes the model, a ratio
 * or a verdict. Exit code: 1 if anything is marked [НЕТ], else 0 (also when the data file does not
 * exist yet: then only the commit order is checked and «нет данных» is printed).
 */
import { REPO_ROOT } from '../src/validation/experimentLog.js';
import { benchmarkPath, loadBenchmark } from '../src/validation/benchmarks/index.js';
import { checkOrder, preflight, type Level } from '../src/validation/benchmarks/preflight.js';
import { flagString, parseFlagsOrExit } from '../src/validation/cliArgs.js';

const id = flagString(parseFlagsOrExit(process.argv.slice(2), { id: 'string' }, 'npm run validate:preflight -- --id=<id>'), 'id');
if (!id) {
  console.error('Ошибка: нужен --id=<id> (файл data/benchmarks/<id>.ts)');
  process.exit(1);
}
try {
  benchmarkPath(id);
} catch (e) {
  console.error(`Ошибка: ${(e as Error).message}`);
  process.exit(1);
}
const data = await loadBenchmark(id);
if (data === null) console.log(`нет данных: data/benchmarks/${id}.ts не найден; проверяется только порядок коммитов`);
const items = data === null ? checkOrder(REPO_ROOT) : preflight(id, data, REPO_ROOT);
const MARK: Record<Level, string> = { ok: '[да]      ', warn: '[внимание]', fail: '[НЕТ]     ' };
for (const i of items) console.log(`${MARK[i.level]} ${i.text}`);
const fails = items.filter((i) => i.level === 'fail').length;
console.log(fails ? `\nИсправить до сравнения: ${fails}. Отношения к модели не считались.` : data === null ? '\nПорядок коммитов в норме. Нужны данные от автора.' : '\nЗапись готова к сравнению. Отношения к модели не считались.');
process.exit(fails ? 1 : 0);

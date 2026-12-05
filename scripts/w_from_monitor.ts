/**
 * W from a neutron-monitor record (ARCHITECTURE.md §6; src/validation/monitorW.ts).
 *
 *   npx tsx scripts/w_from_monitor.ts --check-rad
 *       Reproduce the MSL/RAD W (47.50 Zeitlin window, 49.88 full cruise, both SEP-masked) from
 *       data/monitors/OULU_2011-11-26_2012-08-07.csv. Without the file: «нет данных», exit 0.
 *
 *   npx tsx scripts/w_from_monitor.ts --file <oulu.csv> --start <UTC> --end <UTC> [--mask-sep | --mask-days A:B,C:D]
 *       Mean Oulu rate over the window and W.
 *
 *   npx tsx scripts/w_from_monitor.ts --calibrate <other.csv> --oulu <oulu.csv> --start <UTC> --end <UTC> [--mask-days …]
 *       Fit Oulu daily means on the other monitor's daily means outside the window; map the other
 *       monitor's window mean onto Oulu and give W.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { REPO_ROOT } from '../src/validation/experimentLog.js';
import { flagBool, flagString, parseFlagsOrExit } from '../src/validation/cliArgs.js';
import {
  calibrateMonitor, FULL_CRUISE_WINDOW, meanRate, MIN_WINDOW_COVERAGE, OULU_RAD_FILE, ouluEquivalent, parseMonitorCsvDetailed,
  windowCoverage, wForWindow, ZEITLIN_WINDOW, type DayRange, type MonitorRecord, type MonitorWindow,
} from '../src/validation/monitorW.js';
import {
  OULU_MEAN_FULL_CRUISE_PER_MIN, OULU_MEAN_FULL_CRUISE_SEP_MASKED_PER_MIN, OULU_MEAN_ZEITLIN_WINDOW_PER_MIN,
  OULU_MEAN_ZEITLIN_WINDOW_SEP_MASKED_PER_MIN, SEP_MASK_DAYS_UTC, wFromOuluCountsPerMinute,
} from '../data/gcr/matthia2013.js';

const FLAGS = parseFlagsOrExit(
  process.argv.slice(2),
  { 'check-rad': 'boolean', file: 'string', start: 'string', end: 'string', 'mask-sep': 'boolean', 'mask-days': 'string', calibrate: 'string', oulu: 'string', help: 'boolean' },
  'npx tsx scripts/w_from_monitor.ts --check-rad | --file <oulu.csv> --start <UTC> --end <UTC> [--mask-sep | --mask-days A:B,…] | --calibrate <monitor.csv> --oulu <oulu.csv> --start <UTC> --end <UTC> [--mask-days …]',
);
const argValue = (name: string): string | undefined => flagString(FLAGS, name.replace(/^--/, ''));
const has = (name: string): boolean => flagBool(FLAGS, name.replace(/^--/, ''));
const ru = (x: number, d: number): string => x.toFixed(d).replace('.', ',');

function fail(msg: string): never {
  console.error(`Ошибка: ${msg}`);
  process.exit(1);
}

function loadCsv(path: string) {
  const abs = resolve(path);
  if (!existsSync(abs)) fail(`файл ${path} не найден`);
  const p = parseMonitorCsvDetailed(readFileSync(abs, 'utf8'));
  const conv = p.rateFactor !== 1 ? ` (пересчитан из отсчётов/с ×${p.rateFactor})` : '';
  console.log(`${path}: ${p.records.length} отсчётов, столбец «${p.rateColumn}»${conv}, пропущено строк ${p.skipped}`);
  return p.records;
}

/** Print the day coverage of the window; refuse (exit 1) below MIN_WINDOW_COVERAGE. */
function requireCoverage(records: readonly MonitorRecord[], window: MonitorWindow, mask: readonly DayRange[], what: string): void {
  const c = windowCoverage(records, window, mask);
  const pct = ru(100 * c.fraction, 1);
  console.log(`  покрытие окна (${what}): ${c.daysWithData} из ${c.expectedDays} дней с данными (${pct} %)`);
  if (c.fraction < MIN_WINDOW_COVERAGE) fail(`запись покрывает ${pct} % дней окна, нужно не меньше ${ru(100 * MIN_WINDOW_COVERAGE, 0)} % — W не считается`);
}

function maskFromArgs(): DayRange[] {
  if (has('--mask-sep')) return SEP_MASK_DAYS_UTC.map(([a, b]) => [a, b] as const);
  const s = argValue('--mask-days');
  if (!s) return [];
  return s.split(',').map((r) => {
    const [a, b] = r.split(':');
    if (!a || !/^\d{4}-\d{2}-\d{2}$/.test(a) || (b !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(b))) fail(`--mask-days: «${r}» не в формате ГГГГ-ММ-ДД[:ГГГГ-ММ-ДД]`);
    return [a, b ?? a] as const;
  });
}

function windowFromArgs(): MonitorWindow {
  const startUtc = argValue('--start');
  const endUtc = argValue('--end');
  if (!startUtc || !endUtc) fail('нужны --start и --end (UTC, напр. 2016-04-07T00:00:00Z)');
  return { startUtc, endUtc };
}

if (has('--check-rad')) {
  const abs = join(REPO_ROOT, OULU_RAD_FILE);
  if (!existsSync(abs)) {
    console.log(`нет данных: ${OULU_RAD_FILE} не найден (что туда положить — data/monitors/README.md)`);
    process.exit(0);
  }
  const records = loadCsv(abs);
  const mask = SEP_MASK_DAYS_UTC;
  requireCoverage(records, FULL_CRUISE_WINDOW, [], 'весь перелёт');
  const cases = [
    { name: 'окно Zeitlin, без дней SEP (заголовочное)', w: ZEITLIN_WINDOW, mask, ref: OULU_MEAN_ZEITLIN_WINDOW_SEP_MASKED_PER_MIN, gate: true },
    { name: 'весь перелёт, без дней SEP (проверка)', w: FULL_CRUISE_WINDOW, mask, ref: OULU_MEAN_FULL_CRUISE_SEP_MASKED_PER_MIN, gate: true },
    { name: 'окно Zeitlin, без маски', w: ZEITLIN_WINDOW, mask: [], ref: OULU_MEAN_ZEITLIN_WINDOW_PER_MIN, gate: false },
    { name: 'весь перелёт, без маски', w: FULL_CRUISE_WINDOW, mask: [], ref: OULU_MEAN_FULL_CRUISE_PER_MIN, gate: false },
  ];
  let ok = true;
  console.log('\nокно | дней | отсчётов | среднее, отсч./мин | в репозитории | W по записи | W в репозитории | совпало');
  for (const c of cases) {
    const r = wForWindow(records, c.w, c.mask);
    const wRef = wFromOuluCountsPerMinute(c.ref);
    const same = r.n > 0 && r.W.toFixed(2) === wRef.toFixed(2);
    if (c.gate && !same) ok = false;
    console.log(`${c.name} | ${r.days} | ${r.n} | ${ru(r.mean, 2)} | ${ru(c.ref, 2)} | ${ru(r.W, 2)} | ${ru(wRef, 2)} | ${same ? 'да' : 'НЕТ'}`);
  }
  console.log(ok ? '\nW = 47,50 и 49,88 воспроизведены по записи Оулу.' : '\nНЕ воспроизведено: W по записи не равно значению в data/gcr/matthia2013.ts (до 0,01).');
  process.exit(ok ? 0 : 1);
}

if (argValue('--calibrate')) {
  const ouluPath = argValue('--oulu');
  if (!ouluPath) fail('нужен --oulu <файл записи Оулу>');
  const window = windowFromArgs();
  const mask = maskFromArgs();
  const target = loadCsv(argValue('--calibrate')!);
  const oulu = loadCsv(ouluPath);
  const cal = calibrateMonitor(target, oulu, { excludeWindow: window, maskDays: mask });
  requireCoverage(target, window, mask, 'калибруемый монитор');
  const tm = meanRate(target, window, mask);
  if (!tm.n) fail('в целевом окне нет отсчётов калибруемого монитора');
  const eq = ouluEquivalent(cal, tm.mean);
  const [lo, hi] = cal.slopeCI95;
  console.log(`\nКалибровка на Оулу по ${cal.n} суточным средним вне окна (исключено дней окна: ${cal.excludedDays}):`);
  console.log(`  Оулу = ${ru(cal.intercept, 1)} + ${ru(cal.slope, 4)} · монитор;  наклон 95 % ДИ [${ru(lo, 4)}; ${ru(hi, 4)}],  R² = ${ru(cal.r2, 4)}`);
  console.log(`  среднее монитора в окне ${ru(tm.mean, 2)} (${tm.n} отсчётов, ${tm.days} дней) → эквивалент Оулу ${ru(eq, 2)} отсч./мин`);
  console.log(`  W = ${ru(wFromOuluCountsPerMinute(eq), 2)}`);
  process.exit(0);
}

const file = argValue('--file');
if (!file) {
  console.log('Использование: --check-rad | --file <oulu.csv> --start <UTC> --end <UTC> [--mask-sep | --mask-days A:B,…] |');
  console.log('               --calibrate <monitor.csv> --oulu <oulu.csv> --start <UTC> --end <UTC> [--mask-days …]');
  process.exit(has('--help') ? 0 : 1);
}
const window = windowFromArgs();
const mask = maskFromArgs();
const records = loadCsv(file);
requireCoverage(records, window, mask, 'Оулу');
const r = wForWindow(records, window, mask);
if (!r.n) fail('в окне нет отсчётов');
console.log(`\nокно ${window.startUtc} … ${window.endUtc}${mask.length ? `, исключено диапазонов дней: ${mask.length}` : ''}`);
console.log(`  ${r.days} дней, ${r.n} отсчётов, среднее ${ru(r.mean, 2)} отсч./мин → W = ${ru(r.W, 2)}`);

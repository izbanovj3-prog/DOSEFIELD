/**
 * Blind check of a second-measurement record before П3 is run (prereg/08).
 *
 * It looks at everything that can be wrong with the INPUTS (schema, units, medium, shielding, time
 * window, SEP days, gaps in the Oulu record, commit order) and at nothing that depends on the outcome:
 * the dose model is not called here, so no ratio and no verdict can be read off or guessed. That way a
 * record can be corrected against the paper without knowing whether the correction helps the hypothesis.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkPreregistrations } from '../preregistration.js';
import { coversWindow, MIN_WINDOW_COVERAGE, parseMonitorCsvDetailed, parseUtc, windowCoverage, wForWindow, type DayRange } from '../monitorW.js';
import { AL, D_UNITS, H_UNITS, ICRP60, OK_MEDIUM, p3AddendumRules, validateBenchmarkRecord, W_RANGE, type Benchmark } from './index.js';

export type Level = 'ok' | 'warn' | 'fail';
export interface PreflightItem { level: Level; text: string }

const PREREG = '08_second_measurement';
/** Orders of magnitude only, to catch µGy or per-hour values. Not a forecast and not taken from the model. */
export const PLAUSIBLE = { D: [0.02, 5], H: [0.05, 20], Q: [1, 30] } as const;
const DAY = 86_400_000;
const ru = (x: number, d: number): string => x.toFixed(d).replace('.', ',');

/** The record itself: schema, units, medium, shielding, window, SEP days, provenance. */
export function checkRecord(id: string, input: unknown, now = Date.now()): PreflightItem[] {
  const out: PreflightItem[] = [];
  const add = (level: Level, text: string): number => out.push({ level, text });
  const schema = validateBenchmarkRecord(input);
  if (schema.length) return schema.map((text) => ({ level: 'fail', text: `схема: ${text}` }));
  add('ok', 'схема записи верна');
  const rs = (Array.isArray(input) ? input : [input]) as Benchmark[];
  const first = rs[0]!;
  if (first.id !== id) add('fail', `id в записи «${first.id}» не совпадает с именем файла «${id}»`);

  for (const r of rs) {
    const units = r.units.trim().replace(/\s+/g, '');
    if (r.quantity === 'D' && !D_UNITS.test(units)) add('fail', `D: единицы «${r.units}», нужны мГр/сут (доза поглощённая, не мЗв)`);
    if (r.quantity === 'H' && !H_UNITS.test(units)) add('fail', `H: единицы «${r.units}», нужны мЗв/сут (эквивалентная доза, не эффективная)`);
    if (r.quantity !== 'Q' && !OK_MEDIUM.test(r.medium.trim())) add('fail', `${r.quantity}: среда «${r.medium}» без пересчёта источника — по prereg/08 эта величина не сравнивается`);
    const [lo, hi] = PLAUSIBLE[r.quantity];
    if (r.value < lo || r.value > hi) add('fail', `${r.quantity} = ${r.value}: порядок величины вне ${lo}…${hi}; проверьте единицы (мкГр вместо мГр, час вместо суток)`);
    if (!(r.sigma > 0)) add('warn', `${r.quantity}: погрешность не задана (sigma = 0)`);
    else if (r.sigma >= r.value) add('warn', `${r.quantity}: погрешность не меньше самого значения`);
    if (r.quantity !== 'D' && !ICRP60.test(r.qDefinition ?? '')) add('warn', `${r.quantity}: не записано, что источник считает Q(L) по ICRP 60 (поле qDefinition)`);
    if (!/^10\.\d{4,9}\/\S+$/.test(r.source.doi)) add('warn', `${r.quantity}: DOI «${r.source.doi}» не похож на DOI (10.xxxx/…)`);
  }
  const has = (q: string): Benchmark | undefined => rs.find((r) => r.quantity === q);
  if (!has('D')) add('fail', 'нет поглощённой дозы D: без неё вердикта по prereg/08 нет');
  if (!has('Q') && !has('H')) add('warn', 'нет ни ⟨Q⟩, ни H: будет проверена только часть про D');
  const [d, h, q] = [has('D'), has('H'), has('Q')];
  if (d && h && q && Math.abs(q.value - h.value / d.value) > 0.03 * q.value) add('warn', '⟨Q⟩ не равен H/D с точностью 3 %: проверьте, что все три числа — за одно окно и в одной среде');

  if (first.shielding.arealDensity_gcm2 === undefined) add('fail', 'толщина защиты не задана: она не подбирается');
  else if (!first.shielding.material || !AL.test(first.shielding.material.trim())) add('fail', 'защита не в алюминиевом эквиваленте (shielding.material)');
  else add('ok', `защита: ${ru(first.shielding.arealDensity_gcm2, 2)} г/см² Al`);

  const a = parseUtc(first.period.startUtc), z = parseUtc(first.period.endUtc);
  if (z > now) add('fail', `окно кончается в будущем: ${first.period.endUtc}`);
  if (z - a < DAY) add('warn', 'окно короче суток');
  add('ok', `окно UTC: ${first.period.startUtc} … ${first.period.endUtc}, ${ru((z - a) / DAY, 1)} сут`);
  const [d0, d1] = [a, z].map((t) => new Date(t).toISOString().slice(0, 10)) as [string, string];
  const sep = first.sepDays ?? [];
  const outside = sep.filter((s) => s < d0 || s > d1);
  if (outside.length) add('fail', `дни SEP вне окна (опечатка в дате?): ${outside.join(', ')}`);
  if (new Set(sep).size !== sep.length) add('warn', 'дни SEP повторяются');
  add('ok', sep.length ? `дни SEP из источника: ${sep.length}` : 'дней SEP в записи нет: W берётся по всему окну');
  if (rs.some((r) => r.status !== 'checked-by-author')) add('warn', 'статус draft: сверьте числа с PDF второй раз, затем поставьте checked-by-author');
  return out;
}

/** The Oulu record that evaluateBenchmark would use for this window: cadence, gaps, duplicates, W. */
export function checkMonitor(period: { startUtc: string; endUtc: string }, sepDays: readonly string[], repoRoot: string): PreflightItem[] {
  const out: PreflightItem[] = [];
  const add = (level: Level, text: string): number => out.push({ level, text });
  const dir = join(repoRoot, 'data', 'monitors');
  const names = existsSync(dir) ? readdirSync(dir).filter((n) => /^OULU_.*\.csv$/i.test(n)).sort() : [];
  const mask = sepDays.map((s): DayRange => [s, s]);
  const usable: string[] = [];
  for (const n of names) {
    const { records, rateColumn, rateFactor, skipped } = parseMonitorCsvDetailed(readFileSync(join(dir, n), 'utf8'));
    const cov = windowCoverage(records, period);
    const pct = `${cov.daysWithData} из ${cov.expectedDays} дней окна`;
    if (!coversWindow(records, period) || cov.fraction < MIN_WINDOW_COVERAGE) {
      add('warn', `${n}: окно не закрыто (${pct}, нужно ≥ ${Math.round(100 * MIN_WINDOW_COVERAGE)} % и данные до обоих краёв) — файл не используется`);
      continue;
    }
    usable.push(n);
    if (usable.length > 1) continue;
    const [a, z] = [parseUtc(period.startUtc), parseUtc(period.endUtc)];
    const ts = records.filter((r) => r.t >= a && r.t <= z).map((r) => r.t);
    const steps = ts.slice(1).map((t, i) => t - ts[i]!);
    const dup = steps.filter((s) => s === 0).length;
    const step = steps.filter((s) => s > 0).sort((x, y) => x - y)[Math.floor((steps.length - dup) / 2)] ?? 0;
    const gap = steps.reduce((m, s) => Math.max(m, s), 0);
    add('ok', `${n}: столбец «${rateColumn}»${rateFactor === 1 ? '' : ` ×${rateFactor}`}, в окне ${ts.length} отсчётов, шаг ${ru(step / 60_000, 0)} мин, ${pct}, пропущено негодных строк ${skipped}`);
    if (dup) add('fail', `${n}: повторяющиеся отметки времени (${dup}) — они сместят среднее; скачайте запись заново`);
    if (gap > DAY) add('warn', `${n}: самый длинный пропуск ${ru(gap / DAY, 1)} сут`);
    const after = windowCoverage(records, period, mask);
    if (after.expectedDays === 0) add('fail', 'после исключения дней SEP в окне не осталось дней');
    else {
      const w = wForWindow(records, period, mask);
      if (!(w.W >= W_RANGE[0] && w.W <= W_RANGE[1])) add('fail', `W = ${ru(w.W, 2)} вне области модели ${W_RANGE[0]}…${W_RANGE[1]}: проверьте станцию и единицы записи`);
      else add('ok', `среднее ${ru(w.mean, 2)} отсч./мин за ${w.days} дней без SEP → W = ${ru(w.W, 2)}`);
    }
  }
  if (!usable.length) add('fail', `нет записи Оулу за окно ${period.startUtc} … ${period.endUtc} (data/monitors/README.md)`);
  if (usable.length > 1) add('warn', `окно закрывают несколько файлов; используется первый по имени: ${usable[0]}`);
  return out;
}

/** Pre-registration, addendum, commit state of the data, and whether a result already exists. */
export function checkOrder(repoRoot: string): PreflightItem[] {
  const out: PreflightItem[] = [];
  const add = (level: Level, text: string): number => out.push({ level, text });
  const c = checkPreregistrations(repoRoot);
  const item = c.items.find((i) => i.id === PREREG);
  if (!item?.preregCommit || !item.ok) add('fail', `prereg/${PREREG}.md: ${item?.problems.join('; ') || 'не найдена или не закоммичена'}`);
  else add('ok', `предрегистрация закоммичена и не менялась (${item.preregCommit.slice(0, 7)})`);
  const addenda = c.addenda.filter((a) => a.baseId === PREREG);
  for (const a of addenda) {
    if (!a.ok) add('fail', `${a.id}: ${a.problems.join('; ')}`);
    else if (a.posthoc) add('fail', `${a.id}: закоммичен после результата`);
  }
  if (!addenda.length) add('warn', 'аддендума нет: шесть открытых пунктов (research/overnight/A3_LIULIN_MO_VALIDATION.md) не решены; решать их нужно до чтения значений дозы');
  try {
    const rules = [...p3AddendumRules(repoRoot)];
    if (addenda.length) add('ok', `правила кода из аддендума: ${rules.length ? rules.join(', ') : 'нет'}`);
  } catch (e) {
    add('fail', (e as Error).message);
  }
  const git = (args: string[]): string => {
    try {
      return execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    } catch {
      return '';
    }
  };
  const dirty = git(['status', '--porcelain', '--untracked-files=all']);
  if (dirty) add('warn', `есть незакоммиченные файлы (${dirty.split('\n').length}): официальный результат принимается только с чистого дерева`);
  else add('ok', 'рабочее дерево чистое');
  if (git(['ls-files', `evidence/daryn/${PREREG}/results.json`])) add('warn', 'результат П3 уже закоммичен: повторный прогон не должен его заменять без аддендума');
  return out;
}

export function preflight(id: string, input: unknown, repoRoot: string): PreflightItem[] {
  const rec = checkRecord(id, input);
  if (validateBenchmarkRecord(input).length) return [...rec, ...checkOrder(repoRoot)];
  const first = (Array.isArray(input) ? input[0] : input) as Benchmark;
  return [...rec, ...checkMonitor(first.period, first.sepDays ?? [], repoRoot), ...checkOrder(repoRoot)];
}

/**
 * П3 pipeline on inputs whose answer is known beforehand:
 *   - control example: the MSL/RAD values go through evaluateBenchmark and must give the published
 *     ratios 0.576 / 1.308 / 0.753. RAD is the FIRST measurement, so this is a check of the code, not П3;
 *   - everything else is SYNTHETIC (invented constant count rate, invented mission, year 2020) and lives in
 *     temporary repositories. No value here comes from, or stands for, the Liulin-MO measurement.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RAD_CRUISE } from '../../data/rad/zeitlin2013.js';
import { W_CRUISE_2012, wFromOuluCountsPerMinute } from '../../data/gcr/matthia2013.js';
import { evaluateBenchmark, p3AddendumRules, p3Summary, type Benchmark } from '../../src/validation/benchmarks/index.js';
import { checkMonitor, checkOrder, checkRecord, preflight, type PreflightItem } from '../../src/validation/benchmarks/preflight.js';
import { REPO_ROOT } from '../../src/validation/experimentLog.js';
import { HYPOTHESES } from '../../src/validation/hypotheses.js';
import { preregHistoryProblem, REQUIRE_HISTORY } from './gitHistory.js';
import { cleanupTempDirs, tempDir, TempRepo } from './tempRepo.js';

afterAll(cleanupTempDirs);

const PERIOD = { startUtc: '2020-01-01T00:00:00Z', endUtc: '2020-01-31T23:55:00Z' };
const NOW = Date.parse('2026-01-01T00:00:00Z');
function rec(quantity: 'D' | 'H' | 'Q', value: number, extra: Partial<Benchmark> = {}): Benchmark {
  return {
    id: 'synthetic', mission: 'Synthetic', detector: 'Synthetic', period: PERIOD, quantity, value, sigma: value * 0.02,
    units: { D: 'мГр/сут', H: 'мЗв/сут', Q: '' }[quantity], medium: 'water',
    shielding: { description: 'synthetic', arealDensity_gcm2: 12, material: 'aluminum' },
    source: { citation: 'synthetic', doi: '10.0000/synthetic', page: '1', tableOrFigure: 'none', extraction: 'table' },
    status: 'checked-by-author', ...(quantity === 'D' ? {} : { qDefinition: 'ICRP 60, p. 1' }), ...extra,
  };
}
/** Hourly synthetic Oulu file; `rate(day)` gives the counts per minute, null leaves the day out. */
function oulu(rate: (day: number) => number | null, extraRows: string[] = []): string {
  const rows = ['Timestamp,CorrectedCountRate[cts/min]'];
  for (let t = Date.parse('2020-01-01T00:00:00Z'); t < Date.parse('2020-02-01T00:00:00Z'); t += 3_600_000) {
    const d = new Date(t);
    const r = rate(d.getUTCDate());
    if (r !== null) rows.push(`${d.toISOString().slice(0, 19).replace('T', ' ')},${r}`);
  }
  return [...rows, ...extraRows].join('\n') + '\n';
}
const FILE = 'data/monitors/OULU_2020-01-01_2020-02-01.csv';
const levels = (items: PreflightItem[], l: string): string[] => items.filter((i) => i.level === l).map((i) => i.text);

describe('control example with a known answer', () => {
  it('the RAD cruise values give the published ratios 0.576, 1.308 and 0.753', () => {
    const rad = (q: 'D' | 'H' | 'Q', v: number, s: number): Benchmark => rec(q, v, { sigma: s, shielding: { description: 'RAD', arealDensity_gcm2: 16, material: 'aluminum' } });
    const e = evaluateBenchmark([rad('D', RAD_CRUISE.doseRate_mGy_day, 0.032), rad('H', 1.75, 0.3), rad('Q', 3.82, 0.25)], { W: W_CRUISE_2012, wSource: 'control example' });
    expect(e.ratios.D!.toFixed(3)).toBe('0.576');
    expect(e.ratios.Q!.toFixed(3)).toBe('1.308');
    expect(e.ratios.H!.toFixed(3)).toBe('0.753');
  });
});

describe('from a monitor file to a verdict', () => {
  it('W comes from the file, a masked SEP day changes it, and the verdict follows the known ratio', () => {
    const r = new TempRepo();
    // day 10 is a disturbed day with a lower rate
    r.commit({ [FILE]: oulu((d) => (d === 10 ? 5800 : 6500)) }, 'monitor');
    const o = { repoRoot: r.dir, perDecade: 40 };
    const all = evaluateBenchmark(rec('D', 1), o);
    const masked = evaluateBenchmark(rec('D', 1, { sepDays: ['2020-01-10'] }), o);
    expect(masked.W).toBeCloseTo(wFromOuluCountsPerMinute(6500), 9);
    expect(all.W).toBeCloseTo(wFromOuluCountsPerMinute((30 * 6500 + 5800) / 31), 9);
    const m = masked.model!;
    for (const [dr, qr, verdict] of [[0.6, 1.3, 'confirmed'], [0.45, 1.3, 'falsified'], [0.6, 0.9, 'falsified']] as const) {
      const e = evaluateBenchmark([rec('D', m.D / dr, { sepDays: ['2020-01-10'] }), rec('Q', m.Q / qr, { sepDays: ['2020-01-10'] })], o);
      expect(e.verdict).toBe(verdict);
      expect(e.ratios.D).toBeCloseTo(dr, 12);
    }
  });

  it('a record with more than 10 % of the days missing gives no verdict', () => {
    const r = new TempRepo();
    r.commit({ [FILE]: oulu((d) => (d >= 10 && d <= 14 ? null : 6500)) }, 'monitor');
    expect(evaluateBenchmark(rec('D', 0.4), { repoRoot: r.dir }).verdict).toBe('no-data');
    expect(levels(checkMonitor(PERIOD, [], r.dir), 'fail').join()).toContain('нет записи Оулу');
  });
});

describe('σ of the measurement: a note, never a change of the verdict', () => {
  const W = { W: 47.5, wSource: 'synthetic', perDecade: 40 };
  const m = evaluateBenchmark(rec('D', 1), W).model!;
  const run = (ratio: number, relSigma: number) => evaluateBenchmark(rec('D', m.D / ratio, { sigma: (relSigma * m.D) / ratio }), W);
  it('a bound within 1σ is named; outside it is not; sigma = 0 is stated', () => {
    expect(run(0.69, 0.05).verdict).toBe('confirmed');
    expect(run(0.69, 0.05).reasons.join()).toContain('граница прогноза 0,7 для D');
    expect(run(0.6, 0.05).reasons.join()).not.toContain('на границе погрешности');
    expect(run(0.71, 0.05).verdict).toBe('falsified');
    expect(run(0.6, 0).reasons.join()).toContain('погрешность D не задана');
  });
});

describe('blind preflight', () => {
  const good = (): Benchmark[] => [rec('D', 0.4), rec('Q', 4)];
  it('accepts a complete record and never mentions a ratio, a model value or a verdict', () => {
    const r = new TempRepo();
    r.commit({ 'prereg/08_second_measurement.md': '# 08\n', [FILE]: oulu(() => 6500) }, 'prereg and monitor');
    const items = preflight('synthetic', good(), r.dir);
    expect(levels(items, 'fail')).toEqual([]);
    const text = items.map((i) => i.text).join('\n');
    expect(text).not.toMatch(/модель\/|D_модель|вердикт П3|подтвержд|опроверг/);
    const src = readFileSync(join(REPO_ROOT, 'src/validation/benchmarks/preflight.ts'), 'utf8');
    expect(src).not.toMatch(/computeShieldedDose|evaluateBenchmark\(|P3_D_RATIO_RANGE/);
  });

  const bad: Array<[string, Benchmark[], RegExp]> = [
    ['µGy entered as mGy', [rec('D', 400)], /порядок величины/],
    ['a dose per hour', [rec('D', 0.015)], /порядок величины/],
    ['Sv units for an absorbed dose', [rec('D', 0.4, { units: 'мЗв/сут' })], /единицы/],
    ['silicon without conversion', [rec('D', 0.4, { medium: 'silicon' })], /среда/],
    ['a SEP day outside the window', [rec('D', 0.4, { sepDays: ['2012-01-10'] })], /вне окна/],
    ['no thickness', [rec('D', 0.4, { shielding: { description: 'x' } })], /толщина/],
    ['not aluminium', [rec('D', 0.4, { shielding: { description: 'x', arealDensity_gcm2: 5, material: 'water' } })], /алюминиев/],
    ['an id that is not the file name', [rec('D', 0.4, { id: 'other' })], /имен/],
    ['no D at all', [rec('Q', 4)], /нет поглощённой дозы/],
    ['a window in the future', [rec('D', 0.4, { period: { startUtc: '2030-01-01', endUtc: '2030-02-01' } })], /будущем/],
  ];
  for (const [name, record, why] of bad) it(`stops: ${name}`, () => expect(levels(checkRecord('synthetic', record, NOW), 'fail').join('\n')).toMatch(why));

  it('warns, but does not stop: draft, no σ, Q(L) not named, ⟨Q⟩ ≠ H/D', () => {
    const items = checkRecord('synthetic', [rec('D', 0.4, { sigma: 0, status: 'draft' }), rec('H', 1.6, { status: 'draft' }), rec('Q', 5, { status: 'draft', qDefinition: 'не указано' })], NOW);
    expect(levels(items, 'fail')).toEqual([]);
    const w = levels(items, 'warn').join('\n');
    for (const t of ['draft', 'sigma = 0', 'qDefinition', 'не равен H/D']) expect(w).toContain(t);
  });

  it('finds repeated timestamps, long gaps and a wrong station in the monitor file', () => {
    const r = new TempRepo();
    r.commit({ [FILE]: oulu(() => 6500, ['2020-01-05 00:00:00,6500']) }, 'duplicate');
    expect(levels(checkMonitor(PERIOD, [], r.dir), 'fail').join()).toContain('повторяющиеся');
    r.commit({ [FILE]: oulu((d) => (d === 5 || d === 6 ? null : 6500)) }, 'gap of two days');
    expect(levels(checkMonitor(PERIOD, [], r.dir), 'warn').join()).toContain('пропуск');
    r.commit({ [FILE]: oulu(() => 1200) }, 'other station');
    expect(levels(checkMonitor(PERIOD, [], r.dir), 'fail').join()).toContain('вне области модели');
  });

  it('checks the commit order: no preregistration, uncommitted data, shallow clone, post-hoc addendum', () => {
    const r = new TempRepo();
    expect(levels(checkOrder(r.dir), 'fail').join()).toContain('08_second_measurement');
    r.commit({ 'prereg/08_second_measurement.md': '# 08\n' }, 'prereg');
    r.write({ 'data/benchmarks/synthetic.ts': 'export default 1;\n' });
    expect(levels(checkOrder(r.dir), 'fail')).toEqual([]);
    expect(levels(checkOrder(r.dir), 'warn').join()).toContain('незакоммиченные');
    r.commit({}, 'data');
    const cut = join(tempDir('daryn-shallow-'), 'clone'); // depth 1 hides the commit that created the preregistration
    r.git(['clone', '-q', '--depth', '1', `file://${r.dir}`, cut]);
    expect(levels(checkOrder(cut), 'fail').join()).toContain('граница неполной истории');
    expect(levels(checkOrder(r.dir), 'fail')).toEqual([]);
    r.commit({ 'evidence/daryn/08_second_measurement/results.json': '{}\n' }, 'results');
    r.commit({ 'prereg/08_second_measurement.addendum-1.md': '# late\n' }, 'addendum');
    expect(levels(checkOrder(r.dir), 'fail').join()).toContain('после результата');
  });

  // The command reads the history of THIS repository. CI runs `npm test` on a depth-1 checkout, where the commit that
  // created prereg/08 is hidden: refusing to confirm the order is then the correct answer, and the only one allowed.
  it('the command without a data file says so; exit code 0, or 1 if the clone hides the commit of prereg/08', () => {
    const r = spawnSync('npx', ['tsx', 'scripts/benchmark_preflight.ts', '--id=no-such-id'], { cwd: REPO_ROOT, encoding: 'utf8', timeout: 60_000 });
    const failed = r.stdout.split('\n').filter((l) => l.startsWith('[НЕТ]'));
    const hidden = preregHistoryProblem(REPO_ROOT, '08_second_measurement.md');
    expect(r.stdout).toContain('нет данных');
    if (REQUIRE_HISTORY) expect(hidden).toBeNull();
    if (hidden === null) expect([r.status, failed]).toEqual([0, []]);
    else {
      expect([r.status, failed.length]).toEqual([1, 1]);
      expect(failed[0]).toMatch(/^\[НЕТ\]\s+prereg\/08_second_measurement\.md: коммит пререга [0-9a-f]{7} — граница неполной истории \(shallow clone\); выполните `git fetch --unshallow`$/);
    }
  }, 60_000);
});

describe('rules that an addendum may switch on', () => {
  const P08 = { 'prereg/08_second_measurement.md': '# 08\n' };
  const add = (line: string) => ({ 'prereg/08_second_measurement.addendum-1.md': `# 08, addendum 1 (test repository)\n\n${line}\n` });
  const both = 'Правила кода: `q-only-refutes`, `q-needs-icrp60`.';

  it('are off in this repository (no addendum is committed)', () => expect([...p3AddendumRules()]).toEqual([]));

  it('are read from an addendum committed before the results, not from a late or unknown one', () => {
    const r = new TempRepo();
    r.commit(P08, 'prereg');
    r.write(add(both));
    expect([...p3AddendumRules(r.dir)]).toEqual([]); // not committed yet
    r.commit({}, 'addendum');
    expect([...p3AddendumRules(r.dir)].sort()).toEqual(['q-needs-icrp60', 'q-only-refutes']);
    const late = new TempRepo();
    late.commit(P08, 'prereg');
    late.commit({ 'evidence/daryn/08_second_measurement/results.json': '{}\n' }, 'results');
    late.commit(add(both), 'addendum');
    expect([...p3AddendumRules(late.dir)]).toEqual([]);
    const typo = new TempRepo();
    typo.commit(P08, 'prereg');
    typo.commit(add('Правила кода: q-only-refute'), 'addendum');
    expect(() => p3AddendumRules(typo.dir)).toThrow(/неизвестное правило/);
  });

  const W = { W: 47.5, wSource: 'synthetic', perDecade: 40 };
  const m = evaluateBenchmark(rec('D', 1), W).model!;
  it('q-needs-icrp60: ⟨Q⟩ without a stated ICRP-60 definition is left out, H/D as well', () => {
    const rules = new Set(['q-needs-icrp60'] as const);
    const d = rec('D', m.D / 0.6);
    for (const x of [rec('Q', m.Q / 0.9, { qDefinition: 'ICRP 103' }), rec('H', (0.6 * m.Q) / 0.5, { qDefinition: undefined })]) {
      expect(evaluateBenchmark([d, x], W).qChecked).toBe(true);
      const e = evaluateBenchmark([d, x], { ...W, rules });
      expect([e.qChecked, e.verdict]).toEqual([false, 'confirmed']);
    }
    expect(evaluateBenchmark([d, rec('Q', m.Q / 0.9)], { ...W, rules }).verdict).toBe('falsified');
  });

  it('q-only-refutes: only a ratio ≤ 1, only when D is missing or in silicon, not when its unit is mistyped', () => {
    const rules = new Set(['q-only-refutes'] as const);
    const v = (records: Benchmark[]) => evaluateBenchmark(records, { ...W, rules }).verdict;
    const si = rec('D', 0.3, { medium: 'silicon' });
    expect(v([si, rec('Q', m.Q / 0.9)])).toBe('falsified');
    expect(v([rec('Q', m.Q / 0.9)])).toBe('falsified');
    expect(v([si, rec('Q', m.Q / 1.2)])).toBe('no-data');
    expect(v([rec('D', 0.3, { units: 'rad' }), rec('Q', m.Q / 0.9)])).toBe('no-data');
    expect(evaluateBenchmark([si, rec('Q', m.Q / 0.9)], W).verdict).toBe('no-data');
  });

  it('a committed ⟨Q⟩-only refutation is official with the addendum and «нет данных» without it', () => {
    const p3 = HYPOTHESES.find((h) => h.id === 'P3')!;
    const file = 'evidence/daryn/08_second_measurement/results.json';
    const verdict = (withAddendum: boolean) => {
      const r = new TempRepo();
      const preregCommit = r.commit(P08, 'prereg');
      if (withAddendum) r.commit(add(both), 'addendum');
      const gitSha = r.commit({ [FILE]: oulu(() => 6500) }, 'monitor');
      const o = { repoRoot: r.dir, perDecade: 40, rules: new Set(['q-only-refutes', 'q-needs-icrp60'] as const) };
      const probe = evaluateBenchmark(rec('D', 1), o).model!;
      const records = [rec('D', 0.3, { medium: 'silicon' }), rec('Q', probe.Q / 0.9)];
      const summary = p3Summary(evaluateBenchmark(records, o));
      expect(summary.dChecked).toBe(false);
      const t = JSON.parse(readFileSync(join(REPO_ROOT, 'evidence/daryn/02_ranking_robustness/results.json'), 'utf8'));
      delete t.tables;
      delete t.manifest.seed;
      const json = { ...t, id: '08_second_measurement', preregCommit, summary, manifest: { ...t.manifest, gitSha, inputs: { records, perDecade: 40, wSource: 'x' } } };
      r.commit({ [file]: JSON.stringify(json, null, 1) + '\n' }, 'results');
      return p3.compute({ repoRoot: r.dir, quick: false });
    };
    const yes = verdict(true);
    expect(yes.verdict).toBe('falsified');
    expect(yes.value).toContain('D не проверялась');
    const no = verdict(false);
    expect(no.verdict).toBe('no-data');
    expect(no.value).toContain('q-only-refutes');
  });
});

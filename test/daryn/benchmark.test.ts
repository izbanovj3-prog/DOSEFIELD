/**
 * Second-measurement scaffold (П3; ARCHITECTURE.md §6 «Каркас второго измерения»): without a data
 * file there is no verdict, only «нет данных»; record validation flags every missing field.
 */
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadBenchmark, validateBenchmarkRecord } from '../../src/validation/benchmarks/index.js';
import { REPO_ROOT } from '../../src/validation/experimentLog.js';

/** null, or rejected/thrown — both count as "refused". */
async function refusedOrNull(id: string): Promise<boolean> {
  try {
    return (await loadBenchmark(id)) === null;
  } catch {
    return true;
  }
}

function validRecord(): Record<string, any> {
  return {
    id: 'demo_mission_2020',
    mission: 'Demo',
    detector: 'Demo detector',
    period: { startUtc: '2020-01-01T00:00:00Z', endUtc: '2020-02-01T00:00:00Z' },
    quantity: 'D',
    value: 0.3,
    sigma: 0.03,
    units: 'мГр/сут',
    medium: 'water',
    shielding: { description: 'Al-equivalent, as stated in the source', arealDensity_gcm2: 10, material: 'aluminum' },
    source: {
      citation: 'Author A. et al. (2020) Journal 1, 1–10',
      doi: '10.0000/demo',
      page: '5',
      tableOrFigure: 'Table 2',
      extraction: 'table',
    },
    status: 'draft',
  };
}

describe('loadBenchmark', () => {
  it('returns null for an id without a data file', async () => {
    expect(existsSync(join(REPO_ROOT, 'data', 'benchmarks', 'no-such-id.ts'))).toBe(false);
    expect(await loadBenchmark('no-such-id')).toBeNull();
  });

  it("returns null (or refuses) for 'нет-такого'", async () => {
    expect(await refusedOrNull('нет-такого')).toBe(true);
  });

  it('refuses path traversal and path-like ids', async () => {
    for (const id of ['../../package', '../TEMPLATE', '..\\..\\package', '/etc/passwd', 'a/b', ''])
      expect(await refusedOrNull(id), JSON.stringify(id)).toBe(true);
  });
});

describe('validateBenchmarkRecord', () => {
  it('accepts a complete record (optional fields may be absent)', () => {
    expect(validateBenchmarkRecord(validRecord())).toEqual([]);
    const r = validRecord();
    delete r.shielding.arealDensity_gcm2;
    delete r.shielding.material;
    expect(validateBenchmarkRecord(r)).toEqual([]);
    const dig = validRecord();
    dig.source.extraction = 'digitized';
    dig.source.digitizationUncertainty = 0.01;
    expect(validateBenchmarkRecord(dig)).toEqual([]);
  });

  it('flags a non-object', () => {
    expect(validateBenchmarkRecord(null).length).toBeGreaterThan(0);
    expect(validateBenchmarkRecord('D = 0.3').length).toBeGreaterThan(0);
  });

  const required = ['id', 'mission', 'detector', 'period', 'quantity', 'value', 'sigma', 'units', 'medium', 'shielding', 'source', 'status'];
  for (const k of required) {
    it(`flags missing ${k}`, () => {
      const r = validRecord();
      delete r[k];
      expect(validateBenchmarkRecord(r).length).toBeGreaterThan(0);
    });
  }

  for (const k of ['citation', 'doi', 'page', 'tableOrFigure', 'extraction']) {
    it(`flags missing source.${k}`, () => {
      const r = validRecord();
      delete r.source[k];
      expect(validateBenchmarkRecord(r).length).toBeGreaterThan(0);
    });
  }

  for (const k of ['startUtc', 'endUtc']) {
    it(`flags missing period.${k}`, () => {
      const r = validRecord();
      delete r.period[k];
      expect(validateBenchmarkRecord(r).length).toBeGreaterThan(0);
    });
  }

  it('flags missing shielding.description', () => {
    const r = validRecord();
    delete r.shielding.description;
    expect(validateBenchmarkRecord(r).length).toBeGreaterThan(0);
  });

  it('flags values outside the declared unions and non-numeric numbers', () => {
    const cases: Array<(r: Record<string, any>) => void> = [
      (r) => (r.quantity = 'X'),
      (r) => (r.status = 'final'),
      (r) => (r.source.extraction = 'guessed'),
      (r) => (r.value = '0.3'),
      (r) => (r.value = NaN),
      (r) => (r.sigma = 'small'),
    ];
    for (const mutate of cases) {
      const r = validRecord();
      mutate(r);
      expect(validateBenchmarkRecord(r).length, JSON.stringify(r)).toBeGreaterThan(0);
    }
  });
});

describe('scripts/validate_benchmark.ts without a data file', () => {
  it('prints «нет данных» and exits with code 0', () => {
    const id = 'no-such-id-test';
    // execFileSync throws on a non-zero exit code, so reaching the assertions means exit 0.
    const out = execFileSync('npx', ['tsx', 'scripts/validate_benchmark.ts', `--id=${id}`], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      timeout: 60_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    expect(out).toContain('нет данных');
    expect(out).toContain(`data/benchmarks/${id}.ts`);
  }, 60_000);
});

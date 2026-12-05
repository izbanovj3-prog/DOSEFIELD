/**
 * Every evidence/daryn/NN_<name>/results.json present in the tree (globbed at test time; none is fine)
 * passes the §2 schema, sits in the folder named by its id and carries the §6 summary keys of its
 * analysis. evidence/daryn/hypotheses.json, when present, lists H0, P1, P2, P3 with valid verdicts.
 * Also the static part of the §4 hypotheses contract.
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT, preregCommitOf, validateAnalysisResult } from '../../src/validation/experimentLog.js';
import { evaluateAll, HYPOTHESES, VERDICT_RU, type Verdict } from '../../src/validation/hypotheses.js';
import { preregHistoryProblem, REQUIRE_HISTORY } from './gitHistory.js';

const DARYN = join(REPO_ROOT, 'evidence', 'daryn');
const VERDICTS: Verdict[] = ['confirmed', 'falsified', 'no-data'];

const MATERIALS = ['aluminum', 'polyethylene', 'water', 'hydrogen', 'methane'];
const T_VALUES = [5, 10, 20, 30, 40];
const SOBOL_OUT = ['H', 'D', 'Q'];
const SOBOL_IN = ['flux', 'tissue', 'shield', 'W', 't'];

type Kind = 'number' | 'string' | 'boolean' | 'any';
interface Spec {
  keys: Record<string, Kind>;
  /** key patterns that must match at least `min` keys */
  patterns?: Array<{ re: RegExp; min: number; kind: Kind }>;
  exact?: Record<string, number | string | boolean>;
}

/** ARCHITECTURE.md §6, column «обязательные ключи summary». */
function requiredSummary(id: string): Spec | null {
  const k = (names: string[], kind: Kind): Record<string, Kind> => Object.fromEntries(names.map((n) => [n, kind]));
  switch (id) {
    case '01_pstar_stats':
      return {
        keys: {
          ...k(['maxAbsPct_ge10', 'maxAbsPct_all', 'maxEnergyMeV_ge10'], 'number'),
          maxMaterial_ge10: 'string',
          slopeNegativeAll: 'boolean',
          ...k(
            MATERIALS.flatMap((m) =>
              ['slope', 'slopeLo', 'slopeHi', 'r2', 'bias_lo', 'mae_lo', 'rmse_lo', 'bias_hi', 'mae_hi', 'rmse_hi'].map((s) => `${m}_${s}`),
            ),
            'number',
          ),
        },
      };
    case '02_ranking_robustness':
      return {
        keys: {
          ...k(['n', 'seed', 'minPreservedFraction_independent', 'minPreservedFraction_common', 'worstT_independent'], 'number'),
          verdictScenario: 'string',
          worstPair_independent: 'string',
          ...k(['independent', 'common'].flatMap((s) => T_VALUES.map((t) => `preserved_${s}_t${t}`)), 'number'),
          p1Holds: 'boolean',
        },
        exact: { verdictScenario: 'independent' },
      };
    case '03_mc_deficit':
      return {
        keys: {
          ...k(
            [
              'n', 'seed', 'maxD_mc_correlated', 'maxD_mc_independent', 'p95D_mc_correlated', 'p95D_mc_independent', 'centralD',
              'nAtOrAboveMeasured_mc', 'maxD_family_primaries', 'maxD_family_fragmentation', 'nFamilyAtOrAboveMeasured', 'measuredD',
            ],
            'number',
          ),
          p2Holds: 'boolean',
        },
        exact: { measuredD: 0.458 },
      };
    case '04_sobol':
      return {
        keys: {
          ...k(
            SOBOL_OUT.flatMap((o) => [
              ...SOBOL_IN.flatMap((i) => ['', '_lo', '_hi'].flatMap((suf) => [`${o}_S_${i}${suf}`, `${o}_ST_${i}${suf}`])),
              `${o}_sumS`,
            ]),
            'number',
          ),
          N: 'number',
          seed: 'number',
          fluxScenario: 'string',
          topInputH: 'string',
          ishigamiCheckPassed: 'boolean',
        },
      };
    case '05_repeatability':
      return {
        keys: k(
          [
            'reproduceNonProvenanceDiffs', 'medianH_relSpreadPct', 'halfWidth_spreadPP', 'quantile_p16_relChangePct_2000to4000',
            'quantile_p84_relChangePct_2000to4000', 'grid_H_pd100_vs_finest_pct',
          ],
          'number',
        ),
        patterns: [
          { re: /^medianH_seed_\d+$/, min: 3, kind: 'number' },
          { re: /^halfWidth68H_seed_\d+$/, min: 3, kind: 'number' },
        ],
        exact: { reproduceNonProvenanceDiffs: 0 },
      };
    case '06_deficit_budget':
      return {
        keys: {
          ...k(
            ['model', 'neutronMeasured', 'neutronExtrapolated', 'mcP95Increment', 'geometryIncrement', 'explained', 'residual', 'measured', 'deficit', 'residualShareOfDeficit'],
            'number',
          ),
          residualHolds: 'boolean',
        },
      };
    case '07_perf_bench':
      return {
        keys: {
          ...k(['point_median_ms', 'point_iqr_ms', 'curve_median_ms', 'curve_iqr_ms', 'mcSample_median_ms', 'mcSample_iqr_ms', 'repeats'], 'number'),
          cpu: 'string',
          curveUnder1s: 'boolean',
        },
      };
    default:
      return null; // 08_second_measurement: no folder until there are data; no key list in §6
  }
}

const resultDirs = existsSync(DARYN)
  ? readdirSync(DARYN, { withFileTypes: true })
      .filter((d) => d.isDirectory() && /^\d{2}_/.test(d.name) && existsSync(join(DARYN, d.name, 'results.json')))
      .map((d) => d.name)
      .sort()
  : [];

describe('evidence/daryn/NN_*/results.json', () => {
  it(`found ${resultDirs.length} result file(s): ${resultDirs.join(', ') || 'none yet'}`, () => {
    for (const d of resultDirs) expect(d).toMatch(/^\d{2}_[a-z0-9_]+$/);
  });

  const historyProblem = preregHistoryProblem(REPO_ROOT);

  for (const dir of resultDirs) {
    describe(dir, () => {
      const r = JSON.parse(readFileSync(join(DARYN, dir, 'results.json'), 'utf8')) as Record<string, any>;

      it('passes validateAnalysisResult', () => {
        expect(validateAnalysisResult(r)).toEqual([]);
      });

      it('its id equals the folder name and has a pre-registration', () => {
        expect(r.id).toBe(dir);
        expect(existsSync(join(REPO_ROOT, 'prereg', `${dir}.md`))).toBe(true);
      });

      it.skipIf(historyProblem !== null && !REQUIRE_HISTORY)(
        `preregCommit is the commit that created prereg/${dir}.md${historyProblem ? ` (SKIPPED: ${historyProblem})` : ''}`,
        () => {
          expect(r.preregCommit).toBe(preregCommitOf(dir));
        },
      );

      const spec = requiredSummary(dir);
      it.skipIf(spec === null)('has the §6 summary keys with the right types', () => {
        const s = r.summary as Record<string, unknown>;
        const problems: string[] = [];
        for (const [key, kind] of Object.entries(spec!.keys)) {
          if (!(key in s)) problems.push(`missing ${key}`);
          else if (kind !== 'any' && typeof s[key] !== kind) problems.push(`${key}: ${typeof s[key]}, expected ${kind}`);
        }
        for (const p of spec!.patterns ?? []) {
          const hits = Object.keys(s).filter((key) => p.re.test(key));
          if (hits.length < p.min) problems.push(`${p.re}: ${hits.length} key(s), expected ≥ ${p.min}`);
          for (const h of hits) if (typeof s[h] !== p.kind) problems.push(`${h}: expected ${p.kind}`);
        }
        for (const [key, v] of Object.entries(spec!.exact ?? {})) if (s[key] !== v) problems.push(`${key} = ${String(s[key])}, expected ${String(v)}`);
        expect(problems).toEqual([]);
      });
    });
  }
});

describe('hypotheses (ARCHITECTURE.md §4)', () => {
  it('HYPOTHESES are H0, P1, P2, P3; only H0 is post hoc and has no prereg file', () => {
    expect(HYPOTHESES.map((h) => h.id)).toEqual(['H0', 'P1', 'P2', 'P3']);
    for (const h of HYPOTHESES) {
      expect(h.posthoc, h.id).toBe(h.id === 'H0');
      if (h.id === 'H0') expect(h.preregFile).toBeNull();
      else {
        expect(h.preregFile, h.id).toMatch(/^prereg\/\d{2}_[a-z0-9_]+\.md$/);
        expect(existsSync(join(REPO_ROOT, h.preregFile!)), h.preregFile!).toBe(true);
      }
      for (const text of [h.statement, h.prediction, h.falsifiedIf]) expect(text.trim().length, h.id).toBeGreaterThan(0);
    }
    expect(HYPOTHESES.find((h) => h.id === 'P1')!.preregFile).toBe('prereg/02_ranking_robustness.md');
    expect(HYPOTHESES.find((h) => h.id === 'P2')!.preregFile).toBe('prereg/03_mc_deficit.md');
    expect(HYPOTHESES.find((h) => h.id === 'P3')!.preregFile).toBe('prereg/08_second_measurement.md');
  });

  it('VERDICT_RU', () => {
    expect(VERDICT_RU).toEqual({ confirmed: 'подтверждена', falsified: 'опровергнута', 'no-data': 'нет данных' });
  });

  it('official verdicts (no recomputation) are valid; P3 is «нет данных» while there is no 08 evidence', () => {
    const all = evaluateAll({ repoRoot: REPO_ROOT, quick: false });
    expect(all.map((h) => h.id)).toEqual(['H0', 'P1', 'P2', 'P3']);
    for (const h of all) expect(VERDICTS, h.id).toContain(h.outcome.verdict);
    const has08 = existsSync(DARYN) && readdirSync(DARYN).some((n) => n.startsWith('08_'));
    if (!has08) expect(all.find((h) => h.id === 'P3')!.outcome.verdict).toBe('no-data');
  });

  const hjson = join(DARYN, 'hypotheses.json');
  it.skipIf(!existsSync(hjson))('evidence/daryn/hypotheses.json lists H0, P1, P2, P3 with valid verdicts', () => {
    const arr = JSON.parse(readFileSync(hjson, 'utf8')) as Array<Record<string, any>>;
    expect(Array.isArray(arr)).toBe(true);
    expect(arr.map((h) => h.id)).toEqual(['H0', 'P1', 'P2', 'P3']);
    for (const h of arr) {
      expect(VERDICTS, h.id).toContain(h.verdict);
      expect(h.verdictRu, h.id).toBe(VERDICT_RU[h.verdict as Verdict]);
      expect(h.posthoc, h.id).toBe(h.id === 'H0');
      for (const f of ['statement', 'prediction', 'falsifiedIf', 'value']) expect(typeof h[f], `${h.id}.${f}`).toBe('string');
      expect('preregFile' in h && 'preregCommit' in h && 'details' in h, h.id).toBe(true);
      if (h.id !== 'H0') expect(h.preregCommit, h.id).toMatch(/^[0-9a-f]{40}$/);
    }
  });
});

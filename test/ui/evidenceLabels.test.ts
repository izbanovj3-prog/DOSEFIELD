/**
 * What each public label may claim (audit remediation, 2026-12-27). Five kinds of evidence are kept
 * apart, the П2 test is not read as proof of a cause, and the exported report shows the absorbed dose
 * next to the dose equivalent.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from '../../src/validation/experimentLog.js';
import { computeValidationSummary } from '../../src/validation/validationSummary.js';
import { EN } from '../../src/ui/i18n/en.js';
import { RU } from '../../src/ui/i18n/ru.js';

const rd = (p: string): string => readFileSync(join(REPO_ROOT, p), 'utf8');
const HTML = rd('index.html');
const MAIN = rd('src/ui/main.ts');
const EVIDENCE = rd('src/ui/evidence.ts');
const DICTS = { EN, RU } as const;
const fill = (s: string, v: Record<string, string>): string => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k]!);

describe('validation page: five kinds of evidence', () => {
  it('no group is called physics validation; the experimental one reads "not established" and is never set by code', () => {
    for (const d of Object.values(DICTS)) expect(d['ws.val.phys.h']).toMatch(/NIST PSTAR/);
    expect(EN['ws.val.phys.h']).not.toMatch(/validat/i);
    expect(RU['ws.val.phys.h']).not.toMatch(/валидац/i);
    expect(HTML).toMatch(/id="stateExp" data-state="none" data-i18n="ws\.state\.none"/);
    expect(MAIN).not.toMatch(/setGroupState\('stateExp'/);
  });

  it('the material order (reference: the model itself) counts as numerical verification, not as reference data', () => {
    expect(HTML.indexOf('id="valOrder"')).toBeGreaterThan(HTML.indexOf('id="vgNumH"'));
    expect(HTML.indexOf('id="valOrder"')).toBeLessThan(HTML.indexOf('id="vgPhysH"'));
    expect(MAIN).toMatch(/\$\('valOrder'\)\.replaceChildren\(rankRow/);
    expect(MAIN).toMatch(/setGroupState\('statePhys', d\.nist\.maxSolidPct <= PSTAR_UI_TOL_PCT \? 'pass' : 'fail'\)/);
    expect(MAIN).toMatch(/setGroupState\('stateNum', orderOk && /);
  });

  it('the RAD benchmark shows the ratio in a neutral label, never a pass or "within 2×"', () => {
    expect(MAIN).toMatch(/label\.dataset\.state = 'bench';\s+label\.textContent = tf\('ws\.state\.rad', \{ r: r\.ratioD\.toFixed\(2\) \}\)/);
    expect(MAIN).not.toMatch(/setGroupState\('stateRad', [^)]*(pass|fail)/);
    expect(MAIN).not.toMatch(/within2x/);
    expect(EN['ws.state.rad']).toMatch(/\{r\}× — experimental validation not established/);
    expect(RU['ws.state.rad']).toMatch(/\{r\}× — экспериментальная валидация отсутствует/);
    for (const d of Object.values(DICTS)) for (const [k, v] of Object.entries(d)) expect(v, k).not.toMatch(/(within|в пределах)\s+~?2×/i);
  });
});

describe('П2: the test result is not the cause', () => {
  const hyp = (JSON.parse(rd('evidence/daryn/hypotheses.json')) as { id: string; statement: string; verdictRu: string }[]).find((h) => h.id === 'P2')!;

  it('the registered text and the verdict are shown as recorded', () => {
    expect(hyp.statement).toContain('недостающая физика');
    expect(hyp.verdictRu).toBe('подтверждена');
    expect(EVIDENCE).toContain('text: h.statement');
    expect(EVIDENCE).toContain('text: h.verdictRu');
  });

  it('notes beside them say what was tested and that the cause is not established', () => {
    expect(EVIDENCE).toMatch(/h\.id === 'P2' \? keys\.map/);
    expect(EVIDENCE).toMatch(/notes\('evidence\.P2\.test', 'evidence\.P2\.cause'\)/);
    expect(EN['evidence.P2.cause']).toContain('not established');
    expect(RU['evidence.P2.cause']).toContain('не установлена');
    expect(EN['val.pre.P2.p']).toContain('does not show what causes the gap');
    expect(RU['val.pre.P2.p']).toContain('не показывает');
  });
});

describe('exported text report: the MSL/RAD comparison', () => {
  const v = computeValidationSummary();
  const { model: m, measured: r, ratioD, ratioH, ratioQ } = v.rad;
  const s = v.radSigma;

  it('gives absorbed dose, dose equivalent and mean quality with their ratios, in both languages', () => {
    for (const d of Object.values(DICTS)) {
      const D = fill(d['report.cmp.D']!, { m: m.D.toFixed(3), r: r.D.toFixed(3), s: s.D.toFixed(3), q: ratioD.toFixed(2) });
      const H = fill(d['report.cmp.H']!, { m: m.H.toFixed(3), r: r.H.toFixed(2), s: s.H.toFixed(2), q: ratioH.toFixed(2) });
      const Q = fill(d['report.cmp.Q']!, { m: m.Q.toFixed(2), r: r.Q.toFixed(2), s: s.Q.toFixed(2), q: ratioQ.toFixed(2) });
      expect(D.match(/\d+\.\d+/g)).toEqual(['0.264', '0.458', '0.032', '0.58']);
      expect(H.match(/\d+\.\d+/g)).toEqual(['1.318', '1.75', '0.30', '0.75']);
      expect(Q.match(/\d+\.\d+/g)).toEqual(['5.00', '3.82', '0.25', '1.31']);
    }
    expect(((r.D - m.D) / s.D).toFixed(1)).toBe('6.1');
  });

  it('prints them, absorbed dose first, with the version, the conditions and the limits of the comparison', () => {
    const body = MAIN.slice(MAIN.indexOf('function buildReportText'), MAIN.indexOf("L.push('DOSEFIELD - https"));
    const keys = ['version', 'missing', 'cmp.h', 'cmp.setup', 'cmp.D', 'cmp.H', 'cmp.Q', 'cmp.sigma', 'cmp.offset', 'cmp.si', 'cmp.missing'];
    const at = keys.map((k) => body.indexOf(`'report.${k}'`));
    expect(at.every((i) => i > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(EN['report.cmp.offset']).toContain('does not validate the dose prediction');
    expect(RU['report.cmp.offset']).toContain('не подтверждает расчёт дозы');
    expect(EN['report.cmp.missing']!.replace(/\n/g, ' ')).toContain('Secondary charged particles may contribute substantially; their share is not established.');
  });
});

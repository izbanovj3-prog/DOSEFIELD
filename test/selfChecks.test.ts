/**
 * The five live self-checks shown in the app (src/ui/selfChecks.ts) are the same function the
 * worker runs, so CI now checks what the user sees. Every check must pass across the W range the
 * UI allows, and each must be a check that can fail (no arithmetic identity).
 */
import { describe, it, expect } from 'vitest';
import { runSelfChecks, ZERO_THICKNESS_TOL, PSTAR_GATE_PCT } from '../src/ui/selfChecks.js';
import { computeNistStoppingSummary } from '../src/validation/validationSummary.js';

describe('live self-checks (src/ui/selfChecks.ts)', () => {
  for (const W of [0, 47.5, 130]) {
    it(`all five pass at W = ${W}`, () => {
      const checks = runSelfChecks(W);
      expect(checks).toHaveLength(5);
      for (const c of checks) expect(c.pass, `${c.name}: ${c.detail}`).toBe(true);
    });
  }

  it('none of the checks is an arithmetic identity (the two old ones are gone)', () => {
    const names = runSelfChecks(0).map((c) => c.name);
    expect(names).not.toContain('Dose–duration linearity');
    expect(names).not.toContain('Unit consistency (mSv/day × days = mSv)');
    expect(names).toContain('Zero thickness = free space');
    expect(names).toContain('Stopping power within PSTAR tolerance');
  });

  it('thresholds match the gates used elsewhere and leave real margin', () => {
    expect(PSTAR_GATE_PCT).toBe(2.5); // the ≥ 10 MeV gate of test/physics.test.ts
    expect(computeNistStoppingSummary().maxSolidPct).toBeLessThan(PSTAR_GATE_PCT);
    expect(ZERO_THICKNESS_TOL).toBe(1e-3); // measured ≤ 1.7e-4 over W = 0…130
  });
});

/**
 * P2 (prereg/03_mc_deficit.md): can input uncertainty or a plausible spread of shield depths
 * reach the measured MSL/RAD absorbed dose 0.458 mGy/day?
 *
 * Part A — the Monte-Carlo input study of evidence/uq_mc/ASSUMPTIONS.md, unchanged, with a new
 * seed: `buildRadMcConfig` builds exactly the configuration scripts/uq_monte_carlo.ts builds and
 * `runMonteCarlo` samples it.
 * Part B — the 10-member solid-angle family of evidence/shell_distribution/ASSUMPTIONS.md in both
 * modes, through `tabulateShellDose` / `familyWeights` / `applyWeights` (Simpson).
 *
 * No new physics and no new constants; nothing here changes a reported number.
 */
import { runMonteCarlo, quantile, FLUX_SIGMA_BY_GROUP, type McConfig, type FluxGroup } from './monteCarlo.js';
import { tabulateShellDose, familyWeights, applyWeights, type Mode } from './shieldingDistribution.js';
import { computeNistStoppingSummary } from './validationSummary.js';
import { computeRadComparison } from '../dose/radComparison.js';
import { RAD_CRUISE } from '../../data/rad/zeitlin2013.js';
import {
  W_CRUISE_2012,
  W_CRUISE_2012_UNMASKED,
  W_CRUISE_FULL,
  W_CRUISE_FULL_UNMASKED,
} from '../../data/gcr/matthia2013.js';

/** The uq_mc configuration (evidence/uq_mc/ASSUMPTIONS.md) with the given seed and sample size. */
export function buildRadMcConfig(seed: number, n: number): McConfig {
  const implRel = computeNistStoppingSummary().maxSolidPct / 100;
  const sigmaStop = Math.hypot(0.04, implRel);
  const Ws = [W_CRUISE_2012, W_CRUISE_2012_UNMASKED, W_CRUISE_FULL, W_CRUISE_FULL_UNMASKED];
  return {
    seed,
    n,
    sigmaTissue: sigmaStop,
    sigmaShield: sigmaStop,
    W: [Math.min(...Ws), Math.max(...Ws)],
    t: [RAD_CRUISE.shielding_low, RAD_CRUISE.shielding_gcm2, RAD_CRUISE.shielding_high],
    fluxSigma: { ...FLUX_SIGMA_BY_GROUP } as Record<FluxGroup, number>,
    vary: { flux: true, tissue: true, shield: true, W: true, t: true },
    centralW: W_CRUISE_2012,
    centralT: RAD_CRUISE.shielding_gcm2,
  };
}

/** The family grid of evidence/shell_distribution/ASSUMPTIONS.md. */
export const FAMILY_F = [0.5, 0.6, 0.7, 0.8, 0.9] as const;
export const FAMILY_TL = [1, 5] as const;

export interface FamilyMember {
  mode: string;
  f: number;
  tL: number;
  D: number;
}

export interface McDeficitResult {
  n: number;
  seed: number;
  centralD: number;
  measuredD: number;
  maxD: { correlated: number; independent: number };
  p95D: { correlated: number; independent: number };
  medianD: { correlated: number; independent: number };
  /** samples with D ≥ measured, over both flux scenarios (2·n samples) */
  nAtOrAboveMeasured: number;
  nAtOrAboveMeasuredByScenario: { correlated: number; independent: number };
  family: {
    maxD_primaries: number;
    maxD_fragmentation: number;
    nAtOrAboveMeasured: number;
    members: FamilyMember[];
    /** D of the uniform 16 g/cm² shell from the same primaries table (the geometry reference) */
    uniform16D_primaries: number;
    W: number;
  } | null;
}

/** Family members in both modes at the headline W (deterministic). */
export function runShellFamily(W: number = W_CRUISE_2012): NonNullable<McDeficitResult['family']> {
  const members: FamilyMember[] = [];
  let uniform16D_primaries = NaN;
  for (const mode of ['primaries', 'fragmentation'] as Mode[]) {
    const tab = tabulateShellDose(mode, W);
    if (mode === 'primaries') uniform16D_primaries = tab.D[Math.round(RAD_CRUISE.shielding_gcm2 / tab.step)]!;
    for (const tL of FAMILY_TL) for (const f of FAMILY_F) members.push({ mode, f, tL, D: applyWeights(tab, familyWeights(tab, f, tL, 'simpson')).D });
  }
  const measured = RAD_CRUISE.doseRate_mGy_day;
  const maxOf = (mode: string) => Math.max(...members.filter((m) => m.mode === mode).map((m) => m.D));
  return {
    maxD_primaries: maxOf('primaries'),
    maxD_fragmentation: maxOf('fragmentation'),
    nAtOrAboveMeasured: members.filter((m) => m.D >= measured).length,
    members,
    uniform16D_primaries,
    W,
  };
}

export function runMcDeficit(opts: { seed: number; n: number; includeFamily: boolean }): McDeficitResult {
  const cfg = buildRadMcConfig(opts.seed, opts.n);
  const mc = runMonteCarlo(cfg);
  const measuredD = RAD_CRUISE.doseRate_mGy_day;
  const stat = (xs: number[]) => {
    const s = [...xs].sort((a, b) => a - b);
    return { max: s[s.length - 1]!, p95: quantile(s, 0.95), median: quantile(s, 0.5), nAbove: xs.filter((d) => d >= measuredD).length };
  };
  const c = stat(mc.correlated.D);
  const i = stat(mc.independent.D);
  return {
    n: opts.n,
    seed: opts.seed,
    centralD: computeRadComparison().model.D,
    measuredD,
    maxD: { correlated: c.max, independent: i.max },
    p95D: { correlated: c.p95, independent: i.p95 },
    medianD: { correlated: c.median, independent: i.median },
    nAtOrAboveMeasured: c.nAbove + i.nAbove,
    nAtOrAboveMeasuredByScenario: { correlated: c.nAbove, independent: i.nAbove },
    family: opts.includeFamily ? runShellFamily() : null,
  };
}

/** P2 holds: no Monte-Carlo sample and no family member reaches the measured D. */
export function p2HoldsFrom(r: McDeficitResult): boolean {
  const mcOk = Math.max(r.maxD.correlated, r.maxD.independent) < r.measuredD;
  const famOk = r.family === null ? false : Math.max(r.family.maxD_primaries, r.family.maxD_fragmentation) < r.measuredD;
  return mcOk && famOk;
}

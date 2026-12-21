// Section 7.7: evidence fusion on the held-out seeds (21 to 25). Each twin pair is one
// observation: the outcome is 1 for a vulnerable twin and 0 for a fixed twin. The evidence is
// whether the entry's own lane 0 check fires: a firing is scored with the calibration
// likelihood ratio of section 7.7, an absence with the complement ratio
// ((s - f + 1) / (s + 1)) / ((t - g + 1) / (t + 1)).

import type { LaneZeroCheck } from '../checks/check.js';
import { LANE_ZERO_CHECKS } from '../checks/registry.js';
import { compareCodeUnits } from '../core/text.js';
import type { RecallRow, RecallMatrix } from '../core/types.js';
import { HELD_OUT_SEEDS, reportedBy, reportsOnlyTheSeededFlaw } from './recall.js';
import { generateTwin } from './twins.js';

export interface FusionScore {
  /** One observation per held-out twin: a vulnerable one and a fixed one for every seed. */
  observations: number;
  /** The mean of (P - outcome)^2 over the observations. */
  brier: number;
  entries: number;
  seeds: { from: number; to: number };
}

function firingRatio(row: RecallRow): number {
  return ((row.found + 1) / (row.seeded + 1)) / ((row.findingsOnFixed + 1) / (row.fixedTwins + 1));
}

function absenceRatio(row: RecallRow): number {
  return (
    ((row.seeded - row.found + 1) / (row.seeded + 1)) /
    ((row.fixedTwins - row.findingsOnFixed + 1) / (row.fixedTwins + 1))
  );
}

/** Read a calibration row out of the recall matrix. */
function rowFor(matrix: RecallMatrix, catalogId: string): RecallRow {
  const row = matrix.rows.find((candidate) => candidate.catalogId === catalogId && candidate.lane === 0);
  if (row === undefined) throw new RangeError(`No lane 0 row in the recall matrix for ${catalogId}.`);
  return row;
}

/**
 * The Brier score of evidence fusion on the held-out seeds: mean((P - outcome)^2) over every
 * twin of every built check. The probability is the fused posterior P = LR / (1 + LR) at the
 * uncalibrated prior of 0.5, where LR is the firing ratio when the check fires on that twin
 * and the absence ratio when it does not.
 */
export function heldOutBrier(matrix: RecallMatrix, checks: readonly LaneZeroCheck[] = LANE_ZERO_CHECKS): FusionScore {
  const ordered = [...checks].sort((a, b) => compareCodeUnits(a.catalogId, b.catalogId));
  let total = 0;
  let observations = 0;
  for (const check of ordered) {
    const row = rowFor(matrix, check.catalogId);
    const fire = firingRatio(row);
    const absent = absenceRatio(row);
    for (let seed = HELD_OUT_SEEDS.from; seed <= HELD_OUT_SEEDS.to; seed += 1) {
      const pair = generateTwin(check.catalogId, seed);
      const firedOnVulnerable = reportsOnlyTheSeededFlaw(reportedBy(check, pair.vulnerable), pair.manifest);
      const firedOnFixed = reportedBy(check, pair.fixed).length > 0;
      for (const [fired, outcome] of [
        [firedOnVulnerable, 1],
        [firedOnFixed, 0],
      ] as const) {
        const ratio = fired ? fire : absent;
        const probability = ratio / (1 + ratio);
        total += (probability - outcome) ** 2;
        observations += 1;
      }
    }
  }
  return {
    observations,
    brier: Math.round((total / observations) * 1e6) / 1e6,
    entries: ordered.length,
    seeds: { ...HELD_OUT_SEEDS },
  };
}

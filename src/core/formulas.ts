// The formulas of section 7 of the specification that the foundation uses.
// Everything in this module is plain arithmetic: no randomness, no clock and no transcendental
// function. Section 7.2's sibling surprise uses Math.log2 in src/graph/siblings.ts, as that
// formula requires.

import type { FindingLabel, Lane } from './types.js';

/** Section 7.11: the `probable` threshold. Pending calibration. */
export const PROBABLE_THRESHOLD = 0.5;

/** Section 7.7: every prior is 0.5 until the prevalence track produces measured base rates. */
export const UNCALIBRATED_PRIOR = 0.5;

export interface DetectorCounts {
  seeded: number; // vulnerable twins
  found: number; // vulnerable twins on which the detector fired
  fixedTwins: number; // fixed twins
  findingsOnFixed: number; // fixed twins on which the detector fired
}

/**
 * Section 7.7: LR = P(fires | real) / P(fires | not real), counted on the calibration seeds
 * with one added to every count, so that no ratio is zero or infinite.
 */
export function likelihoodRatio(counts: DetectorCounts): number {
  const firesWhenReal = (counts.found + 1) / (counts.seeded + 1);
  const firesWhenNotReal = (counts.findingsOnFixed + 1) / (counts.fixedTwins + 1);
  return firesWhenReal / firesWhenNotReal;
}

/**
 * Section 7.7: logit(P) = logit(prior) + Σ log(LR_i). Ratios from different lanes are
 * multiplied; within one lane only the largest ratio counts. Computed in odds form, which is
 * the same formula without logarithms.
 */
export function fuse(prior: number, ratiosByLane: ReadonlyMap<Lane, readonly number[]>): number {
  if (!(prior > 0 && prior < 1)) throw new RangeError('A prior must lie strictly between 0 and 1.');
  let odds = prior / (1 - prior);
  for (const lane of [0, 1, 2] as const) {
    const ratios = ratiosByLane.get(lane);
    if (ratios === undefined || ratios.length === 0) continue;
    let largest = 0;
    for (const ratio of ratios) {
      if (!(ratio > 0) || !Number.isFinite(ratio)) {
        throw new RangeError('A likelihood ratio must be positive and finite.');
      }
      if (ratio > largest) largest = ratio;
    }
    odds *= largest;
  }
  return odds / (1 + odds);
}

/** Section 2.2: the label of a finding. */
export function labelFor(probability: number, hasProof: boolean): FindingLabel {
  if (hasProof) return 'proven';
  return probability >= PROBABLE_THRESHOLD ? 'probable' : 'indicator';
}

/** Section 7.5: the 95% Wilson interval for a proportion `p` measured on `n` trials. */
export function wilsonInterval(p: number, n: number, z = 1.96): [number, number] {
  if (!(n > 0)) throw new RangeError('The Wilson interval needs at least one trial.');
  if (!(p >= 0 && p <= 1)) throw new RangeError('A proportion must lie between 0 and 1.');
  const z2 = z * z;
  const denominator = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denominator;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denominator;
  return [Math.max(0, center - half), Math.min(1, center + half)];
}

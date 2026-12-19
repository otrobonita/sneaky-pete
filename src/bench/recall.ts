// Counts the recall matrix of section 8.4 of the specification on the twin fixtures.

import { type LaneZeroCheck, subjectOf } from '../checks/check.js';
import { LANE_ZERO_CHECKS } from '../checks/registry.js';
import { derivedValues } from '../core/recall-matrix.js';
import { compareCodeUnits } from '../core/text.js';
import type { Catalog, RecallMatrix, RecallRow, TwinManifest } from '../core/types.js';
import { MemoryRepositoryView } from '../repo/memory-view.js';
import { TWIN_VARIANTS, generateTwin } from './twins.js';

/** Section 8.2: thresholds and likelihood ratios are set on these seeds. */
export const CALIBRATION_SEEDS = { from: 1, to: 20 } as const;
/** Section 8.2: used only to score calibration. Nothing is tuned on them. */
export const HELD_OUT_SEEDS = { from: 21, to: 25 } as const;

/** What one check reports on one tree, as subject and line. */
export function reportedBy(check: LaneZeroCheck, files: ReadonlyMap<string, string>): { subject: string; line: number }[] {
  return check
    .run(new MemoryRepositoryView(files))
    .detections.map((detection) => ({ subject: subjectOf(detection), line: detection.line }));
}

/** True when a check reports the seeded flaw of a manifest and nothing else. */
export function reportsOnlyTheSeededFlaw(
  reported: readonly { subject: string; line: number }[],
  manifest: TwinManifest,
): boolean {
  const only = reported[0];
  return (
    reported.length === 1 &&
    only !== undefined &&
    only.subject === manifest.subject &&
    only.line === manifest.location.startLine
  );
}

/** One row: the entry's own check on the entry's own twins, for the given seeds. */
export function countRow(check: LaneZeroCheck, seeds: { from: number; to: number }): RecallRow {
  let seeded = 0;
  let found = 0;
  let fixedTwins = 0;
  let findingsOnFixed = 0;
  for (let seed = seeds.from; seed <= seeds.to; seed++) {
    const pair = generateTwin(check.catalogId, seed);
    seeded++;
    if (reportsOnlyTheSeededFlaw(reportedBy(check, pair.vulnerable), pair.manifest)) found++;
    fixedTwins++;
    if (reportedBy(check, pair.fixed).length > 0) findingsOnFixed++;
  }
  const derived = derivedValues({ seeded, found, fixedTwins, findingsOnFixed });
  return {
    catalogId: check.catalogId,
    lane: 0,
    seeded,
    found,
    recall: derived.recall,
    recallInterval: derived.recallInterval,
    fixedTwins,
    findingsOnFixed,
    falsePositiveRate: derived.falsePositiveRate,
    likelihoodRatio: derived.likelihoodRatio,
  };
}

/** The recall matrix for every built check that has twins, counted on the calibration seeds. */
export function countRecallMatrix(
  catalog: Catalog,
  checks: readonly LaneZeroCheck[] = LANE_ZERO_CHECKS,
  seeds: { from: number; to: number } = CALIBRATION_SEEDS,
): RecallMatrix {
  const rows = checks
    .filter((check) => TWIN_VARIANTS[check.catalogId] !== undefined)
    .map((check) => countRow(check, seeds))
    .sort((a, b) => compareCodeUnits(a.catalogId, b.catalogId) || a.lane - b.lane);
  return {
    version: 'sneaky-pete.recall.v1',
    catalogVersion: catalog.catalogVersion,
    seeds: { from: seeds.from, to: seeds.to },
    rows,
  };
}

// The recall matrix contract of section 8.4 of the specification, as a validator.

import { roundSix } from './canonical.js';
import { likelihoodRatio, wilsonInterval } from './formulas.js';
import type { DetectorCounts } from './formulas.js';
import { compareCodeUnits } from './text.js';
import type { CatalogId, Lane, RecallMatrix, RecallRow } from './types.js';

export type DerivedValues = Pick<RecallRow, 'recall' | 'recallInterval' | 'falsePositiveRate' | 'likelihoodRatio'>;

/**
 * The values of a row that follow from its four counts: the two rates, the Wilson interval of
 * section 7.5 and the likelihood ratio of section 7.7, each rounded to six decimals. The bench
 * writes a row with this function and the validator checks a row against it, so a row cannot
 * hold a ratio its counts do not give.
 */
export function derivedValues(counts: DetectorCounts): DerivedValues {
  if (!(counts.seeded >= 1) || !(counts.fixedTwins >= 1)) {
    throw new RangeError('A row needs at least one vulnerable twin and one fixed twin.');
  }
  const recall = counts.found / counts.seeded;
  const interval = wilsonInterval(recall, counts.seeded);
  return {
    recall: roundSix(recall),
    recallInterval: [roundSix(interval[0]), roundSix(interval[1])],
    falsePositiveRate: roundSix(counts.findingsOnFixed / counts.fixedTwins),
    likelihoodRatio: roundSix(likelihoodRatio(counts)),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isRate(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= 1;
}

/** Checks a parsed recall matrix. An empty list means it is valid. */
export function validateRecallMatrix(value: unknown): string[] {
  if (!isRecord(value)) return ['The recall matrix must hold an object.'];
  const errors: string[] = [];
  if (value['version'] !== 'sneaky-pete.recall.v1') {
    errors.push('"version" must be sneaky-pete.recall.v1.');
  }
  if (typeof value['catalogVersion'] !== 'string') errors.push('"catalogVersion" must be a string.');
  const seeds = value['seeds'];
  if (!isRecord(seeds) || !isCount(seeds['from']) || !isCount(seeds['to']) || seeds['from'] > seeds['to']) {
    errors.push('"seeds" must hold whole numbers "from" and "to", in order.');
  }
  const rows = value['rows'];
  if (!Array.isArray(rows)) return [...errors, '"rows" must be a list.'];
  let previous = '';
  for (const item of rows) {
    if (!isRecord(item)) {
      errors.push('A row must be an object.');
      continue;
    }
    const row = item as Partial<RecallRow>;
    const id = String(row.catalogId);
    if (typeof row.catalogId !== 'string' || !/^SP-\d{2}$/.test(row.catalogId)) {
      errors.push(`A row has an unknown catalog identifier: ${id}.`);
    }
    if (row.lane !== 0 && row.lane !== 1 && row.lane !== 2) errors.push(`${id}: a lane must be 0, 1 or 2.`);
    const key = `${id}/${String(row.lane)}`;
    if (compareCodeUnits(key, previous) <= 0) {
      errors.push(`${id}: rows must be sorted by catalog identifier and lane, one per pair.`);
    }
    previous = key;
    for (const field of ['seeded', 'found', 'fixedTwins', 'findingsOnFixed'] as const) {
      if (!isCount(row[field])) errors.push(`${id}: "${field}" must be a whole, non-negative number.`);
    }
    if (isCount(row.seeded) && isCount(row.found) && row.found > row.seeded) {
      errors.push(`${id}: "found" cannot exceed "seeded".`);
    }
    if (isCount(row.fixedTwins) && isCount(row.findingsOnFixed) && row.findingsOnFixed > row.fixedTwins) {
      errors.push(`${id}: "findingsOnFixed" cannot exceed "fixedTwins".`);
    }
    for (const field of ['recall', 'falsePositiveRate'] as const) {
      if (!isRate(row[field])) errors.push(`${id}: "${field}" must lie between 0 and 1.`);
    }
    const interval: unknown = row.recallInterval;
    if (!Array.isArray(interval) || interval.length !== 2 || !isRate(interval[0]) || !isRate(interval[1])) {
      errors.push(`${id}: "recallInterval" must hold two values between 0 and 1.`);
    }
    const ratio = row.likelihoodRatio;
    if (typeof ratio !== 'number' || !(ratio > 0) || !Number.isFinite(ratio)) {
      errors.push(`${id}: "likelihoodRatio" must be positive and finite.`);
    }
    if (!isCount(row.seeded) || !isCount(row.found) || !isCount(row.fixedTwins) || !isCount(row.findingsOnFixed)) continue;
    if (row.seeded === 0 || row.fixedTwins === 0) {
      errors.push(`${id}: a row needs at least one vulnerable twin and one fixed twin.`);
      continue;
    }
    if (row.found > row.seeded || row.findingsOnFixed > row.fixedTwins) continue;
    // The derived values must be the ones the counts give. Otherwise a ratio could be raised
    // by hand, and with it the probability of every finding of that check.
    const derived = derivedValues({
      seeded: row.seeded,
      found: row.found,
      fixedTwins: row.fixedTwins,
      findingsOnFixed: row.findingsOnFixed,
    });
    if (row.recall !== derived.recall) {
      errors.push(`${id}: "recall" does not follow from "found" and "seeded".`);
    }
    if (!Array.isArray(interval) || interval[0] !== derived.recallInterval[0] || interval[1] !== derived.recallInterval[1]) {
      errors.push(`${id}: "recallInterval" is not the Wilson interval of "found" and "seeded".`);
    }
    if (row.falsePositiveRate !== derived.falsePositiveRate) {
      errors.push(`${id}: "falsePositiveRate" does not follow from "findingsOnFixed" and "fixedTwins".`);
    }
    if (ratio !== derived.likelihoodRatio) {
      errors.push(`${id}: "likelihoodRatio" does not follow from the four counts.`);
    }
  }
  return errors;
}

/** The row of one entry and lane, or null when the matrix has none. */
export function recallRowFor(matrix: RecallMatrix, catalogId: CatalogId, lane: Lane): RecallRow | null {
  return matrix.rows.find((row) => row.catalogId === catalogId && row.lane === lane) ?? null;
}

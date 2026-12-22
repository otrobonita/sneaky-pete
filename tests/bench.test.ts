// SP-ACC-008 and SP-ACC-009: recall, confidence intervals and the committed recall matrix.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  CALIBRATION_SEEDS,
  HELD_OUT_SEEDS,
  countRecallMatrix,
  countRow,
  reportedBy,
  reportsOnlyTheSeededFlaw,
} from '../src/bench/recall.js';
import { generateTwin } from '../src/bench/twins.js';
import type { LaneZeroCheck } from '../src/checks/check.js';
import { LANE_ZERO_CHECKS } from '../src/checks/registry.js';
import { ContentError, RECALL_MATRIX_FILE, parseRecallMatrix } from '../src/content/load.js';
import { canonicalize, toPrettyJson } from '../src/core/canonical.js';
import { derivedValues, recallRowFor, validateRecallMatrix } from '../src/core/recall-matrix.js';
import type { RecallMatrix } from '../src/core/types.js';
import { CATALOG, RECALL, ROOT } from './helpers.js';

const committed = readFileSync(join(ROOT, RECALL_MATRIX_FILE), 'utf8');

function copy(): RecallMatrix {
  return JSON.parse(committed) as RecallMatrix;
}

function errorsAfter(change: (matrix: RecallMatrix) => void): string[] {
  const matrix = copy();
  change(matrix);
  return validateRecallMatrix(matrix);
}

describe('the recall matrix', () => {
  it('is committed as a fresh count gives it (8.4)', () => {
    const fresh = countRecallMatrix(CATALOG);
    assert.equal(canonicalize(JSON.parse(committed)), canonicalize(fresh));
    assert.equal(committed.replace(/\r\n/g, '\n'), toPrettyJson(fresh));
    assert.deepEqual(validateRecallMatrix(JSON.parse(committed)), []);
    assert.equal(RECALL.catalogVersion, CATALOG.catalogVersion);
    assert.deepEqual(RECALL.seeds, { from: 1, to: 20 });
  });

  it('holds one lane 0 row per built check, counted on the calibration seeds', () => {
    assert.deepEqual(RECALL.rows.map((row) => [row.catalogId, row.lane]), LANE_ZERO_CHECKS.map((check) => [check.catalogId, 0]));
    assert.deepEqual(CALIBRATION_SEEDS, { from: 1, to: 20 });
    for (const row of RECALL.rows) {
      assert.equal(row.seeded, 20);
      assert.equal(row.fixedTwins, 20);
      assert.equal(row.recall, row.found / row.seeded);
      assert.equal(row.falsePositiveRate, row.findingsOnFixed / row.fixedTwins);
    }
    assert.equal(recallRowFor(RECALL, 'SP-16', 0)?.catalogId, 'SP-16');
    assert.equal(recallRowFor(RECALL, 'SP-16', 1), null);
    assert.equal(recallRowFor(RECALL, 'SP-35', 0), null);
  });

  it('finds the seeded flaw in every vulnerable twin and nothing in any fixed twin', () => {
    for (const row of RECALL.rows) {
      assert.equal(row.found, 20, row.catalogId);
      assert.equal(row.findingsOnFixed, 0, row.catalogId);
      assert.deepEqual(row.recallInterval, [0.83887, 1]);
      assert.equal(row.likelihoodRatio, 21);
    }
  });

  it('gives the same result on the held-out seeds, which nothing was tuned on (8.2)', () => {
    assert.deepEqual(HELD_OUT_SEEDS, { from: 21, to: 25 });
    for (const check of LANE_ZERO_CHECKS) {
      const row = countRow(check, HELD_OUT_SEEDS);
      assert.equal(row.seeded, 5);
      assert.equal(row.found, 5, check.catalogId);
      assert.equal(row.findingsOnFixed, 0, check.catalogId);
    }
  });

  it('counts a twin as found only when the check reports the seeded flaw and nothing else', () => {
    const pair = generateTwin('SP-41', 1);
    const { subject, location } = pair.manifest;
    const hit = { subject, line: location.startLine };
    assert.ok(reportsOnlyTheSeededFlaw([hit], pair.manifest));
    assert.ok(!reportsOnlyTheSeededFlaw([], pair.manifest));
    assert.ok(!reportsOnlyTheSeededFlaw([hit, { subject: 'other.ts#world-writable', line: 3 }], pair.manifest));
    assert.ok(!reportsOnlyTheSeededFlaw([{ subject, line: location.startLine + 1 }], pair.manifest));
    assert.ok(!reportsOnlyTheSeededFlaw([{ subject: `${subject}x`, line: location.startLine }], pair.manifest));
  });

  it('counts a check that reports nothing as a recall of zero, and one that reports everything as worthless', () => {
    const silent: LaneZeroCheck = {
      catalogId: 'SP-41',
      looksFor: 'nothing',
      historyNote: '',
      run: () => ({ detections: [], filesChecked: 0, skippedSynthetic: [], skippedOutOfScope: 0 }),
    };
    const silentRow = countRow(silent, CALIBRATION_SEEDS);
    assert.equal(silentRow.found, 0);
    assert.equal(silentRow.recall, 0);
    assert.deepEqual(silentRow.recallInterval, [0, 0.16113]);
    // It fires as rarely on flawed code as on fixed code, so its ratio says nothing: (1/21) / (1/21).
    assert.equal(silentRow.likelihoodRatio, 1);

    // A check that fires on half of the flawed twins and on no fixed twin: (11/21) / (1/21).
    const real41 = LANE_ZERO_CHECKS.find((check) => check.catalogId === 'SP-41');
    assert.ok(real41 !== undefined);
    let calls = 0;
    const half: LaneZeroCheck = {
      ...real41,
      // Each twin pair is two calls: the flawed tree, then the fixed one.
      run: (view) => (Math.floor(calls++ / 2) % 2 === 0 ? real41.run(view) : silent.run(view)),
    };
    const halfRow = countRow(half, CALIBRATION_SEEDS);
    assert.equal(halfRow.found, 10);
    assert.equal(halfRow.recall, 0.5);
    assert.equal(halfRow.likelihoodRatio, 11);

    // A check that flags the seeded line in both trees finds every flaw and is right about none.
    const real = LANE_ZERO_CHECKS.find((check) => check.catalogId === 'SP-41');
    assert.ok(real !== undefined);
    const loud: LaneZeroCheck = {
      ...real,
      run: (view) => {
        const outcome = real.run(view);
        const first = view.list('**')[0] ?? '';
        const always = { detector: 'always', file: first, line: 1, inHistory: false, detail: '', what: 'x', fix: 'y' };
        return { ...outcome, detections: outcome.detections.length > 0 ? outcome.detections : [always] };
      },
    };
    const loudRow = countRow(loud, CALIBRATION_SEEDS);
    assert.equal(loudRow.found, 20);
    assert.equal(loudRow.findingsOnFixed, 20);
    assert.equal(loudRow.falsePositiveRate, 1);
    assert.equal(loudRow.likelihoodRatio, 1);
  });

  it('reports what a check says about a tree as subject and line', () => {
    const pair = generateTwin('SP-42', 2);
    const check = LANE_ZERO_CHECKS.find((candidate) => candidate.catalogId === 'SP-42');
    assert.ok(check !== undefined);
    assert.deepEqual(reportedBy(check, pair.vulnerable), [{ subject: pair.manifest.subject, line: pair.manifest.location.startLine }]);
    assert.deepEqual(reportedBy(check, pair.fixed), []);
  });

  it('derives the rates, the interval and the ratio of a row from its four counts', () => {
    assert.deepEqual(derivedValues({ seeded: 20, found: 20, fixedTwins: 20, findingsOnFixed: 0 }), {
      recall: 1,
      recallInterval: [0.83887, 1],
      falsePositiveRate: 0,
      likelihoodRatio: 21,
    });
    assert.deepEqual(derivedValues({ seeded: 20, found: 10, fixedTwins: 20, findingsOnFixed: 1 }), {
      recall: 0.5,
      recallInterval: [0.299295, 0.700705],
      falsePositiveRate: 0.05,
      likelihoodRatio: 5.5,
    });
    assert.deepEqual(derivedValues({ seeded: 3, found: 1, fixedTwins: 7, findingsOnFixed: 7 }).likelihoodRatio, 0.5);
    assert.throws(() => derivedValues({ seeded: 0, found: 0, fixedTwins: 20, findingsOnFixed: 0 }), RangeError);
    assert.throws(() => derivedValues({ seeded: 20, found: 0, fixedTwins: 0, findingsOnFixed: 0 }), RangeError);

    // A row with other counts is accepted when its values are the ones those counts give.
    const counts = { seeded: 20, found: 10, fixedTwins: 20, findingsOnFixed: 1 };
    assert.deepEqual(errorsAfter((matrix) => Object.assign(matrix.rows.find((row) => row.catalogId === 'SP-16') ?? {}, counts, derivedValues(counts))), []);
  });

  it('sorts the rows, whatever order the checks come in', () => {
    const reversed = countRecallMatrix(CATALOG, [...LANE_ZERO_CHECKS].reverse());
    assert.deepEqual(reversed.rows.map((row) => row.catalogId), LANE_ZERO_CHECKS.map((check) => check.catalogId));
    assert.equal(canonicalize(reversed), canonicalize(countRecallMatrix(CATALOG)));
  });

  it('accepts the smallest row there can be: one vulnerable twin and one fixed twin', () => {
    assert.deepEqual(derivedValues({ seeded: 1, found: 1, fixedTwins: 1, findingsOnFixed: 0 }), {
      recall: 1,
      recallInterval: [0.206543, 1],
      falsePositiveRate: 0,
      likelihoodRatio: 2,
    });
    const counts = { seeded: 1, found: 0, fixedTwins: 1, findingsOnFixed: 1 };
    assert.deepEqual(derivedValues(counts), { recall: 0, recallInterval: [0, 0.793457], falsePositiveRate: 1, likelihoodRatio: 0.5 });
    assert.deepEqual(errorsAfter((matrix) => Object.assign(matrix.rows.find((row) => row.catalogId === 'SP-16') ?? {}, counts, derivedValues(counts))), []);
  });

  it('gives one error for one count that is no count, and checks a row whose fixed twins all report', () => {
    const first = (change: Record<string, unknown>): string[] => errorsAfter((matrix) => Object.assign(matrix.rows.find((row) => row.catalogId === 'SP-16') ?? {}, change));
    for (const [field, value] of [['seeded', 30.5], ['found', 1.5], ['fixedTwins', 30.5], ['findingsOnFixed', 0.5]] as const) {
      assert.deepEqual(first({ [field]: value }), [`SP-16: "${field}" must be a whole, non-negative number.`]);
    }
    assert.deepEqual(first({ seeded: 'twenty' }), ['SP-16: "seeded" must be a whole, non-negative number.']);
    // Every fixed twin reports: the values must still be the ones the counts give.
    assert.deepEqual(first({ findingsOnFixed: 20 }), [
      'SP-16: "falsePositiveRate" does not follow from "findingsOnFixed" and "fixedTwins".',
      'SP-16: "likelihoodRatio" does not follow from the four counts.',
    ]);
    const all = { seeded: 20, found: 20, fixedTwins: 20, findingsOnFixed: 20 };
    assert.deepEqual(first({ ...all, ...derivedValues(all) }), []);
    // An interval is two rates, no more and no fewer.
    for (const interval of [[0.83887, 1, 0.5], [1.5, 1], [0.83887, 1.5], [], 'wide']) {
      assert.ok(
        first({ recallInterval: interval }).includes('SP-16: "recallInterval" must hold two values between 0 and 1.'),
        JSON.stringify(interval),
      );
    }
  });

  it('refuses a matrix that does not fit the contract', () => {
    const cases: [string, (matrix: RecallMatrix) => void][] = [
      ['"version" must be', (matrix) => Object.assign(matrix, { version: 'sneaky-pete.recall.v2' })],
      ['"catalogVersion" must be', (matrix) => Object.assign(matrix, { catalogVersion: 7 })],
      ['"seeds" must hold', (matrix) => Object.assign(matrix, { seeds: { from: 20, to: 1 } })],
      ['rows must be sorted', (matrix) => matrix.rows.reverse()],
      ['rows must be sorted', (matrix) => matrix.rows.push({ ...(matrix.rows[2] ?? assert.fail()) })],
      ['"found" cannot exceed', (matrix) => Object.assign(matrix.rows.find((row) => row.catalogId === 'SP-16') ?? {}, { found: 21 })],
      ['"findingsOnFixed" cannot exceed', (matrix) => Object.assign(matrix.rows.find((row) => row.catalogId === 'SP-16') ?? {}, { findingsOnFixed: 21 })],
      ['"recall" must lie', (matrix) => Object.assign(matrix.rows.find((row) => row.catalogId === 'SP-16') ?? {}, { recall: 1.2 })],
      ['"recallInterval" must hold', (matrix) => Object.assign(matrix.rows.find((row) => row.catalogId === 'SP-16') ?? {}, { recallInterval: [0.5] })],
      ['"likelihoodRatio" must be', (matrix) => Object.assign(matrix.rows.find((row) => row.catalogId === 'SP-16') ?? {}, { likelihoodRatio: 0 })],
      ['a lane must be', (matrix) => Object.assign(matrix.rows.find((row) => row.catalogId === 'SP-16') ?? {}, { lane: 3 })],
      ['unknown catalog identifier', (matrix) => Object.assign(matrix.rows.find((row) => row.catalogId === 'SP-16') ?? {}, { catalogId: 'XX-16' })],
      ['"seeded" must be', (matrix) => Object.assign(matrix.rows.find((row) => row.catalogId === 'SP-16') ?? {}, { seeded: -1 })],
      ['at least one vulnerable twin and one fixed twin', (matrix) => Object.assign(matrix.rows.find((row) => row.catalogId === 'SP-16') ?? {}, { seeded: 0, found: 0 })],
      ['at least one vulnerable twin and one fixed twin', (matrix) => Object.assign(matrix.rows.find((row) => row.catalogId === 'SP-16') ?? {}, { fixedTwins: 0 })],
      // Values that are each in range, and are not the ones the counts give.
      ['"recall" does not follow', (matrix) => Object.assign(matrix.rows.find((row) => row.catalogId === 'SP-16') ?? {}, { recall: 0.5 })],
      ['"recallInterval" is not the Wilson interval', (matrix) => Object.assign(matrix.rows.find((row) => row.catalogId === 'SP-16') ?? {}, { recallInterval: [0.9, 1] })],
      ['"falsePositiveRate" does not follow', (matrix) => Object.assign(matrix.rows.find((row) => row.catalogId === 'SP-16') ?? {}, { falsePositiveRate: 0.05 })],
      ['"likelihoodRatio" does not follow', (matrix) => Object.assign(matrix.rows.find((row) => row.catalogId === 'SP-16') ?? {}, { likelihoodRatio: 1000 })],
      ['"likelihoodRatio" does not follow', (matrix) => Object.assign(matrix.rows.find((row) => row.catalogId === 'SP-16') ?? {}, { found: 10, recall: 0.5 })],
    ];
    for (const [expected, change] of cases) {
      const errors = errorsAfter(change);
      assert.ok(errors.some((error) => error.includes(expected)), `${expected}: ${errors.join(' ')}`);
    }
    // One wrong value gives one error, so each rule above is the one that fired.
    assert.deepEqual(
      errorsAfter((matrix) => Object.assign(matrix.rows.find((row) => row.catalogId === 'SP-16') ?? {}, { likelihoodRatio: 1000 })),
      ['SP-16: "likelihoodRatio" does not follow from the four counts.'],
    );
    assert.deepEqual(validateRecallMatrix(null), ['The recall matrix must hold an object.']);
    assert.throws(() => parseRecallMatrix('[]'), ContentError);
    assert.throws(() => parseRecallMatrix('{'), ContentError);
    assert.equal(parseRecallMatrix(committed).rows.length, LANE_ZERO_CHECKS.length);
  });
});

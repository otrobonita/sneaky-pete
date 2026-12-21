// SP-ACC-009: evidence fusion scores a Brier score of at most 0.10 on held-out seeds 21 to 25.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { heldOutBrier } from '../src/bench/fusion.js';
import { HELD_OUT_SEEDS, countRow } from '../src/bench/recall.js';
import { LANE_ZERO_CHECKS } from '../src/checks/registry.js';
import type { RecallMatrix } from '../src/core/types.js';
import { RECALL } from './helpers.js';

describe('evidence fusion on the held-out seeds (7.7)', () => {
  it('scores a Brier score of at most 0.10 on seeds 21 to 25', () => {
    const score = heldOutBrier(RECALL);
    assert.equal(score.entries, LANE_ZERO_CHECKS.length);
    assert.equal(score.observations, LANE_ZERO_CHECKS.length * 5 * 2);
    assert.equal(score.observations, 490);
    assert.deepEqual(score.seeds, { from: 21, to: 25 });
    assert.ok(score.brier <= 0.10, `Brier ${String(score.brier)}`);
    // Every calibration row is 20 of 20 with 0 of 20 on the fixed twins: LR = 21 and the
    // absence ratio is 1/21, so each observation scores (1/22)^2.
    assert.equal(score.brier, Math.round(((1 / 22) ** 2) * 1e6) / 1e6);
  });

  it('finds each seeded flaw on the held-out vulnerable twins and nothing on the fixed twins', () => {
    for (const check of LANE_ZERO_CHECKS) {
      const row = countRow(check, HELD_OUT_SEEDS);
      assert.equal(row.found, 5, check.catalogId);
      assert.equal(row.findingsOnFixed, 0, check.catalogId);
    }
  });

  it('is the same number on a second run', () => {
    assert.deepEqual(heldOutBrier(RECALL), heldOutBrier(RECALL));
  });

  it('refuses a matrix without a lane 0 row for a built check', () => {
    const copy = JSON.parse(JSON.stringify(RECALL)) as RecallMatrix;
    copy.rows = copy.rows.filter((row) => row.catalogId !== 'SP-01');
    assert.throws(() => heldOutBrier(copy), /No lane 0 row in the recall matrix for SP-01/);
  });
});

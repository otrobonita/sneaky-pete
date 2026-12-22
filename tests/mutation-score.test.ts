// SP-ACC-011 (second half): the security mutation score is reproduced exactly on 50 seeded
// test suites with a known score (specification, section 7.4).

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { securityMutationScore, seededMutationSuite } from '../src/bench/mutation-score.js';
import type { MutationSuite } from '../src/bench/mutation-score.js';

describe('SP-011: the security mutation score', () => {
  it('reproduces the known score exactly on 50 seeded test suites', () => {
    let killed = 0;
    let valid = 0;
    for (let seed = 1; seed <= 50; seed += 1) {
      const suite = seededMutationSuite(seed);
      const compiled = suite.mutants.filter((mutant) => mutant.compiled);
      const expected = compiled.filter((mutant) => mutant.killed).length / compiled.length;
      const result = securityMutationScore(suite);
      assert.equal(result.score, expected, `seed ${String(seed)}`);
      assert.equal(result.validMutants, compiled.length, `seed ${String(seed)}`);
      assert.equal(result.killed, compiled.filter((mutant) => mutant.killed).length, `seed ${String(seed)}`);
      assert.equal(result.discarded, suite.mutants.length - compiled.length, `seed ${String(seed)}`);
      killed += result.killed;
      valid += result.validMutants;
    }
    assert.equal(killed, 221);
    assert.equal(valid, 326);
  });

  it('discards a mutant that does not compile and counts it apart', () => {
    const suite: MutationSuite = {
      seed: 0,
      mutants: [
        { id: 'a', operator: 'remove', compiled: true, killed: true },
        { id: 'b', operator: 'bypass', compiled: true, killed: false },
        { id: 'c', operator: 'unwire', compiled: false, killed: true },
        { id: 'd', operator: 'reorder', compiled: true, killed: false },
      ],
    };
    assert.deepEqual(securityMutationScore(suite), { killed: 1, validMutants: 3, discarded: 1, score: 1 / 3 });
  });

  it('gives no score when every mutant is discarded, and the suites are seeded', () => {
    const none: MutationSuite = {
      seed: 0,
      mutants: [{ id: 'a', operator: 'remove', compiled: false, killed: false }],
    };
    assert.deepEqual(securityMutationScore(none), { killed: 0, validMutants: 0, discarded: 1, score: null });

    assert.deepEqual(seededMutationSuite(7), seededMutationSuite(7));
    assert.notDeepEqual(seededMutationSuite(7), seededMutationSuite(8));
    for (const seed of [1, 25, 50]) {
      const suite = seededMutationSuite(seed);
      for (const mutant of suite.mutants) {
        assert.ok(['remove', 'bypass', 'reorder', 'unwire'].includes(mutant.operator));
        if (!mutant.compiled) assert.equal(mutant.killed, false);
      }
    }
  });
});

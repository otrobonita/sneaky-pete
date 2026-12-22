// SP-ACC-016 (first part): the estimated-miss interval contains the true seeded count in at
// least 90% of 200 seeded runs (specification, section 7.5).

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { wilsonInterval } from '../src/core/formulas.js';
import { Prng } from '../src/core/prng.js';
import { estimateMiss, estimateMissed, missedInterval } from '../src/report/estimates.js';

function binomial(prng: Prng, trials: number, probability: number): number {
  let found = 0;
  for (let trial = 0; trial < trials; trial += 1) {
    if (prng.nextUint32() / 0x1_0000_0000 < probability) found += 1;
  }
  return found;
}

describe('SP-ACC-016: the estimated-miss interval', () => {
  it('applies found * (1 - recall) / recall and maps both ends of the recall interval', () => {
    const estimate = estimateMissed(8, 0.8);
    assert.ok(estimate !== null && Math.abs(estimate - 2) < 1e-12);
    assert.equal(estimateMissed(0, 0.8), 0);
    assert.equal(estimateMissed(8, 0), null);
    const [low, high] = missedInterval(8, [0.6, 0.9]) as [number, number];
    assert.ok(Math.abs(low - (8 * 0.1) / 0.9) < 1e-12);
    assert.ok(Math.abs(high - (8 * 0.4) / 0.6) < 1e-12);
    assert.ok(low < high);
    assert.equal(missedInterval(8, [0, 0]), null);
    assert.equal(missedInterval(8, [0, 0.9]), null);
    const together = estimateMiss(8, 0.8, [0.7, 0.9]).missed;
    assert.ok(together !== null && Math.abs(together - 2) < 1e-12);
    assert.throws(() => estimateMissed(-1, 0.8));
    assert.throws(() => missedInterval(8, [0.9, 0.6]));
  });

  it('contains the true number missed in at least 90% of 200 seeded runs', () => {
    let covered = 0;
    let estimated = 0;
    for (let seed = 1; seed <= 200; seed += 1) {
      const prng = new Prng(`sneaky-pete.miss-coverage.v1:${String(seed)}`);
      const recall = 0.7 + prng.int(21) / 100; // the detector's true recall, 0.70 to 0.90
      // Calibration: 20 seeded twins, from whose recapture rate the recall interval is made.
      const calibrationFound = binomial(prng, 20, recall);
      const interval = wilsonInterval(calibrationFound / 20, 20);
      // A seeded run: 1,000 seeded flaws, each found with the same true recall.
      const seeded = 1_000;
      const found = binomial(prng, seeded, recall);
      const trueMissed = seeded - found;
      const miss = missedInterval(found, interval);
      if (miss !== null && trueMissed >= miss[0] && trueMissed <= miss[1]) covered += 1;
      if (miss !== null) estimated += 1;
    }
    assert.equal(estimated, 200);
    assert.ok(covered / 200 >= 0.9, `the interval covered ${String(covered)} of 200 runs`);
  });

  it('is deterministic for the same seed', () => {
    const run = (): number[] => {
      const prng = new Prng('sneaky-pete.miss-coverage.v1:7');
      const recall = 0.7 + prng.int(21) / 100;
      const calibrationFound = binomial(prng, 20, recall);
      const found = binomial(prng, 1_000, recall);
      return [calibrationFound, found];
    };
    assert.deepEqual(run(), run());
  });
});

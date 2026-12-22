// SP-ACC-011 (first half): for every entry with a lane 1 proof, SP-35 included, zero proofs
// on the fixed twins and recall of at least 0.90 on the vulnerable twins.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LANE_ONE_PROOF_RULES, laneOneProofFor } from '../src/lane1/lane-one.js';

describe('SP-ACC-011: the lane 1 canary proofs', () => {
  for (const rule of LANE_ONE_PROOF_RULES) {
    it(`${rule.catalogId} (${rule.proofKind}): a proof on every vulnerable twin and none on a fixed twin`, async () => {
      for (let seed = 1; seed <= 20; seed += 1) {
        const vulnerable = await laneOneProofFor(rule, seed, 'vulnerable');
        assert.ok(vulnerable !== null, `${rule.catalogId} seed ${String(seed)} has no proof`);
        assert.equal(vulnerable.kind, rule.proofKind);
        if (vulnerable.kind === 'canary-read' || vulnerable.kind === 'canary-write') {
          assert.match(vulnerable.canaryId, /^sp-canary-[0-9a-f]{32}$/);
          assert.equal(vulnerable.owner, 'A');
          assert.equal(vulnerable.intruder, 'B');
        }
        const fixed = await laneOneProofFor(rule, seed, 'fixed');
        assert.equal(fixed, null, `${rule.catalogId} seed ${String(seed)} has a proof on the fixed twin`);
      }
    });
  }

  it('counts the entries with a lane 1 proof, SP-35 included, at 20 of 20 and zero fixed findings', async () => {
    const rows: { catalogId: string; seeded: number; found: number; findingsOnFixed: number }[] = [];
    for (const rule of LANE_ONE_PROOF_RULES) {
      let found = 0;
      let findingsOnFixed = 0;
      for (let seed = 1; seed <= 20; seed += 1) {
        if ((await laneOneProofFor(rule, seed, 'vulnerable')) !== null) found += 1;
        if ((await laneOneProofFor(rule, seed, 'fixed')) !== null) findingsOnFixed += 1;
      }
      rows.push({ catalogId: rule.catalogId, seeded: 20, found, findingsOnFixed });
    }
    assert.deepEqual(rows, [
      { catalogId: 'SP-01', seeded: 20, found: 20, findingsOnFixed: 0 },
      { catalogId: 'SP-02', seeded: 20, found: 20, findingsOnFixed: 0 },
      { catalogId: 'SP-35', seeded: 20, found: 20, findingsOnFixed: 0 },
    ]);
    assert.ok(LANE_ONE_PROOF_RULES.some((rule) => rule.catalogId === 'SP-35'));
    for (const row of rows) assert.ok(row.found / row.seeded >= 0.9);
  });

  it('gives the same proof for the same seed and another one for another seed', async () => {
    const rule = LANE_ONE_PROOF_RULES.find((candidate) => candidate.catalogId === 'SP-35');
    assert.ok(rule !== undefined);
    const first = await laneOneProofFor(rule, 1, 'vulnerable');
    const again = await laneOneProofFor(rule, 1, 'vulnerable');
    const other = await laneOneProofFor(rule, 2, 'vulnerable');
    assert.deepEqual(first, again);
    assert.notDeepEqual(first, other);
  });
});

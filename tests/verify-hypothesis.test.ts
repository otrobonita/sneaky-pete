// SP-ACC-018, second half: verify-hypothesis on every vulnerable and fixed twin of the
// calibration seeds. A matching detection is proven; a ran check with no match is refuted.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { generateTwin } from '../src/bench/twins.js';
import { builtCatalogIds } from '../src/checks/registry.js';
import type { CatalogId } from '../src/core/types.js';
import { verifyHypothesis } from '../src/report/hypothesis.js';
import { MemoryRepositoryView } from '../src/repo/memory-view.js';

describe('SP-ACC-018: verify-hypothesis on the calibration twins', () => {
  it('answers proven on every vulnerable twin and refuted on every fixed twin for seeds 1 to 20', () => {
    const ids = builtCatalogIds();
    assert.equal(ids.length, 49);
    let proven = 0;
    let refuted = 0;
    for (const catalogId of ids) {
      for (let seed = 1; seed <= 20; seed += 1) {
        const twin = generateTwin(catalogId, seed);
        const hypothesis = {
          catalogId,
          lane: 0 as const,
          subject: twin.manifest.subject,
          location: twin.manifest.location,
        };
        const vulnerable = verifyHypothesis(hypothesis, new MemoryRepositoryView(twin.vulnerable));
        assert.equal(vulnerable.verdict, 'proven', `${catalogId} seed ${String(seed)} vulnerable`);
        assert.ok(vulnerable.finding !== null && vulnerable.finding.proof !== null);
        proven += 1;
        const fixed = verifyHypothesis(hypothesis, new MemoryRepositoryView(twin.fixed));
        assert.equal(fixed.verdict, 'refuted', `${catalogId} seed ${String(seed)} fixed`);
        assert.equal(fixed.finding, null);
        refuted += 1;
      }
    }
    assert.equal(proven, 980);
    assert.equal(refuted, 980);
  });

  it('returns inconclusive for an unbuilt lane, a missing check and a missing file', () => {
    const twin = generateTwin('SP-16', 1);
    const view = new MemoryRepositoryView(twin.vulnerable);
    assert.equal(
      verifyHypothesis({ catalogId: 'SP-16', lane: 1, subject: twin.manifest.subject, location: null }, view).verdict,
      'inconclusive',
    );
    assert.equal(
      verifyHypothesis({ catalogId: 'SP-35' as CatalogId, lane: 0, subject: twin.manifest.subject, location: null }, view).verdict,
      'inconclusive',
    );
    assert.equal(
      verifyHypothesis({ catalogId: 'SP-16', lane: 0, subject: 'no/such/file#provider-key', location: null }, view).verdict,
      'inconclusive',
    );
  });
});

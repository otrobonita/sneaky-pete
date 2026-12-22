// SP-ACC-016 (content part): stale content fails closed unless a reasoned, unexpired override
// is given; content whose age cannot be read is stale; every report states content age.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { catalogDigest } from '../src/core/catalog.js';
import { ageDaysAt, checkContentCurrency, validateContentManifest } from '../src/content/currency.js';
import type { ContentManifest } from '../src/content/currency.js';
import { generateTwin } from '../src/bench/twins.js';
import { renderPlain } from '../src/report/plain.js';
import { CATALOG, ROOT, scanTree } from './helpers.js';

const manifest = JSON.parse(readFileSync(join(ROOT, 'content/manifest.json'), 'utf8')) as ContentManifest;
const NOW = '2026-12-22T12:00:00.000Z';

describe('SP-ACC-016: the content manifest and content currency', () => {
  it('is the actual content: the catalog and every check module digest match the manifest', () => {
    assert.deepEqual(validateContentManifest(manifest), []);
    assert.equal(manifest.catalogVersion, CATALOG.catalogVersion);
    assert.equal(manifest.catalogDigest, catalogDigest(CATALOG));
    const files = readdirSync(join(ROOT, 'src/checks')).filter((name) => name.endsWith('.ts')).sort();
    assert.deepEqual(manifest.checks.map((check) => check.file), files.map((file) => `src/checks/${file}`));
    for (const check of manifest.checks) {
      const digest = createHash('sha256').update(readFileSync(join(ROOT, check.file))).digest('hex');
      assert.equal(check.digest, digest, check.file);
    }
    assert.ok(validateContentManifest({ ...manifest, version: 'nope' }).length > 0);
    assert.ok(validateContentManifest({ ...manifest, expires: 'never' }).length > 0);
  });

  it('allows fresh content, refuses stale content, and accepts an unexpired reasoned override', () => {
    const fresh = checkContentCurrency(manifest, NOW);
    assert.equal(fresh.ok, true);
    assert.equal(fresh.stale, false);
    assert.deepEqual(fresh.snapshots, [
      { name: 'vulnerability', cutoff: '2026-12-21', ageDays: 1, maxAgeDays: 7 },
    ]);
    assert.equal(fresh.override, null);

    const atLimit = checkContentCurrency(manifest, '2026-12-28T23:59:59.000Z');
    assert.equal(atLimit.ok, true);
    assert.equal(atLimit.stale, false);

    const staleNow = '2026-12-29T12:00:00.000Z';
    const stale = checkContentCurrency(manifest, staleNow);
    assert.equal(stale.ok, false);
    assert.equal(stale.stale, true);
    assert.ok(stale.problems.some((problem) => problem.includes('Snapshot vulnerability is 8 days old')));
    assert.equal(stale.snapshots[0]?.ageDays, 8);

    const override = { reason: 'Owner approved a late run.', expires: '2026-12-30' };
    const allowed = checkContentCurrency(manifest, staleNow, override);
    assert.equal(allowed.ok, true);
    assert.equal(allowed.stale, true);
    assert.deepEqual(allowed.override, override);

    const expired = checkContentCurrency(manifest, staleNow, { reason: 'Old waiver.', expires: '2026-12-28' });
    assert.equal(expired.ok, false);
    assert.ok(expired.problems.some((problem) => problem.includes('override has expired')));
    const emptyReason = checkContentCurrency(manifest, staleNow, { reason: '   ', expires: '2026-12-30' });
    assert.equal(emptyReason.ok, false);
    assert.ok(emptyReason.problems.some((problem) => problem.includes('written reason')));
  });

  it('counts an age that cannot be read as stale, and treats an expired manifest as stale', () => {
    assert.equal(ageDaysAt('2026-12-21', NOW), 1);
    assert.equal(ageDaysAt('not-a-date', NOW), null);
    assert.equal(ageDaysAt('2026-12-21', 'nonsense'), null);
    const unreadable = checkContentCurrency(
      { ...manifest, snapshots: [{ name: 'vulnerability', cutoff: 'not-a-date', maxAgeDays: 7 }] },
      NOW,
    );
    assert.equal(unreadable.ok, false);
    assert.equal(unreadable.stale, true);
    assert.ok(unreadable.problems.some((problem) => problem.includes('cannot be read')));
    const expiredManifest = checkContentCurrency(manifest, '2027-07-01T12:00:00.000Z');
    assert.equal(expiredManifest.ok, false);
    assert.ok(expiredManifest.problems.some((problem) => problem.includes('manifest has expired')));
  });

  it('states the content age in every report', () => {
    const report = scanTree(generateTwin('SP-16', 1).vulnerable, { seed: 1 });
    const decision = checkContentCurrency(manifest, NOW);
    assert.equal(decision.ok, true);
    const withStamp = {
      ...report,
      run: { ...report.run, content: { ...report.run.content, snapshots: decision.snapshots, override: decision.override } },
    };
    const plain = renderPlain(withStamp, CATALOG);
    assert.ok(plain.includes('Snapshots:      vulnerability (cut-off 2026-12-21, 1 of 7 days)'));
    const fresh = renderPlain(report, CATALOG);
    assert.ok(fresh.includes('Snapshots:      none'));
  });
});

// The first acceptance bar, SP-ACC-001, through the real scan (specification, section 12).

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TWIN_ENTRIES, generateTwin } from '../src/bench/twins.js';
import { LANE_ZERO_CHECKS } from '../src/checks/registry.js';
import { canonicalize } from '../src/core/canonical.js';
import { catalogDigest } from '../src/core/catalog.js';
import { verifyReport } from '../src/report/ledger.js';
import { CATALOG, NOW, TRIGGER, scanTree } from './helpers.js';

const CALIBRATION = Array.from({ length: 20 }, (_, index) => index + 1);
const HELD_OUT = [21, 22, 23, 24, 25];
/** Section 3.2: the line-break promise belongs to the three foundation rules. */
const LINE_BREAK_ENTRIES = ['SP-16', 'SP-41', 'SP-42'] as const;
/** The checks that are built: only they are counted on their twins. */
const BUILT = LANE_ZERO_CHECKS.map((check) => check.catalogId);

function assertSeededFlawOnly(id: (typeof TWIN_ENTRIES)[number], seed: number): void {
  const pair = generateTwin(id, seed);
  const where = `${id} seed ${String(seed)} (${pair.manifest.variant})`;

  const flawed = scanTree(pair.vulnerable, { seed });
  assert.equal(flawed.findings.length, 1, `${where}: ${flawed.findings.map((finding) => finding.subject).join(' | ')}`);
  const finding = flawed.findings[0];
  assert.ok(finding !== undefined);
  assert.equal(finding.catalogId, id, where);
  assert.equal(finding.subject, pair.manifest.subject, where);
  assert.deepEqual(finding.primaryLocation, pair.manifest.location, where);
  assert.equal(finding.label, 'probable', where);
  assert.equal(finding.probability, 0.954545, where);
  assert.equal(finding.proof, null, where);
  assert.deepEqual(flawed.summary, {
    proven: 0,
    probable: 1,
    indicators: 0,
    notTested: flawed.coverage.filter((row) => row.state !== 'tested').length,
  }, where);
  assert.deepEqual(verifyReport(flawed), [], where);

  const clean = scanTree(pair.fixed, { seed });
  assert.deepEqual(clean.findings.map((found) => found.subject), [], where);
  assert.deepEqual(clean.summary, {
    proven: 0,
    probable: 0,
    indicators: 0,
    notTested: clean.coverage.filter((row) => row.state !== 'tested').length,
  }, where);
  assert.deepEqual(verifyReport(clean), [], where);
}

describe('SP-ACC-001: the foundation', () => {
  it('loads the catalog with exactly 50 entries', () => {
    assert.equal(CATALOG.entries.length, 50);
  });

  for (const id of BUILT) {
    it(`${id}: finds the seeded flaw in each vulnerable twin and reports nothing on each fixed twin, seeds 1 to 20`, () => {
      for (const seed of CALIBRATION) assertSeededFlawOnly(id, seed);
    });
  }

  it('finds the same flaw at the same line whatever ends the lines', () => {
    // A file may end its lines in another way than this project's own files do. Some languages
    // end a comment at each of these breaks, so a check that knew only one of them would let a
    // file hide a flaw behind the others.
    const lineBreaks: [string, string][] = [
      ['a carriage return and a line feed', '\r\n'],
      ['a carriage return', '\r'],
      ['a line separator', '\u2028'],
      ['a paragraph separator', '\u2029'],
    ];
    let compared = 0;
    for (const id of LINE_BREAK_ENTRIES) {
      for (const seed of [...CALIBRATION, ...HELD_OUT]) {
        const pair = generateTwin(id, seed);
        for (const kind of ['vulnerable', 'fixed'] as const) {
          const expected = scanTree(pair[kind], { seed }).findings;
          assert.equal(expected.length, kind === 'vulnerable' ? 1 : 0);
          for (const [name, lineBreak] of lineBreaks) {
            const files = new Map([...pair[kind]].map(([file, content]) => [file, content.replaceAll('\n', lineBreak)]));
            const report = scanTree(files, { seed });
            assert.deepEqual(report.findings, expected, `${id} seed ${String(seed)}, ${kind}, lines end in ${name}`);
            assert.deepEqual(verifyReport(report), []);
            compared++;
          }
        }
      }
    }
    assert.equal(compared, 3 * 25 * 2 * 4);
  });

  it('does the same on the held-out seeds 21 to 25', () => {
    for (const id of BUILT) {
      for (const seed of HELD_OUT) assertSeededFlawOnly(id, seed);
    }
  });

  it('records the trigger, the catalog digest and its content stamp', () => {
    const report = scanTree(generateTwin('SP-16', 1).vulnerable, { seed: 1 });
    assert.deepEqual(report.run.trigger, TRIGGER);
    assert.deepEqual(report.run.content, {
      catalogVersion: CATALOG.catalogVersion,
      catalogDigest: catalogDigest(CATALOG),
      snapshots: [],
      override: null,
    });
    assert.match(report.run.content.catalogDigest, /^[0-9a-f]{64}$/);
    assert.equal(report.run.now, NOW);
    // The same facts are in the chain: the header in event 0, the trigger in event 1.
    assert.equal(report.evidence[0]?.kind, 'run-started');
    assert.equal(canonicalize(report.evidence[0]?.payload), canonicalize(report.run));
    assert.equal(report.evidence[1]?.kind, 'trigger-received');
    assert.equal(canonicalize(report.evidence[1]?.payload), canonicalize(TRIGGER));
  });

  it('writes a report that is byte-identical across 100 runs', () => {
    for (const id of BUILT) {
      for (const kind of ['vulnerable', 'fixed'] as const) {
        const first = canonicalize(scanTree(generateTwin(id, 5)[kind], { seed: 5 }));
        for (let run = 1; run < 100; run++) {
          // The twin is generated again each time, so the generator is covered as well.
          const again = canonicalize(scanTree(generateTwin(id, 5)[kind], { seed: 5 }));
          assert.equal(again, first, `${id} ${kind}, run ${String(run + 1)}`);
        }
      }
    }
  });

  it('writes another report for another seed, time or tree', () => {
    const files = generateTwin('SP-41', 3).vulnerable;
    const base = canonicalize(scanTree(files, { seed: 3 }));
    assert.notEqual(canonicalize(scanTree(files, { seed: 4 })), base);
    assert.notEqual(canonicalize(scanTree(files, { seed: 3, now: '2026-12-20T10:00:00.000Z' })), base);
    assert.notEqual(canonicalize(scanTree(generateTwin('SP-41', 3).fixed, { seed: 3 })), base);
  });
});

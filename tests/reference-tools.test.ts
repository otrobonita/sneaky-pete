// SP-ACC-010: the reference tool from the origin document that reads a repository is run on the
// calibration corpus, and its per-entry results are published beside Sneaky Pete's.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { CATALOG, RECALL, ROOT } from './helpers.js';

interface ReferenceRow {
  catalogId: string;
  flaggedOnVulnerable: number;
  flaggedOnFixed: number;
  ruleIds: string[];
}

interface ReferenceResult {
  version: string;
  tool: string;
  toolVersion: string;
  date: string;
  scanners: string[];
  command: string;
  corpus: { entries: number; seeds: { from: number; to: number }; twins: number };
  rows: ReferenceRow[];
}

const reference = JSON.parse(readFileSync(join(ROOT, 'bench/reference-trivy.json'), 'utf8')) as ReferenceResult;
const document = readFileSync(join(ROOT, 'docs/reference-tools.md'), 'utf8');
const recall = new Map(RECALL.rows.map((row) => [row.catalogId, row]));

describe('the reference tool on the calibration corpus (SP-ACC-010)', () => {
  it('is the repository-reading tool of the origin document, pinned with its run details', () => {
    assert.equal(reference.version, 'sneaky-pete.reference-tool.v1');
    assert.equal(reference.tool, 'trivy');
    assert.match(reference.toolVersion, /^\d+\.\d+\.\d+$/);
    assert.equal(reference.date, '2026-12-21');
    assert.deepEqual(reference.scanners, ['secret', 'misconfig']);
    assert.deepEqual(reference.corpus, { entries: 50, seeds: { from: 1, to: 20 }, twins: 2000 });
    assert.ok(reference.command.includes('trivy fs'));
    assert.ok(reference.command.includes('--scanners secret,misconfig'));
  });

  it('holds one row for every catalog entry, in catalog order', () => {
    assert.deepEqual(reference.rows.map((row) => row.catalogId), CATALOG.entries.map((entry) => entry.id));
    for (const row of reference.rows) {
      assert.ok(Number.isInteger(row.flaggedOnVulnerable) && row.flaggedOnVulnerable >= 0 && row.flaggedOnVulnerable <= 20);
      assert.ok(Number.isInteger(row.flaggedOnFixed) && row.flaggedOnFixed >= 0 && row.flaggedOnFixed <= 20);
      assert.deepEqual(row.ruleIds, [...row.ruleIds].sort());
    }
  });

  it('records what Trivy found: 60 of 1,000 vulnerable and 60 of 1,000 fixed twins', () => {
    const vulnerable = reference.rows.reduce((sum, row) => sum + row.flaggedOnVulnerable, 0);
    const fixed = reference.rows.reduce((sum, row) => sum + row.flaggedOnFixed, 0);
    assert.equal(vulnerable, 60);
    assert.equal(fixed, 60);
    const flagged = reference.rows.filter((row) => row.flaggedOnVulnerable > 0 || row.flaggedOnFixed > 0);
    assert.deepEqual(flagged.map((row) => row.catalogId), ['SP-16', 'SP-41', 'SP-42']);
    for (const row of flagged) {
      assert.equal(row.flaggedOnVulnerable, 20, row.catalogId);
      assert.equal(row.flaggedOnFixed, 20, row.catalogId);
      assert.ok(row.ruleIds.length > 0, row.catalogId);
    }
    assert.ok(flagged.every((row) => row.ruleIds.includes('DS-0026')));
    assert.ok(flagged[0]?.ruleIds.includes('stripe-secret-token'));
  });

  it('publishes the two results side by side, one row per entry', () => {
    for (const entry of CATALOG.entries) {
      const row = reference.rows.find((candidate) => candidate.catalogId === entry.id);
      assert.ok(row !== undefined);
      const mine = recall.get(entry.id);
      const recallCell = mine === undefined ? 'not tested' : mine.recall.toFixed(6);
      const fpCell = mine === undefined ? 'not tested' : mine.falsePositiveRate.toFixed(6);
      const line = `| ${entry.id} | ${recallCell} | ${fpCell} | ${String(row.flaggedOnVulnerable)}/20 | ${String(row.flaggedOnFixed)}/20 |`;
      assert.ok(document.includes(line), entry.id);
    }
    assert.ok(document.includes('| Entry | Sneaky Pete recall | Sneaky Pete false-positive rate | Trivy flagged on vulnerable | Trivy flagged on fixed |'));
    assert.ok(document.includes('1,000 twin pairs'));
    assert.ok(document.includes('`bench/reference-trivy.json`'));
  });
});

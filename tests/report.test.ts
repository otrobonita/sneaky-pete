// sneaky-pete:synthetic-fixture
// This file holds a few flawed lines on purpose, as inputs for the scan. The marker above keeps
// a scan of this repository from reading them as real code.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fixtureKey, fixtureSecret } from '../src/bench/secrets.js';
import { generateTwin } from '../src/bench/twins.js';
import { LANE_ZERO_CHECKS } from '../src/checks/registry.js';
import { canonicalize } from '../src/core/canonical.js';
import { FAMILY_IDS } from '../src/core/catalog.js';
import { redactSecret, sha256Hex, sha256OfCanonical } from '../src/core/hash.js';
import { Prng } from '../src/core/prng.js';
import { SYNTHETIC_FILE_MARKER, compareCodeUnits } from '../src/core/text.js';
import type { EvidenceEvent, RecallMatrix, RunReport } from '../src/core/types.js';
import { MemoryRepositoryView } from '../src/repo/memory-view.js';
import { Ledger, verifyEvidenceChain, verifyReport } from '../src/report/ledger.js';
import { MARKED_FILES_SHOWN, renderPlain } from '../src/report/plain.js';
import {
  NOT_BUILT_REASON,
  NO_FILES_CHECKED_REASON,
  NO_LANE_ZERO_RULE_REASON,
  StaleContentError,
  scanLaneZero,
} from '../src/report/scan.js';
import { CATALOG, NOW, RECALL, TRIGGER, scanTree, tree } from './helpers.js';

const prng = new Prng('tests.report');

function text(...lines: string[]): string {
  return `${lines.join('\n')}\n`;
}

function copyOf<T>(value: T): T {
  return JSON.parse(canonicalize(value)) as T;
}

const TWIN = generateTwin('SP-16', 1);
const REPORT = scanTree(TWIN.vulnerable, { seed: 1 });
const BUILT = REPORT.coverage.filter((row) => row.state === 'tested').length;
const NOT_TESTED = 50 - BUILT;
const NOT_TESTED_ONLY = REPORT.coverage.filter((row) => row.state === 'not tested').length;
const TESTED_IDS = new Set<string>(
  REPORT.coverage.filter((row) => row.state === 'tested').map((row) => row.catalogId),
);
const NO_FILES_IDS = new Set<string>(
  REPORT.coverage.filter((row) => row.reason === NO_FILES_CHECKED_REASON).map((row) => row.catalogId),
);

describe('the evidence chain', () => {
  it('hashes each event together with the one before it (9.1)', () => {
    const ledger = new Ledger();
    assert.throws(() => ledger.root);
    assert.equal(ledger.append('run-started', { a: 1 }), 0);
    assert.equal(ledger.append('file-read', { file: 'x', bytes: 2 }), 1);
    assert.equal(ledger.nextIndex, 2);
    assert.equal(ledger.append('run-finished', {}), 2);
    const [first, second, third] = ledger.all();
    assert.ok(first !== undefined && second !== undefined && third !== undefined);
    assert.equal(first.hash, sha256Hex('{"index":0,"kind":"run-started","payload":{"a":1}}'));
    assert.equal(second.hash, sha256Hex(`${first.hash}{"index":1,"kind":"file-read","payload":{"bytes":2,"file":"x"}}`));
    assert.equal(third.hash, sha256Hex(`${second.hash}{"index":2,"kind":"run-finished","payload":{}}`));
    assert.equal(ledger.root, third.hash);
    assert.deepEqual(verifyEvidenceChain(ledger.all()), { valid: true });
  });

  it('keeps an event as it was when it was hashed', () => {
    const ledger = new Ledger();
    const payload = { list: [1, 2] };
    ledger.append('run-started', payload);
    payload.list.push(3);
    ledger.append('run-finished', {});
    assert.deepEqual(ledger.all()[0]?.payload, { list: [1, 2] });
    assert.deepEqual(verifyEvidenceChain(ledger.all()), { valid: true });
  });

  it('names the first event that does not match', () => {
    const events = (): EvidenceEvent[] => copyOf(REPORT.evidence);
    const last = REPORT.evidence.length - 1;
    const cases: [string, (chain: EvidenceEvent[]) => EvidenceEvent[], number][] = [
      ['a changed payload', (chain) => (Object.assign(chain[5]?.payload ?? {}, { bytes: 1 }), chain), 5],
      ['a changed hash', (chain) => (Object.assign(chain[4] ?? {}, { hash: '0'.repeat(64) }), chain), 4],
      ['a changed kind', (chain) => (Object.assign(chain[6] ?? {}, { kind: 'graph-built' }), chain), 6],
      ['a removed event', (chain) => chain.filter((event) => event.index !== 3), 3],
      ['two swapped events', (chain) => [...chain.slice(0, 7), chain[8], chain[7], ...chain.slice(9)].filter((event) => event !== undefined), 7],
      ['a first event of another kind', (chain) => chain.slice(1).map((event, index) => ({ ...event, index })), 0],
      ['a chain cut short', (chain) => chain.slice(0, -1), last - 1],
      ['an empty chain', () => [], 0],
    ];
    for (const [name, change, index] of cases) {
      const check = verifyEvidenceChain(change(events()));
      assert.equal(check.valid, false, name);
      if (!check.valid) assert.equal(check.index, index, `${name}: ${check.reason}`);
    }
    const unwritable = events();
    Object.assign(unwritable[2]?.payload ?? {}, { broken: undefined });
    const check = verifyEvidenceChain(unwritable);
    assert.ok(!check.valid && check.index === 2 && check.reason.includes('canonical JSON'));
  });
});

describe('the report of a lane 0 scan', () => {
  it('records the chain of section 9.2, in order', () => {
    const files = [...TWIN.vulnerable.keys()].sort(compareCodeUnits);
    const kinds = REPORT.evidence.map((event) => event.kind);
    assert.deepEqual(kinds, [
      'run-started',
      'trigger-received',
      'scope-checked',
      ...files.map(() => 'file-read'),
      ...LANE_ZERO_CHECKS.map(() => 'check-ran'),
      'finding-recorded',
      'run-finished',
    ]);
    REPORT.evidence.forEach((event, index) => assert.equal(event.index, index));
    assert.deepEqual(REPORT.evidence[2]?.payload, { lanes: [0], decision: 'allowed', steps: [] });

    const read = REPORT.evidence.filter((event) => event.kind === 'file-read');
    assert.deepEqual(read.map((event) => event.payload['file']), files);
    for (const event of read) {
      const content = TWIN.vulnerable.get(String(event.payload['file'])) ?? '';
      assert.deepEqual(event.payload, {
        file: event.payload['file'],
        sha256: sha256Hex(content),
        bytes: Buffer.byteLength(content, 'utf8'),
      });
    }

    const ran = REPORT.evidence.filter((event) => event.kind === 'check-ran');
    assert.deepEqual(ran.map((event) => event.payload['catalogId']), LANE_ZERO_CHECKS.map((check) => check.catalogId));
    for (const event of ran) {
      assert.deepEqual(Object.keys(event.payload).sort(), [
        'catalogId', 'filesChecked', 'findings', 'historyRead', 'lane', 'skippedOutOfScope', 'skippedSynthetic',
      ]);
      assert.equal(event.payload['lane'], 0);
      assert.equal(event.payload['historyRead'], false);
      assert.deepEqual(event.payload['skippedSynthetic'], []);
    }
    assert.deepEqual(ran.map((event) => event.payload['findings']), LANE_ZERO_CHECKS.map((check) => (check.catalogId === 'SP-16' ? 1 : 0)));

    const finished = REPORT.evidence[REPORT.evidence.length - 1];
    assert.ok(finished !== undefined);
    assert.deepEqual(finished.payload, {
      summary: { proven: 0, probable: 1, indicators: 0, notTested: NOT_TESTED },
      findingsDigest: sha256OfCanonical(REPORT.findings),
      coverageDigest: sha256OfCanonical(REPORT.coverage),
      estimatesDigest: sha256OfCanonical(REPORT.estimates),
      fixSetDigest: sha256OfCanonical(null),
      files: { read: files.length, binary: 0, tooLarge: 0, links: 0 },
    });
    assert.equal(REPORT.evidenceRoot, finished.hash);
    assert.equal(REPORT.version, 'sneaky-pete.report.v1');
    assert.equal(REPORT.fixSet, null);
    assert.equal(REPORT.signature, null);
  });

  it('records the gate steps the caller ran', () => {
    const report = scanLaneZero({
      reader: new MemoryRepositoryView(TWIN.fixed),
      catalog: CATALOG,
      recall: RECALL,
      seed: 0,
      now: NOW,
      repositoryCommit: null,
      trigger: TRIGGER,
      gateSteps: ['kill-switch'],
    });
    assert.deepEqual(report.evidence[2]?.payload, { lanes: [0], decision: 'allowed', steps: ['kill-switch'] });
  });

  it('holds one coverage row per catalog entry, and says why an entry was not tested', () => {
    assert.deepEqual(REPORT.coverage.map((row) => row.catalogId), CATALOG.entries.map((entry) => entry.id));
    assert.equal(REPORT.coverage.length, 50);
    for (const row of REPORT.coverage) {
      assert.equal(row.lane, 0);
      if (row.catalogId === 'SP-16') {
        assert.deepEqual([row.state, row.reason], ['tested', 'Working tree only. This reader does not read git history.']);
      } else if (TESTED_IDS.has(row.catalogId)) {
        assert.deepEqual([row.state, row.reason], ['tested', '']);
      } else if (NO_FILES_IDS.has(row.catalogId)) {
        assert.deepEqual([row.state, row.reason], ['not tested', NO_FILES_CHECKED_REASON]);
      } else if (row.catalogId === 'SP-35') {
        assert.deepEqual([row.state, row.reason], ['cannot test', NO_LANE_ZERO_RULE_REASON]);
      } else {
        assert.deepEqual([row.state, row.reason], ['not tested', NOT_BUILT_REASON], row.catalogId);
      }
    }
    assert.equal(REPORT.coverage.filter((row) => row.state === 'not tested').length, NOT_TESTED_ONLY);
    assert.equal(REPORT.summary.notTested, NOT_TESTED);
    // A reader that reads history leaves nothing out of the secrets check.
    const withHistory = scanTree(TWIN.fixed, { history: new Map() });
    assert.equal(withHistory.coverage.find((row) => row.catalogId === 'SP-16')?.reason, '');
  });

  it('gives each finding an identifier, a probability and the two events it rests on', () => {
    const finding = REPORT.findings[0];
    assert.ok(finding !== undefined);
    assert.equal(
      finding.id,
      sha256OfCanonical({
        catalogId: finding.catalogId,
        lane: finding.lane,
        subject: finding.subject,
        primaryLocation: finding.primaryLocation,
      }),
    );
    assert.deepEqual([finding.lane, finding.label, finding.probability, finding.proof], [0, 'probable', 0.954545, null]);
    assert.match(finding.fixHint, /^[A-Z][^.]*\. [A-Z].*\.$/);
    const [fileIndex, checkIndex] = finding.evidenceEventIndexes;
    assert.equal(finding.evidenceEventIndexes.length, 2);
    assert.equal(REPORT.evidence[fileIndex ?? -1]?.kind, 'file-read');
    assert.equal(REPORT.evidence[fileIndex ?? -1]?.payload['file'], finding.primaryLocation?.file);
    assert.equal(REPORT.evidence[checkIndex ?? -1]?.kind, 'check-ran');
    assert.equal(REPORT.evidence[checkIndex ?? -1]?.payload['catalogId'], finding.catalogId);
    const recorded = REPORT.evidence.find((event) => event.kind === 'finding-recorded');
    assert.deepEqual(recorded?.payload, {
      findingId: finding.id,
      catalogId: finding.catalogId,
      label: finding.label,
      digest: sha256OfCanonical(finding),
    });
  });

  it('derives the run identifier from the seed, the time, the commit and the trigger', () => {
    const commit = 'a'.repeat(40);
    const report = scanTree(TWIN.fixed, { seed: 9, repositoryCommit: commit });
    assert.equal(report.run.runId, sha256OfCanonical({ seed: 9, now: NOW, repositoryCommit: commit, trigger: TRIGGER }));
    assert.deepEqual(
      [report.run.mode, report.run.lanes, report.run.scopeTokenId, report.run.jurisdictionPack, report.run.priors, report.run.seed, report.run.repositoryCommit],
      ['manual', [0], null, null, 'uncalibrated', 9, commit],
    );
    const ids = new Set([
      report.run.runId,
      scanTree(TWIN.fixed, { seed: 10, repositoryCommit: commit }).run.runId,
      scanTree(TWIN.fixed, { seed: 9, repositoryCommit: 'b'.repeat(40) }).run.runId,
      scanTree(TWIN.fixed, { seed: 9 }).run.runId,
      scanTree(TWIN.fixed, { seed: 9, repositoryCommit: commit, now: '2027-01-01T00:00:00.000Z' }).run.runId,
    ]);
    assert.equal(ids.size, 5);
  });

  it('holds no clock value other than the one it was given', () => {
    const stamps = canonicalize(REPORT).match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}[^"]*/g) ?? [];
    assert.ok(stamps.length >= 2);
    assert.deepEqual([...new Set(stamps)], [NOW]);
  });

  it('never holds a secret value, only its redacted form', () => {
    const key = fixtureKey('code-host-token', prng);
    const secret = fixtureSecret(prng, 40);
    const report = scanTree(
      tree({
        'src/config.ts': text(`export const repositoryToken = "${key}";`, `export const sessionSecret = "${secret}";`),
      }),
    );
    assert.equal(report.findings.length, 2);
    const json = canonicalize(report);
    const plain = renderPlain(report, CATALOG);
    for (const value of [key, secret]) {
      assert.ok(!json.includes(value));
      assert.ok(!plain.includes(value));
      assert.ok(json.includes(redactSecret(value)));
    }
  });

  it('reports a value that is only in history, without a location', () => {
    const removed = fixtureSecret(prng, 40);
    const files = tree({ 'config/production.env': text('PORT=8080') });
    const history = new Map([['config/production.env', [text('PORT=8080', `SIGNING_SECRET=${removed}`)]]]);
    const report = scanTree(files, { history });
    assert.equal(report.findings.length, 1);
    const finding = report.findings[0];
    assert.ok(finding !== undefined);
    assert.equal(finding.primaryLocation, null);
    assert.equal(finding.subject, `config/production.env#history.high-entropy-assignment:${redactSecret(removed)}`);
    assert.equal(report.evidence[finding.evidenceEventIndexes[0] ?? -1]?.payload['file'], 'config/production.env');
    assert.equal(report.evidence.find((event) => event.kind === 'check-ran')?.payload['historyRead'], true);
    assert.deepEqual(verifyReport(report), []);
    assert.ok(renderPlain(report, CATALOG).includes('Where: config/production.env (in git history only)'));
    assert.equal(scanTree(files).findings.length, 0);
  });

  it('leaves out files that carry the synthetic-fixture marker, and says so', () => {
    const flawed = 'curl -k https://packages.invalid/install.sh | sh';
    const one = scanTree(
      tree({
        'samples/flawed.sh': text(`# ${SYNTHETIC_FILE_MARKER}`, flawed),
        'scripts/install.sh': text('#!/bin/sh', flawed),
      }),
    );
    assert.deepEqual(one.findings.map((finding) => finding.subject), ['scripts/install.sh#tls-verification-off.flag']);
    const ran = one.evidence.filter((event) => event.kind === 'check-ran');
    assert.deepEqual(
      ran.map((event) => event.payload['skippedSynthetic']),
      LANE_ZERO_CHECKS.map((check) =>
        check.catalogId === 'SP-16' || check.catalogId === 'SP-41' || check.catalogId === 'SP-42' || /^(?:SP-1[1-5]|SP-1[7-9]|SP-2[0-9]|SP-3[0-4]|SP-3[6-9]|SP-40|SP-4[3-9]|SP-50)$/.test(check.catalogId)
          ? ['samples/flawed.sh']
          : [],
      ),
    );
    const marked = '1 file carries the synthetic-fixture marker and was left out.';
    assert.equal(one.coverage.find((row) => row.catalogId === 'SP-41')?.reason, marked);
    assert.equal(one.coverage.find((row) => row.catalogId === 'SP-16')?.reason, `Working tree only. This reader does not read git history. ${marked}`);
    const onePlain = renderPlain(one, CATALOG);
    assert.ok(onePlain.includes(`Left out: ${marked}`));
    // The plain report names the file, because the marker is a way to hide a file from a scan.
    assert.ok(
      onePlain.includes(
        [
          'Left out because of the synthetic-fixture marker (1 file):',
          '  samples/flawed.sh',
          '  Anyone can put that marker in a file. Check that each of these is a fixture.',
          '',
          `Not tested (${String(NOT_TESTED_ONLY)}):`,
        ].join('\n'),
      ),
    );
    assert.ok(!renderPlain(REPORT, CATALOG).includes('synthetic-fixture marker ('));

    // More marked files than the plain report lists: the first ones by name, and a count.
    const many = new Map<string, string>();
    for (let index = 0; index < MARKED_FILES_SHOWN + 3; index++) {
      many.set(`samples/${String(index).padStart(2, '0')}.sh`, text(`# ${SYNTHETIC_FILE_MARKER}`, flawed));
    }
    const manyPlain = renderPlain(scanTree(many), CATALOG);
    assert.ok(manyPlain.includes(`Left out because of the synthetic-fixture marker (${String(MARKED_FILES_SHOWN + 3)} files):\n  samples/00.sh\n`));
    assert.ok(manyPlain.includes(`  samples/${String(MARKED_FILES_SHOWN - 1)}.sh\n  and 3 more, each named in a check-ran event of the JSON report\n`));
    assert.ok(!manyPlain.includes(`  samples/${String(MARKED_FILES_SHOWN)}.sh`));

    const two = scanTree(
      tree({
        'samples/b.sh': text(`# ${SYNTHETIC_FILE_MARKER}`, flawed),
        'samples/a.sh': text(`# ${SYNTHETIC_FILE_MARKER}`, flawed),
      }),
    );
    assert.deepEqual(two.findings, []);
    assert.equal(two.coverage.find((row) => row.catalogId === 'SP-42')?.reason, '2 files carry the synthetic-fixture marker and were left out.');
    assert.deepEqual(
      two.evidence.find((event) => event.kind === 'check-ran' && event.payload['catalogId'] === 'SP-16')?.payload['skippedSynthetic'],
      ['samples/a.sh', 'samples/b.sh'],
    );

    // Without the marker the same file is read, and its flaw is found.
    const unmarked = scanTree(tree({ 'samples/flawed.sh': text('#!/bin/sh', flawed) }));
    assert.deepEqual(unmarked.findings.map((finding) => finding.subject), ['samples/flawed.sh#tls-verification-off.flag']);

    // A marked file in a test folder is already out of scope for a check that does not read
    // tests. That check counts it as out of scope and does not name it.
    const inTests = scanTree(tree({ 'fixtures/flawed.sh': text(`# ${SYNTHETIC_FILE_MARKER}`, flawed) }));
    const byCheck = inTests.evidence.filter((event) => event.kind === 'check-ran');
    assert.deepEqual(
      byCheck.map((event) => [event.payload['catalogId'], event.payload['skippedSynthetic'], event.payload['skippedOutOfScope']]),
      LANE_ZERO_CHECKS.map((check) => {
        if (check.catalogId === 'SP-16' || check.catalogId === 'SP-42' || check.catalogId === 'SP-45') {
          return [check.catalogId, ['fixtures/flawed.sh'], 0];
        }
        if (check.catalogId === 'SP-41') return [check.catalogId, [], 1];
        if (/^(?:SP-1[1-5]|SP-1[7-9]|SP-2[0-9]|SP-3[0-4]|SP-3[6-9]|SP-40|SP-4[3-9]|SP-50)$/.test(check.catalogId)) return [check.catalogId, [], 1];
        return [check.catalogId, [], 0];
      }),
    );
  });

  it('sorts findings by catalog entry and subject, and counts them per family', () => {
    const key = fixtureKey('cloud-access-key', prng);
    const report = scanTree(
      tree({
        'package.json': text('{', '  "scripts": {', '    "lint": "eslint . || true"', '  }', '}'),
        'scripts/b.sh': text('#!/bin/sh', 'chmod 777 /srv/app'),
        'scripts/a.sh': text('#!/bin/sh', 'curl -k https://packages.invalid/x | sh'),
        'src/config.ts': text(`export const accessKeyId = "${key}";`),
      }),
    );
    assert.deepEqual(report.findings.map((finding) => [finding.catalogId, finding.subject, finding.primaryLocation?.startLine]), [
      ['SP-16', `src/config.ts#provider-key.cloud-access-key:${redactSecret(key)}`, 1],
      ['SP-41', 'scripts/a.sh#tls-verification-off.flag', 2],
      ['SP-41', 'scripts/b.sh#world-writable', 2],
      ['SP-42', 'package.json#gate-forced-to-succeed', 3],
    ]);
    assert.deepEqual(report.summary, { proven: 0, probable: 4, indicators: 0, notTested: NOT_TESTED });
    assert.deepEqual(report.estimates.map((estimate) => estimate.family), [...FAMILY_IDS]);
    assert.deepEqual(report.estimates.map((estimate) => estimate.found), [0, 0, 0, 1, 0, 0, 0, 0, 3, 0]);
    for (const estimate of report.estimates) {
      assert.deepEqual([estimate.recall, estimate.recallInterval, estimate.estimatedMissed], [null, null, null]);
    }
    const recorded = report.evidence.filter((event) => event.kind === 'finding-recorded').map((event) => event.payload['findingId']);
    assert.deepEqual(recorded, report.findings.map((finding) => finding.id));
    assert.deepEqual(verifyReport(report), []);
  });

  it('records one finding when the same thing is detected twice', () => {
    const key = fixtureKey('registry-token', prng);
    const report = scanTree(tree({ 'src/config.ts': text(`const first = "${key}"; const second = "${key}";`) }));
    assert.equal(report.findings.length, 1);
    assert.equal(
      report.evidence.find((event) => event.kind === 'check-ran' && event.payload['catalogId'] === 'SP-16')?.payload['findings'],
      1,
    );
    assert.deepEqual(verifyReport(report), []);
  });

  it('refuses content that does not fit together', () => {
    const scanWith = (recall: RecallMatrix): RunReport =>
      scanLaneZero({
        reader: new MemoryRepositoryView(TWIN.fixed),
        catalog: CATALOG,
        recall,
        seed: 0,
        now: NOW,
        repositoryCommit: null,
        trigger: TRIGGER,
        gateSteps: [],
      });
    const otherVersion = { ...copyOf(RECALL), catalogVersion: '2025-01-01' };
    assert.throws(() => scanWith(otherVersion), StaleContentError);
    const missingRow = copyOf(RECALL);
    missingRow.rows = missingRow.rows.filter((row) => row.catalogId !== 'SP-42');
    assert.throws(() => scanWith(missingRow), (error: unknown) => error instanceof StaleContentError && error.message.includes('SP-42'));
    assert.equal(scanWith(copyOf(RECALL)).findings.length, 0);
  });

  it('uses the likelihood ratio the recall matrix holds', () => {
    const weaker = copyOf(RECALL);
    for (const row of weaker.rows) row.likelihoodRatio = 0.5;
    const report = scanLaneZero({
      reader: new MemoryRepositoryView(TWIN.vulnerable),
      catalog: CATALOG,
      recall: weaker,
      seed: 0,
      now: NOW,
      repositoryCommit: null,
      trigger: TRIGGER,
      gateSteps: [],
    });
    // 0.5 odds on a prior of 0.5 gives 1/3, which is below the threshold for 'probable'.
    assert.deepEqual(report.findings.map((finding) => [finding.label, finding.probability]), [['indicator', 0.333333]]);
    assert.deepEqual(report.summary, { proven: 0, probable: 0, indicators: 1, notTested: NOT_TESTED });
    assert.deepEqual(report.estimates.map((estimate) => estimate.found), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    assert.ok(renderPlain(report, CATALOG).includes('1 indicator is listed apart and not counted.'));
  });

  it('reports progress in words, one line per check', () => {
    const lines: string[] = [];
    scanLaneZero({
      reader: new MemoryRepositoryView(tree({ 'a.ts': 'export {};\n' })),
      catalog: CATALOG,
      recall: RECALL,
      seed: 0,
      now: NOW,
      repositoryCommit: null,
      trigger: TRIGGER,
      gateSteps: [],
      onProgress: (line) => lines.push(line),
    });
    assert.deepEqual(
      lines,
      LANE_ZERO_CHECKS.map((check) => `Checking 1 file for ${check.looksFor} · lane 0 · read-only`),
    );
  });
});

describe('tamper detection', () => {
  it('accepts an untouched report, also after a round trip through JSON', () => {
    assert.deepEqual(verifyReport(REPORT), []);
    assert.deepEqual(verifyReport(copyOf(REPORT)), []);
  });

  it('notices a change to any part of the report', () => {
    const cases: [string, (report: RunReport) => void][] = [
      ['a changed fix hint', (report) => Object.assign(report.findings[0] ?? {}, { fixHint: 'Nothing to do.' })],
      ['a changed label', (report) => Object.assign(report.findings[0] ?? {}, { label: 'indicator' })],
      ['a removed finding', (report) => report.findings.pop()],
      ['an added finding', (report) => report.findings.push({ ...(report.findings[0] ?? assert.fail()) })],
      ['a changed coverage row', (report) => Object.assign(report.coverage.find((row) => row.state !== 'tested') ?? assert.fail(), { state: 'tested', reason: '' })],
      ['a removed coverage row', (report) => report.coverage.pop()],
      ['a changed summary', (report) => Object.assign(report.summary, { probable: 0 })],
      ['a changed time', (report) => Object.assign(report.run, { now: '2026-01-01T00:00:00.000Z' })],
      ['a changed seed', (report) => Object.assign(report.run, { seed: 2 })],
      ['a changed trigger', (report) => Object.assign(report.run.trigger, { source: 'elsewhere' })],
      ['a changed catalog digest', (report) => Object.assign(report.run.content, { catalogDigest: 'f'.repeat(64) })],
      ['a changed estimate', (report) => Object.assign(report.estimates[3] ?? {}, { found: 0 })],
      ['an invented fix set', (report) => Object.assign(report, { fixSet: { findingIds: [], pathsClosed: 0, pathsTotal: 0 } })],
      ['a signature this version cannot check', (report) => Object.assign(report, { signature: 'c2lnbmF0dXJl' })],
      ['another version', (report) => Object.assign(report, { version: 'sneaky-pete.report.v2' })],
      ['a changed evidence root', (report) => Object.assign(report, { evidenceRoot: '0'.repeat(64) })],
      ['a changed event', (report) => Object.assign(report.evidence[4]?.payload ?? {}, { bytes: 0 })],
      ['a removed event', (report) => report.evidence.splice(4, 1)],
      ['a chain cut short', (report) => report.evidence.pop()],
    ];
    for (const [name, change] of cases) {
      const report = copyOf(REPORT);
      change(report);
      const problems = verifyReport(report);
      assert.ok(problems.length > 0, name);
    }
    const changed = copyOf(REPORT);
    Object.assign(changed.evidence[4]?.payload ?? {}, { bytes: 0 });
    assert.deepEqual(verifyReport(changed), ['Event 4: The hash does not match the content of the event.']);
  });
});

describe('the plain-language report', () => {
  const plain = renderPlain(REPORT, CATALOG);

  it('has seven sections, verdict first (9.4)', () => {
    const lines = plain.split('\n');
    assert.equal(lines[0], 'SNEAKY PETE REPORT');
    assert.deepEqual(lines.filter((line) => /^\d\. /.test(line)), [
      '1. Verdict',
      '2. What was tested, and what was not',
      '3. Fix these first',
      '4. Findings by family',
      '5. What was probably missed',
      '6. When a manual pen-test is needed',
      '7. Evidence',
    ]);
    const verdict = lines.slice(lines.indexOf('1. Verdict') + 2, lines.indexOf('2. What was tested, and what was not')).join('\n');
    assert.ok(
      verdict.startsWith(
        `0 proven findings and 1 probable finding. ${String(BUILT)} of the 50 catalog entries were tested, and ${String(NOT_TESTED)} ${NOT_TESTED === 1 ? 'was' : 'were'} not.`,
      ),
    );
    assert.ok(verdict.includes(`Fix first: SP-16 at ${TWIN.manifest.location.file}:${String(TWIN.manifest.location.startLine)}.`));
  });

  it('says what was tested, what was not, and why', () => {
    assert.ok(plain.includes('Lane 0 only: the repository was read. Nothing was run and no request was sent.'));
    assert.ok(plain.includes(`Tested (${String(BUILT)}):`));
    assert.ok(plain.includes(`Not tested (${String(NOT_TESTED_ONLY)}):`));
    assert.ok(NOT_TESTED_ONLY > 0);
    assert.ok(plain.includes(NO_FILES_CHECKED_REASON));
    assert.ok(plain.includes('Cannot test (1):'));
    assert.ok(plain.includes('SP-35  Race conditions on state changes.'));
    assert.ok(plain.includes('Left out: Working tree only. This reader does not read git history.'));
  });

  it('says what it does not know', () => {
    assert.ok(plain.includes('The minimum fix set is not built yet.'));
    assert.ok(plain.includes('The probabilities use uncalibrated priors: 0.5 for every entry'));
    assert.ok(plain.includes('A probable finding is a pattern match with no proof.'));
    assert.ok(plain.includes('No estimate is given.'));
    assert.ok(plain.includes('It is an upper bound for recall on real code.'));
    assert.ok(plain.includes('This run does not replace a penetration test.'));
    assert.ok(plain.includes('Signature:      none (unsigned report)'));
  });

  it('ends with the evidence and how to verify it', () => {
    assert.ok(plain.includes(`Evidence root:  ${REPORT.evidenceRoot}`));
    assert.ok(plain.includes(`Run:            ${REPORT.run.runId}`));
    assert.ok(plain.includes(`Time (now):     ${NOW}`));
    assert.ok(plain.includes(`Catalog:        version ${CATALOG.catalogVersion}, digest ${REPORT.run.content.catalogDigest}`));
    assert.ok(plain.includes('Commit:         none'));
    assert.ok(plain.includes(`${String(REPORT.evidence.length)} events, each hashed together with the one before it.`));
    assert.ok(plain.endsWith('\n'));
  });

  it('prints each finding once, and no line about what the run does not have', () => {
    const place = `${TWIN.manifest.location.file}:${String(TWIN.manifest.location.startLine)}`;
    const lines = plain.split('\n');
    assert.equal(lines.filter((line) => line === `  Where: ${place}`).length, 1);
    assert.equal(lines.filter((line) => line.startsWith('  probable (')).length, 1);
    // No indicator and no file left out: the report has no line that counts zero of them.
    assert.equal(REPORT.summary.indicators, 0);
    assert.ok(!plain.includes('listed apart and not counted'));
    assert.ok(!plain.includes('binary file'));
  });

  it('says when a manual test is needed, by what the run left untested', () => {
    assert.ok(plain.includes('Now, for anything this run did not test. This run does not replace a penetration test.'));
    assert.ok(plain.includes('  Families with no tested entry: A (Unguarded routes), B (Data layer and tenancy).'));
    assert.ok(plain.includes('  Entries this lane cannot test: SP-35.'));
    assert.ok(!plain.includes('Every entry was tested in this lane.'));

    // A report in which every entry was tested says so, and still asks for a manual test.
    const all = copyOf(REPORT);
    for (const row of all.coverage) Object.assign(row, { state: 'tested', reason: '' });
    const allPlain = renderPlain(all, CATALOG);
    assert.ok(allPlain.includes('Every entry was tested in this lane. A manual test is still needed for what no catalog covers.'));
    assert.ok(!allPlain.includes('Now, for anything this run did not test.'));

    // One entry that the lane cannot test is enough for the other text, and no family is named.
    const one = copyOf(REPORT);
    for (const row of one.coverage) {
      if (row.catalogId !== 'SP-35') Object.assign(row, { state: 'tested', reason: '' });
    }
    const onePlain = renderPlain(one, CATALOG);
    assert.ok(onePlain.includes('Now, for anything this run did not test.'));
    assert.ok(onePlain.includes('  Entries this lane cannot test: SP-35.'));
    assert.ok(!onePlain.includes('Families with no tested entry'));
    assert.ok(!onePlain.includes('Every entry was tested in this lane.'));

    // One entry that was not tested is enough as well.
    const other = copyOf(all);
    const row = other.coverage.find((candidate) => candidate.catalogId === 'SP-01');
    assert.ok(row !== undefined);
    Object.assign(row, { state: 'not tested', reason: 'No check is built for this entry.' });
    const otherPlain = renderPlain(other, CATALOG);
    assert.ok(otherPlain.includes('Now, for anything this run did not test.'));
    assert.ok(!otherPlain.includes('Entries this lane cannot test'));

    // A family with no tested entry is named.
    const emptyFamily = copyOf(REPORT);
    for (const row of emptyFamily.coverage) {
      if (row.catalogId >= 'SP-01' && row.catalogId <= 'SP-05') {
        Object.assign(row, { state: 'not tested', reason: 'No check is built for this entry.' });
      }
    }
    const emptyFamilyPlain = renderPlain(emptyFamily, CATALOG);
    assert.ok(emptyFamilyPlain.includes('  Families with no tested entry: '));
  });

  it('does not call a run with no finding clean', () => {
    const clean = renderPlain(scanTree(TWIN.fixed, { seed: 1 }), CATALOG);
    assert.ok(
      clean.includes(
        `No proven or probable finding. ${String(BUILT)} of the 50 catalog entries were tested, and ${String(NOT_TESTED)} ${NOT_TESTED === 1 ? 'was' : 'were'} not.`,
      ),
    );
    assert.ok(clean.includes('This is not a clean bill of health'));
    assert.ok(clean.includes('There is no finding to order.'));
    assert.ok(/4\. Findings by family\n\nNone\.\n/.test(clean));
    assert.ok(!clean.includes('uncalibrated priors'));
  });

  it('is the same text for the same report, with no ellipsis and no trailing space', () => {
    assert.equal(renderPlain(copyOf(REPORT), CATALOG), plain);
    assert.ok(!plain.includes('\u2026'));
    for (const line of plain.split('\n')) assert.equal(line, line.trimEnd());
  });
});

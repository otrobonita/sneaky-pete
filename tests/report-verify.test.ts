// SP-ACC-013: for 100 seeded reports, changing any single byte of any evidence event makes
// `report verify` fail at that event. Also covers the Ed25519 report signature and the CLI.

import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { generateTwin } from '../src/bench/twins.js';
import { canonicalize } from '../src/core/canonical.js';
import { sha256Hex } from '../src/core/hash.js';
import type { EvidenceEvent, RunReport } from '../src/core/types.js';
import { privateKeyFromSeed, publicKeyOf, signEd25519 } from '../src/gate/ed25519.js';
import { verifyReport } from '../src/report/ledger.js';
import { signReport } from '../src/report/signing.js';
import { ROOT, cli, removeFolder, scanTree, temporaryFolder } from './helpers.js';

const signingKey = privateKeyFromSeed(Buffer.from(sha256Hex('pete-report-signing-key'), 'hex'));
const signingPublic = publicKeyOf(signingKey);
const otherKey = privateKeyFromSeed(Buffer.from(sha256Hex('pete-report-signing-other'), 'hex'));
const otherPublic = publicKeyOf(otherKey);

function signedReport(report: RunReport): RunReport {
  return signReport(report, (message) => signEd25519(message, signingKey));
}

function changedReport(report: RunReport, index: number, event: EvidenceEvent): RunReport {
  const evidence = report.evidence.map((candidate, position) => (position === index ? event : candidate));
  return { ...report, evidence };
}

/**
 * Changes one alphanumeric byte of an event's canonical JSON to another byte and parses the
 * result. Returns null for a position where that would not give a JSON object.
 */
function byteChange(event: EvidenceEvent, position: number): EvidenceEvent | null {
  const text = canonicalize(event);
  const ch = text[position];
  if (ch === undefined) return null;
  let replacement: string | null = null;
  if (/[a-z]/.test(ch)) replacement = ch === 'a' ? 'b' : 'a';
  if (/[A-Z]/.test(ch)) replacement = ch === 'A' ? 'B' : 'A';
  if (/[0-9]/.test(ch)) replacement = ch === '0' ? '1' : '0';
  if (replacement === null) return null;
  try {
    const parsed = JSON.parse(text.slice(0, position) + replacement + text.slice(position + 1)) as unknown;
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as EvidenceEvent;
  } catch {
    // This byte is part of JSON syntax or of a word such as `true`; another byte will do.
  }
  return null;
}

function firstByteChange(event: EvidenceEvent, start: number): EvidenceEvent {
  const text = canonicalize(event);
  for (let step = 0; step < text.length; step += 1) {
    const changed = byteChange(event, (start + step) % text.length);
    if (changed !== null) return changed;
  }
  throw new Error('No byte of the event could be changed without breaking JSON.');
}

describe('SP-ACC-013: the signed report and report verify', () => {
  it('signs the canonical report with Ed25519 and verifies it with the signer\'s public key', () => {
    const unsigned = scanTree(generateTwin('SP-16', 1).vulnerable, { seed: 1 });
    assert.equal(unsigned.signature, null);
    const signed = signedReport(unsigned);
    assert.equal(unsigned.signature, null);
    assert.match(signed.signature ?? '', /^[A-Za-z0-9_-]{86}$/);
    assert.deepEqual(verifyReport(signed, { publicKey: signingPublic }), []);
    assert.deepEqual(verifyReport(signed), [
      'The report is signed. Give the signer\'s public key to check the signature.',
    ]);
    assert.ok(verifyReport(signed, { publicKey: otherPublic }).includes('The report signature does not match the report.'));
    const tampered = { ...signed, summary: { ...signed.summary, probable: signed.summary.probable + 1 } };
    assert.ok(verifyReport(tampered, { publicKey: signingPublic }).length > 0);
    assert.deepEqual(verifyReport(unsigned), []);

    // Stripping the signature must not turn a signed report into a "valid" unsigned one
    // when the caller gave the signer's public key (review finding 1).
    const stripped = { ...signed, signature: null };
    assert.deepEqual(verifyReport(stripped), []);
    assert.deepEqual(verifyReport(stripped, { publicKey: signingPublic }), [
      'The report is unsigned. A public key was given, so a signature was expected.',
    ]);
    assert.ok(verifyReport(stripped, { publicKey: otherPublic }).length > 0);
  });

  it('report verify accepts a valid signed report and reports the first failing event', () => {
    const folder = temporaryFolder();
    try {
      const report = scanTree(generateTwin('SP-16', 2).fixed, { seed: 2 });
      const signed = signedReport(report);
      const signedFile = join(folder, 'signed.json');
      writeFileSync(signedFile, canonicalize(signed), 'utf8');

      const ok = cli(['report', 'verify', signedFile, '--key', signingPublic], ROOT);
      assert.equal(ok.code, 0, ok.stderr);
      assert.equal(ok.stdout, 'Valid.\n');

      const json = cli(['report', 'verify', signedFile, '--key', signingPublic, '--json'], ROOT);
      assert.equal(json.code, 0, json.stderr);
      assert.equal(json.stdout, canonicalize({ valid: true }));

      const noKey = cli(['report', 'verify', signedFile], ROOT);
      assert.equal(noKey.code, 1);
      assert.equal(noKey.stdout, '');
      assert.match(noKey.stderr, /signed/);

      const wrongKey = cli(['report', 'verify', signedFile, '--key', otherPublic], ROOT);
      assert.equal(wrongKey.code, 1);
      assert.equal(wrongKey.stdout, '');
      assert.match(wrongKey.stderr, /signature does not match/);

      const unsignedFile = join(folder, 'unsigned.json');
      writeFileSync(unsignedFile, canonicalize(report), 'utf8');
      const unsignedWithKey = cli(['report', 'verify', unsignedFile, '--key', signingPublic], ROOT);
      assert.equal(unsignedWithKey.code, 1);
      assert.equal(unsignedWithKey.stdout, '');
      assert.match(unsignedWithKey.stderr, /unsigned/);

      const eventIndex = signed.evidence.findIndex((event) => event.kind === 'check-ran');
      const event = signed.evidence[eventIndex];
      assert.ok(event !== undefined);
      const changed = firstByteChange(event, canonicalize(event).length - 5);
      const broken = changedReport(signed, eventIndex, changed);
      const brokenFile = join(folder, 'broken.json');
      writeFileSync(brokenFile, canonicalize(broken), 'utf8');
      const failed = cli(['report', 'verify', brokenFile, '--key', signingPublic], ROOT);
      assert.equal(failed.code, 1);
      assert.equal(failed.stdout, '');
      assert.ok(failed.stderr.startsWith(`Event ${String(eventIndex)}:`), failed.stderr);
      const problems = verifyReport(broken, { publicKey: signingPublic });
      assert.ok(problems[0]?.startsWith(`Event ${String(eventIndex)}:`));
    } finally {
      removeFolder(folder);
    }
  });

  it('for 100 seeded reports, a changed byte in every evidence event fails first at that event', () => {
    let compared = 0;
    for (let seed = 0; seed < 100; seed += 1) {
      const pair = generateTwin('SP-16', (seed % 25) + 1);
      const report = scanTree(seed % 2 === 0 ? pair.vulnerable : pair.fixed, { seed });
      for (let index = 0; index < report.evidence.length; index += 1) {
        const event = report.evidence[index];
        if (event === undefined) continue;
        const changed = firstByteChange(event, (seed * 13 + index * 7) % canonicalize(event).length);
        const problems = verifyReport(changedReport(report, index, changed));
        assert.ok(
          problems[0]?.startsWith(`Event ${String(index)}:`),
          `seed ${String(seed)} event ${String(index)}: ${String(problems[0])}`,
        );
        compared += 1;
      }
    }
    assert.equal(compared, 8350);
  });

  it('fails at the event for every byte of every evidence event of one report that can be changed', () => {
    const report = scanTree(generateTwin('SP-16', 1).vulnerable, { seed: 1 });
    let tried = 0;
    for (let index = 0; index < report.evidence.length; index += 1) {
      const event = report.evidence[index];
      if (event === undefined) continue;
      const text = canonicalize(event);
      for (let position = 0; position < text.length; position += 1) {
        const changed = byteChange(event, position);
        if (changed === null) continue;
        const problems = verifyReport(changedReport(report, index, changed));
        assert.ok(
          problems[0]?.startsWith(`Event ${String(index)}:`),
          `event ${String(index)} byte ${String(position)}: ${String(problems[0])}`,
        );
        tried += 1;
      }
    }
    assert.ok(tried > 10_000, `tried ${String(tried)} byte changes`);
  });

  it('refuses a file that is not a report, and an unsigned report needs no key', () => {
    const folder = temporaryFolder();
    try {
      const notReport = join(folder, 'not-report.json');
      writeFileSync(notReport, '{"hello":true}', 'utf8');
      const bad = cli(['report', 'verify', notReport], ROOT);
      assert.equal(bad.code, 2);
      assert.equal(bad.stdout, '');

      const unsigned = scanTree(generateTwin('SP-16', 1).vulnerable, { seed: 1 });
      const unsignedFile = join(folder, 'unsigned.json');
      writeFileSync(unsignedFile, canonicalize(unsigned), 'utf8');
      const ok = cli(['report', 'verify', unsignedFile], ROOT);
      assert.equal(ok.code, 0, ok.stderr);
      assert.equal(ok.stdout, 'Valid.\n');
      assert.equal(readFileSync(unsignedFile, 'utf8'), canonicalize(unsigned));
    } finally {
      removeFolder(folder);
    }
  });

  it('reports a malformed report as an input error and returns JSON details for an invalid report', () => {
    const folder = temporaryFolder();
    try {
      const report = scanTree(generateTwin('SP-16', 1).vulnerable, { seed: 1 });
      const malformed = { ...report } as unknown as Record<string, unknown>;
      delete malformed['findings'];
      const malformedFile = join(folder, 'malformed.json');
      writeFileSync(malformedFile, JSON.stringify(malformed), 'utf8');
      const bad = cli(['report', 'verify', malformedFile], ROOT);
      assert.equal(bad.code, 2);
      assert.equal(bad.stdout, '');
      assert.match(bad.stderr, /malformed/);

      const broken = { ...report, evidenceRoot: '0'.repeat(64) };
      const brokenFile = join(folder, 'broken.json');
      writeFileSync(brokenFile, JSON.stringify(broken), 'utf8');
      const failed = cli(['report', 'verify', brokenFile, '--json'], ROOT);
      assert.equal(failed.code, 1);
      const parsed = JSON.parse(failed.stdout) as { valid: boolean; problems: string[] };
      assert.equal(parsed.valid, false);
      assert.ok(parsed.problems.length > 0);
      assert.equal(failed.stderr, '');
    } finally {
      removeFolder(folder);
    }
  });
});

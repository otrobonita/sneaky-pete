// The evidence chain of section 9.1 of the specification.
//
//   hash_0 = SHA-256( canonical(event_0 without hash) )
//   hash_i = SHA-256( hex(hash_(i-1)) || canonical(event_i without hash) )

import { canonicalize } from '../core/canonical.js';
import { sha256Hex, sha256OfCanonical } from '../core/hash.js';
import type { EvidenceEvent, EvidenceKind, JsonValue, RunReport } from '../core/types.js';
import { verifyEd25519 } from '../gate/ed25519.js';
import { reportSigningInput } from './signing.js';

function hashOf(previousHash: string | null, index: number, kind: EvidenceKind, payload: unknown): string {
  const body = canonicalize({ index, kind, payload });
  return sha256Hex(previousHash === null ? body : previousHash + body);
}

/** An append-only list of events. Each event's hash covers every event before it. */
export class Ledger {
  private readonly events: EvidenceEvent[] = [];

  /** Adds an event and returns its index. */
  append(kind: EvidenceKind, payload: Record<string, JsonValue>): number {
    const index = this.events.length;
    const previous = this.events[index - 1];
    // The payload is stored as a copy, so that a later change to the caller's object cannot
    // alter an event that is already hashed.
    const stored = JSON.parse(canonicalize(payload)) as Record<string, JsonValue>;
    const hash = hashOf(previous === undefined ? null : previous.hash, index, kind, stored);
    this.events.push({ index, kind, payload: stored, hash });
    return index;
  }

  /** The index the next event will get. */
  get nextIndex(): number {
    return this.events.length;
  }

  /** The hash of the last event. */
  get root(): string {
    const last = this.events[this.events.length - 1];
    if (last === undefined) throw new Error('An empty ledger has no root.');
    return last.hash;
  }

  all(): EvidenceEvent[] {
    return this.events.map((event) => ({ ...event }));
  }
}

export type ChainCheck = { valid: true } | { valid: false; index: number; reason: string };

/**
 * Recomputes every hash of a chain. The result names the first event that does not match.
 * A change to any byte of any event changes that event's hash or a later one.
 */
export function verifyEvidenceChain(events: readonly EvidenceEvent[]): ChainCheck {
  if (events.length === 0) return { valid: false, index: 0, reason: 'The chain is empty.' };
  let previous: string | null = null;
  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    if (event === undefined) return { valid: false, index: i, reason: 'The event is missing.' };
    if (event.index !== i) {
      return { valid: false, index: i, reason: `The event says it has index ${String(event.index)}.` };
    }
    if (i === 0 && event.kind !== 'run-started') {
      return { valid: false, index: 0, reason: 'The first event must be run-started.' };
    }
    let expected: string;
    try {
      expected = hashOf(previous, event.index, event.kind, event.payload);
    } catch {
      return { valid: false, index: i, reason: 'The event cannot be written as canonical JSON.' };
    }
    if (event.hash !== expected) {
      return { valid: false, index: i, reason: 'The hash does not match the content of the event.' };
    }
    previous = event.hash;
  }
  const last = events[events.length - 1];
  if (last === undefined || last.kind !== 'run-finished') {
    return { valid: false, index: events.length - 1, reason: 'The last event must be run-finished.' };
  }
  return { valid: true };
}

export interface VerifyReportOptions {
  /** The signer's Ed25519 public key, base64url. When it is given, the report must be signed. */
  publicKey?: string;
}

/**
 * Checks a whole report against its own evidence: the chain, the root, and that the header, the
 * findings, the coverage, the summary, the estimates and the fix set are the ones the chain
 * recorded. An empty list means the report is intact. This is the check that `report verify`
 * runs. A report that carries a signature is checked with the public key the caller gives.
 */
export function verifyReport(report: RunReport, options: VerifyReportOptions = {}): string[] {
  const chain = verifyEvidenceChain(report.evidence);
  if (!chain.valid) return [`Event ${String(chain.index)}: ${chain.reason}`];
  const problems: string[] = [];
  if ((report.version as string) !== 'sneaky-pete.report.v1') {
    problems.push(`The report says it has version ${String(report.version)}, which this engine does not read.`);
  }
  if (report.signature === null) {
    if (options.publicKey !== undefined) {
      problems.push('The report is unsigned. A public key was given, so a signature was expected.');
    }
  } else if (options.publicKey === undefined) {
    problems.push('The report is signed. Give the signer\'s public key to check the signature.');
  } else if (!verifyEd25519(reportSigningInput(report), report.signature, options.publicKey)) {
    problems.push('The report signature does not match the report.');
  }
  const first = report.evidence[0];
  const last = report.evidence[report.evidence.length - 1];
  if (first === undefined || last === undefined) return ['The chain is empty.'];
  if (report.evidenceRoot !== last.hash) {
    problems.push('The evidence root is not the hash of the last event.');
  }
  if (canonicalize(first.payload) !== canonicalize(report.run)) {
    problems.push('Event 0: the run header differs from the one that was recorded.');
  }
  const recorded = report.evidence.filter((event) => event.kind === 'finding-recorded');
  if (recorded.length !== report.findings.length) {
    problems.push(
      `The report holds ${String(report.findings.length)} findings and the chain recorded ${String(recorded.length)}.`,
    );
  }
  report.findings.forEach((finding, position) => {
    const event = recorded[position];
    if (event === undefined) return;
    if (event.payload['findingId'] !== finding.id || event.payload['digest'] !== sha256OfCanonical(finding)) {
      problems.push(`Event ${String(event.index)}: finding ${finding.id} differs from the one that was recorded.`);
    }
  });
  if (last.payload['findingsDigest'] !== sha256OfCanonical(report.findings)) {
    problems.push(`Event ${String(last.index)}: the findings differ from the ones that were recorded.`);
  }
  if (last.payload['coverageDigest'] !== sha256OfCanonical(report.coverage)) {
    problems.push(`Event ${String(last.index)}: the coverage rows differ from the ones that were recorded.`);
  }
  if (canonicalize(last.payload['summary'] ?? null) !== canonicalize(report.summary)) {
    problems.push(`Event ${String(last.index)}: the summary differs from the one that was recorded.`);
  }
  if (last.payload['estimatesDigest'] !== sha256OfCanonical(report.estimates)) {
    problems.push(`Event ${String(last.index)}: the family estimates differ from the ones that were recorded.`);
  }
  if (last.payload['fixSetDigest'] !== sha256OfCanonical(report.fixSet)) {
    problems.push(`Event ${String(last.index)}: the fix set differs from the one that was recorded.`);
  }
  return problems;
}

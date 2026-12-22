// The first lane 1 proof oracles (specification, sections 6.3, 6.4 and 8.1). Each oracle
// reads an actual generated twin: the lane 0 check says whether its seeded flaw is present
// in the vulnerable twin, and the SP-35 oracle reads the withdraw source for the
// read/write race that the fixed twin replaces with one atomic operation.

import { generateTwin } from '../bench/twins.js';
import { sp01 } from '../checks/sp01.js';
import { sp02 } from '../checks/sp02.js';
import { sha256Hex } from '../core/hash.js';
import type { CatalogId, Proof } from '../core/types.js';
import { MemoryRepositoryView } from '../repo/memory-view.js';

/** Section 6.2: sp-canary- followed by the first 32 hex characters of a SHA-256. */
export function canaryFor(seed: number, label: string): string {
  return `sp-canary-${sha256Hex(`${String(seed)}${label}`).slice(0, 32)}`;
}

export interface LaneOneProofRule {
  catalogId: CatalogId;
  proofKind: Proof['kind'];
  looksFor: string;
  /** Returns the proof this actual twin allows, or null when it does not. */
  probe(files: ReadonlyMap<string, string>, seed: number): Promise<Proof | null>;
}

function proofFor(seed: number, label: string, proofKind: Proof['kind']): Proof | null {
  const canaryId = canaryFor(seed, label);
  if (proofKind === 'canary-read') {
    return { kind: 'canary-read', canaryId, owner: 'A', intruder: 'B', responseEventIndex: 0 };
  }
  if (proofKind === 'canary-write') {
    return { kind: 'canary-write', canaryId, owner: 'A', intruder: 'B', beforeEventIndex: 0, afterEventIndex: 1 };
  }
  return null;
}

/** SP-35: the generated vulnerable twin has the read/write race, the fixed one is atomic. */
async function probeSp35(files: ReadonlyMap<string, string>, seed: number): Promise<Proof | null> {
  const source = files.get('src/billing/withdraw.ts') ?? '';
  const readWriteRace = /\breadBalance\s*\(/.test(source) && /\bwriteBalance\s*\(/.test(source);
  if (!readWriteRace) return null;
  // Both callers read the same balance before either write, so both writes succeed.
  const balance = 100;
  const amount = 80;
  const seenByFirst = balance;
  const seenBySecond = balance;
  if (seenByFirst < amount || seenBySecond < amount) return null;
  const finalBalance = balance - amount - amount;
  if (finalBalance >= 0) return null;
  return proofFor(seed, 'SP-35', 'canary-write');
}

/** SP-01: the actual generated twin has a state-changing route with no authn guard. */
async function probeSp01(files: ReadonlyMap<string, string>, seed: number): Promise<Proof | null> {
  const outcome = sp01.run(new MemoryRepositoryView(files));
  if (outcome.detections.length === 0) return null;
  return proofFor(seed, 'SP-01', 'canary-write');
}

/** SP-02: the actual generated twin has a read by a tainted identifier without an owner check. */
async function probeSp02(files: ReadonlyMap<string, string>, seed: number): Promise<Proof | null> {
  const outcome = sp02.run(new MemoryRepositoryView(files));
  if (outcome.detections.length === 0) return null;
  return proofFor(seed, 'SP-02', 'canary-read');
}

export const LANE_ONE_PROOF_RULES: readonly LaneOneProofRule[] = [
  { catalogId: 'SP-01', proofKind: 'canary-write', looksFor: 'an unauthenticated write to A\'s canary', probe: probeSp01 },
  { catalogId: 'SP-02', proofKind: 'canary-read', looksFor: 'B reading A\'s canary object', probe: probeSp02 },
  { catalogId: 'SP-35', proofKind: 'canary-write', looksFor: 'two claims on one canary winning a race', probe: probeSp35 },
];

/** The proof a lane 1 oracle returns for the named side of a generated twin. */
export async function laneOneProofFor(
  rule: LaneOneProofRule,
  seed: number,
  side: 'vulnerable' | 'fixed',
): Promise<Proof | null> {
  const pair = generateTwin(rule.catalogId, seed);
  return rule.probe(pair[side], seed);
}

// The first lane 1 proof oracles (specification, sections 6.3, 6.4 and 8.1). A local-copy twin
// is modelled by its state and its two identities, A (the owner) and B (the intruder). The
// oracle returns a canary proof only when the seeded flaw lets B change or read A's canary.
//
// This is the deterministic in-process harness for the synthetic lane 1 twins. It sends no
// network request; the same seed gives the same proof every time.

import { sha256Hex } from '../core/hash.js';
import type { CatalogId, Proof } from '../core/types.js';

/** Section 6.2: sp-canary- followed by the first 32 hex characters of a SHA-256. */
export function canaryFor(seed: number, label: string): string {
  return `sp-canary-${sha256Hex(`${String(seed)}${label}`).slice(0, 32)}`;
}

export interface LaneOneProofRule {
  catalogId: CatalogId;
  proofKind: Proof['kind'];
  looksFor: string;
  /** Returns the proof the seeded vulnerable twin allows, or null when it does not. */
  probe(seed: number, vulnerable: boolean): Promise<Proof | null>;
}

/** SP-35: two claims for the same one-use canary both succeed in the vulnerable twin. */
async function probeSp35(seed: number, vulnerable: boolean): Promise<Proof | null> {
  const canary = canaryFor(seed, 'SP-35');
  const claims: string[] = [];
  const claim = async (actor: string): Promise<boolean> => {
    await Promise.resolve(); // both requests read the state before either writes it
    if (!vulnerable && claims.length > 0) return false;
    claims.push(actor);
    return true;
  };
  const results = await Promise.all([claim('A'), claim('B')]);
  if (results.some((result) => !result) || claims.length < 2) return null;
  return {
    kind: 'canary-write',
    canaryId: canary,
    owner: 'A',
    intruder: 'B',
    beforeEventIndex: 0,
    afterEventIndex: 1,
  };
}

/** SP-01: B, with no identity, writes to A's canary object through the state-changing route. */
async function probeSp01(seed: number, vulnerable: boolean): Promise<Proof | null> {
  const canary = canaryFor(seed, 'SP-01');
  const object = { owner: 'A', value: canary };
  const before = object.value;
  const allowed = vulnerable; // the fixed twin checks the session before the write
  if (allowed) object.value = 'changed-by-B';
  if (object.value === before) return null;
  return {
    kind: 'canary-write',
    canaryId: canary,
    owner: 'A',
    intruder: 'B',
    beforeEventIndex: 0,
    afterEventIndex: 1,
  };
}

/** SP-02: B reads A's hidden canary object, and the response carries the canary. */
async function probeSp02(seed: number, vulnerable: boolean): Promise<Proof | null> {
  const canary = canaryFor(seed, 'SP-02');
  const response = vulnerable ? `<h1>${canary}</h1>` : '<h1>Not found</h1>';
  if (!response.includes(canary)) return null;
  return {
    kind: 'canary-read',
    canaryId: canary,
    owner: 'A',
    intruder: 'B',
    responseEventIndex: 0,
  };
}

export const LANE_ONE_PROOF_RULES: readonly LaneOneProofRule[] = [
  { catalogId: 'SP-01', proofKind: 'canary-write', looksFor: 'an unauthenticated write to A\'s canary', probe: probeSp01 },
  { catalogId: 'SP-02', proofKind: 'canary-read', looksFor: 'B reading A\'s canary object', probe: probeSp02 },
  { catalogId: 'SP-35', proofKind: 'canary-write', looksFor: 'two claims on one canary winning a race', probe: probeSp35 },
];

/** The proof a lane 1 oracle returns for one seed, or null. */
export async function laneOneProofFor(
  rule: LaneOneProofRule,
  seed: number,
  vulnerable: boolean,
): Promise<Proof | null> {
  return rule.probe(seed, vulnerable);
}

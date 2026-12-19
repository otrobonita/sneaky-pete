// The catalog contract of section 2.1 of the specification, as a validator. No file is read here.

import { sha256OfCanonical } from './hash.js';
import type {
  BuildStatus,
  Catalog,
  CatalogEntry,
  CatalogId,
  EvidenceGrade,
  FamilyId,
  Impact,
  Lane,
  LaneProfile,
  ProofType,
} from './types.js';

export const FAMILY_IDS: readonly FamilyId[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];

export const FAMILY_TITLES: Readonly<Record<FamilyId, string>> = {
  A: 'Unguarded routes',
  B: 'Data layer and tenancy',
  C: 'Identity and sessions',
  D: 'Secrets and configuration',
  E: 'Injection and unsafe output',
  F: 'Trust boundary',
  G: 'Resources and failure handling',
  H: 'Supply chain and delivery',
  I: 'Agent residue',
  J: 'AI features inside the app',
};

export const CATALOG_SIZE = 50;
export const ENTRIES_PER_FAMILY = 5;

const IMPACTS: readonly Impact[] = ['read-only', 'canary-write', 'intrusive'];
const GRADES: readonly EvidenceGrade[] = ['A', 'B', 'C'];
const PROOF_TYPES: readonly ProofType[] = ['structural', 'canary-read', 'canary-write', 'observation'];
const STATUSES: readonly BuildStatus[] = ['not built', 'built', 'calibrated'];

/** The identifier at a 0-based position: 'SP-01' for 0, 'SP-50' for 49. */
export function catalogIdAt(index: number): CatalogId {
  return `SP-${String(index + 1).padStart(2, '0')}`;
}

/** The family at a 0-based position: five entries per family, in order. */
export function familyAt(index: number): FamilyId {
  const family = FAMILY_IDS[Math.floor(index / ENTRIES_PER_FAMILY)];
  if (family === undefined) throw new RangeError(`No family for catalog position ${index}.`);
  return family;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function checkLanes(id: string, value: unknown, errors: string[]): void {
  if (!Array.isArray(value) || value.length === 0) {
    errors.push(`${id}: "lanes" must list at least one lane profile.`);
    return;
  }
  let previous = -1;
  for (const item of value) {
    if (!isRecord(item)) {
      errors.push(`${id}: a lane profile must be an object.`);
      continue;
    }
    const profile = item as Partial<LaneProfile>;
    const lane = profile.lane;
    if (lane !== 0 && lane !== 1 && lane !== 2) {
      errors.push(`${id}: a lane must be 0, 1 or 2.`);
      continue;
    }
    if (lane <= previous) errors.push(`${id}: lane profiles must be in lane order, one per lane.`);
    previous = lane;
    if (profile.impact === undefined || !IMPACTS.includes(profile.impact)) {
      errors.push(`${id}: lane ${lane} has an unknown impact.`);
    }
    const requests = profile.maxRequestsPerSubject;
    if (typeof requests !== 'number' || !Number.isInteger(requests) || requests < 0) {
      errors.push(`${id}: lane ${lane} needs a whole, non-negative "maxRequestsPerSubject".`);
    }
    if (lane === 0 && profile.impact !== 'read-only') {
      errors.push(`${id}: the lane 0 profile must be read-only.`);
    }
    if (lane === 0 && requests !== 0) {
      errors.push(`${id}: the lane 0 profile must allow 0 requests.`);
    }
    if (lane === 2 && profile.impact === 'intrusive') {
      errors.push(`${id}: an intrusive profile is not allowed in lane 2.`);
    }
  }
}

function checkEntry(value: unknown, index: number, errors: string[]): void {
  const expectedId = catalogIdAt(index);
  if (!isRecord(value)) {
    errors.push(`${expectedId}: the entry must be an object.`);
    return;
  }
  const entry = value as Partial<CatalogEntry>;
  if (entry.id !== expectedId) {
    errors.push(`Position ${index + 1} must hold ${expectedId}, found ${String(entry.id)}.`);
  }
  if (entry.family !== familyAt(index)) {
    errors.push(`${expectedId}: the family must be ${familyAt(index)}.`);
  }
  for (const field of ['title', 'whyRulesMissIt'] as const) {
    if (typeof entry[field] !== 'string' || entry[field].trim() === '') {
      errors.push(`${expectedId}: "${field}" must be a non-empty string.`);
    }
  }
  checkLanes(expectedId, entry.lanes, errors);
  if (entry.evidence === undefined || !GRADES.includes(entry.evidence)) {
    errors.push(`${expectedId}: the evidence grade must be A, B or C.`);
  }
  if (!isStringList(entry.cwe) || entry.cwe.length === 0 || !entry.cwe.every((c) => /^CWE-\d+$/.test(c))) {
    errors.push(`${expectedId}: "cwe" must list identifiers such as CWE-639.`);
  }
  if (typeof entry.owaspTop10_2025 !== 'string' || !/^A(?:0[1-9]|10)$/.test(entry.owaspTop10_2025)) {
    errors.push(`${expectedId}: "owaspTop10_2025" must be A01 to A10.`);
  }
  if (entry.mappingStatus !== 'draft' && entry.mappingStatus !== 'confirmed') {
    errors.push(`${expectedId}: "mappingStatus" must be draft or confirmed.`);
  }
  if (!isStringList(entry.references)) {
    errors.push(`${expectedId}: "references" must be a list of strings.`);
  }
  if (!isStringList(entry.proofTypes) || !entry.proofTypes.every((p) => PROOF_TYPES.includes(p as ProofType))) {
    errors.push(`${expectedId}: "proofTypes" holds an unknown proof type.`);
  }
  if (entry.status === undefined || !STATUSES.includes(entry.status)) {
    errors.push(`${expectedId}: "status" must be not built, built or calibrated.`);
  }
}

/** Checks a parsed catalog file against section 2.1. An empty list means the catalog is valid. */
export function validateCatalog(value: unknown): string[] {
  const errors: string[] = [];
  if (!isRecord(value)) return ['The catalog file must hold an object.'];
  if (typeof value['catalogVersion'] !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value['catalogVersion'])) {
    errors.push('"catalogVersion" must be a date such as 2026-12-19.');
  }
  const entries = value['entries'];
  if (!Array.isArray(entries)) return [...errors, '"entries" must be a list.'];
  if (entries.length !== CATALOG_SIZE) {
    errors.push(`The catalog must hold exactly ${CATALOG_SIZE} entries, found ${entries.length}.`);
  }
  entries.slice(0, CATALOG_SIZE).forEach((entry, index) => checkEntry(entry, index, errors));
  return errors;
}

/** Section 9.6: the catalog digest, the SHA-256 of the canonical catalog. */
export function catalogDigest(catalog: Catalog): string {
  return sha256OfCanonical(catalog);
}

/** The lanes an entry runs in, in order. */
export function lanesOf(entry: CatalogEntry): Lane[] {
  return entry.lanes.map((profile) => profile.lane);
}

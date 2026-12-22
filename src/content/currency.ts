// Section 9.6: content currency. The content manifest records the catalog and check digests,
// each snapshot's data cut-off and maximum age, and an expiry date. A run whose content is
// past its maximum age fails closed unless a reasoned, unexpired override is given; content
// whose age cannot be read counts as stale.

export interface ContentSnapshot {
  name: string;
  cutoff: string; // YYYY-MM-DD
  maxAgeDays: number;
}

export interface ContentCheck {
  file: string;
  digest: string;
}

export interface ContentManifest {
  version: 'sneaky-pete.content.v1';
  catalogVersion: string;
  catalogDigest: string;
  checks: ContentCheck[];
  snapshots: ContentSnapshot[];
  expires: string; // YYYY-MM-DD
}

export interface ContentOverride {
  reason: string;
  expires: string; // YYYY-MM-DD
}

export interface SnapshotAge {
  name: string;
  cutoff: string;
  ageDays: number;
  maxAgeDays: number;
}

export interface CurrencyDecision {
  /** True when the run may start; when false the run is refused with exit code 3. */
  ok: boolean;
  stale: boolean;
  snapshots: SnapshotAge[];
  override: ContentOverride | null;
  problems: string[];
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE.test(value)) return false;
  const ms = Date.parse(`${value}T00:00:00.000Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Problems of a content manifest; an empty list is valid. */
export function validateContentManifest(value: unknown): string[] {
  if (!isRecord(value)) return ['The content manifest is not an object.'];
  const problems: string[] = [];
  if (value['version'] !== 'sneaky-pete.content.v1') problems.push('version must be sneaky-pete.content.v1.');
  if (typeof value['catalogVersion'] !== 'string' || value['catalogVersion'] === '') problems.push('catalogVersion must be a string.');
  if (typeof value['catalogDigest'] !== 'string' || !/^[0-9a-f]{64}$/.test(value['catalogDigest'])) {
    problems.push('catalogDigest must be a SHA-256 digest.');
  }
  if (!Array.isArray(value['checks'])) {
    problems.push('checks must be an array.');
  } else {
    for (const check of value['checks']) {
      if (!isRecord(check) || typeof check['file'] !== 'string' || typeof check['digest'] !== 'string') {
        problems.push('a check must be { file, digest }.');
      }
    }
  }
  if (!Array.isArray(value['snapshots'])) {
    problems.push('snapshots must be an array.');
  } else {
    for (const snapshot of value['snapshots']) {
      if (
        !isRecord(snapshot) ||
        typeof snapshot['name'] !== 'string' ||
        !isDate(snapshot['cutoff']) ||
        !Number.isInteger(snapshot['maxAgeDays']) ||
        (snapshot['maxAgeDays'] as number) < 0
      ) {
        problems.push('a snapshot must be { name, cutoff, maxAgeDays }.');
      }
    }
  }
  if (!isDate(value['expires'])) problems.push('expires must be a YYYY-MM-DD date.');
  return problems;
}

/** Whole days from the snapshot cut-off to now; null when the age cannot be read. */
export function ageDaysAt(cutoff: string, now: string): number | null {
  if (!isDate(cutoff)) return null;
  const nowMs = Date.parse(now);
  if (Number.isNaN(nowMs)) return null;
  const cutoffMs = Date.parse(`${cutoff}T00:00:00.000Z`);
  return Math.floor((nowMs - cutoffMs) / DAY_MS);
}

function endOfDateMs(date: string): number {
  return Date.parse(`${date}T23:59:59.999Z`);
}

/**
 * The content-currency decision for a manifest at `now`, with an optional override.
 * Stale content or unreadable ages refuse the run unless the override has a written reason
 * and an expiry that is still in the future. An expired or reasonless override is refused.
 */
export function checkContentCurrency(
  manifest: ContentManifest,
  now: string,
  override?: ContentOverride | null,
): CurrencyDecision {
  const problems: string[] = [];
  const snapshots: SnapshotAge[] = [];
  let stale = false;

  for (const snapshot of manifest.snapshots) {
    const ageDays = ageDaysAt(snapshot.cutoff, now);
    if (ageDays === null) {
      stale = true;
      problems.push(`The age of snapshot ${snapshot.name} cannot be read.`);
      continue;
    }
    snapshots.push({ name: snapshot.name, cutoff: snapshot.cutoff, ageDays, maxAgeDays: snapshot.maxAgeDays });
    if (ageDays > snapshot.maxAgeDays) {
      stale = true;
      problems.push(`Snapshot ${snapshot.name} is ${String(ageDays)} days old; its maximum is ${String(snapshot.maxAgeDays)}.`);
    }
  }
  const nowMs = Date.parse(now);
  const expiresMs = Number.isNaN(nowMs) ? Number.NaN : endOfDateMs(manifest.expires);
  if (Number.isNaN(expiresMs)) {
    stale = true;
    problems.push('The content expiry date cannot be read.');
  } else if (!Number.isNaN(nowMs) && nowMs > expiresMs) {
    stale = true;
    problems.push('The content manifest has expired.');
  }
  if (Number.isNaN(nowMs)) {
    stale = true;
    problems.push('The run time cannot be read.');
  }

  if (!stale) return { ok: true, stale: false, snapshots, override: null, problems: [] };

  if (override === undefined || override === null) {
    return { ok: false, stale: true, snapshots, override: null, problems };
  }
  const overrideProblems: string[] = [];
  if (override.reason.trim() === '') overrideProblems.push('An override needs a written reason.');
  if (!isDate(override.expires)) {
    overrideProblems.push('An override needs an expiry date.');
  } else if (!Number.isNaN(nowMs) && nowMs > endOfDateMs(override.expires)) {
    overrideProblems.push('The override has expired.');
  }
  if (overrideProblems.length > 0) {
    return { ok: false, stale: true, snapshots, override: null, problems: [...problems, ...overrideProblems] };
  }
  return { ok: true, stale: true, snapshots, override: { ...override }, problems: [] };
}

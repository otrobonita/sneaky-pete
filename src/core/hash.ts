import { createHash } from 'node:crypto';
import { canonicalize } from './canonical.js';

/** Lowercase hex SHA-256. Strings are hashed as UTF-8. */
export function sha256Hex(data: string | Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}

/** SHA-256 of the canonical JSON of a value. */
export function sha256OfCanonical(value: unknown): string {
  return sha256Hex(canonicalize(value));
}

/**
 * How a secret value appears in a finding: its first four characters, then the SHA-256 of the
 * full value. The value itself never reaches a report.
 */
export function redactSecret(value: string): string {
  return `${value.slice(0, 4)}~sha256:${sha256Hex(value)}`;
}

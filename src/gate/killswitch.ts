import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

// The kill switch of section 5.7 of the specification. This version looks in one place, the
// repository being tested. The scope file's own stop file is read when scope files are built.

/** The stop file, relative to the repository being tested. */
export const STOP_FILE = '.sneaky-pete/STOP';

/** True while a stop file exists. No run starts then, in any lane. */
export function stopFilePresent(root: string): boolean {
  return existsSync(join(root, '.sneaky-pete', 'STOP'));
}

/**
 * Section 5.7: the kill switch is looked for in two places, `.sneaky-pete/STOP` in the
 * repository and the `stopFile` the scope file names (resolved against the repository).
 */
export function anyStopFilePresent(root: string, scopeStopFile: string | null | undefined): boolean {
  if (stopFilePresent(root)) return true;
  if (scopeStopFile === null || scopeStopFile === undefined || scopeStopFile === '') return false;
  return existsSync(resolve(root, scopeStopFile));
}

/** A function that reads both stop files again; call it before every outbound request. */
export function stopWatch(root: string, scopeStopFile: string | null | undefined): () => boolean {
  return () => anyStopFilePresent(root, scopeStopFile);
}

import { existsSync } from 'node:fs';
import { join } from 'node:path';

// The kill switch of section 5.7 of the specification. This version looks in one place, the
// repository being tested. The scope file's own stop file is read when scope files are built.

/** The stop file, relative to the repository being tested. */
export const STOP_FILE = '.sneaky-pete/STOP';

/** True while a stop file exists. No run starts then, in any lane. */
export function stopFilePresent(root: string): boolean {
  return existsSync(join(root, '.sneaky-pete', 'STOP'));
}

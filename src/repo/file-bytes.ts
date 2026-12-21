// The byte rules a repository reader applies to one version of a file, in the working tree or
// in git history.

/** Files larger than this are counted and not read. */
export const MAX_FILE_BYTES = 2 * 1024 * 1024;

/** A zero byte in the first 8,192 bytes makes a file binary. */
export function isBinaryBytes(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length, 8192);
  for (let i = 0; i < limit; i++) {
    if (bytes[i] === 0) return true;
  }
  return false;
}

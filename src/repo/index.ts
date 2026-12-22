// A reader for the git directory-cache index, `$GIT_DIR/index`. It parses format versions 2, 3
// and 4 using only Node built-ins, and runs no git program. The tracked set it returns is what
// the directory reader uses to keep a tracked file readable even when an ignore pattern matches
// it (specification, section 4.5).
//
// The layout follows gitformat-index(5). All numbers are big-endian. A SHA-1 repository uses a
// 20-byte object name and a 20-byte trailing checksum; SHA-256 repositories are not read, and
// they fall back the way every unreadable index does.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SIGNATURE = 'DIRC';
const HASH_BYTES = 20; // SHA-1 object names and checksum
const HEADER_BYTES = 12;

/** 4-bit object types of the mode field of an entry. */
const TYPE_REGULAR = 8;
const TYPE_SYMLINK = 10;
const TYPE_DIRECTORY = 4; // a sparse-index directory entry, not a file

const EXTENDED_FLAG = 0x4000; // bit 14 of the flags field
const VERSIONS = new Set([2, 3, 4]);

export type IndexResult =
  | { usable: true; tracked: ReadonlySet<string> }
  | { usable: false; note: string };

/**
 * The variable-width integer of git's "offset encoding": lower seven bits per byte, continuation
 * in the most significant bit, and 2^7 added for every byte after the first.
 */
function readVarInt(bytes: Buffer, offset: number, end: number): { value: number; next: number } | null {
  if (offset >= end) return null;
  let value = bytes[offset]! & 0x7f;
  let i = offset;
  while ((bytes[i]! & 0x80) !== 0) {
    i += 1;
    if (i >= end) return null;
    value += 1;
    value = (value << 7) + (bytes[i]! & 0x7f);
  }
  return { value, next: i + 1 };
}

/** Whether a path is a plain repository-relative path git could track. */
function isPlainPath(path: string): boolean {
  if (path === '' || path.startsWith('/')) return false;
  const segments = path.split('/');
  return segments.every((segment) => segment !== '' && segment !== '.' && segment !== '..' && segment !== '.git');
}

function objectTypeOf(mode: number): number {
  return (mode >>> 12) & 0xf;
}

/** Parses the bytes of a git index. The result is the tracked paths, or why it cannot be used. */
export function parseIndex(bytes: Buffer): IndexResult {
  if (bytes.length < HEADER_BYTES) {
    return { usable: false, note: 'The git index is truncated before its header.' };
  }
  if (bytes.toString('utf8', 0, 4) !== SIGNATURE) {
    return { usable: false, note: 'The git index does not start with the directory-cache signature.' };
  }
  const version = bytes.readUInt32BE(4);
  if (!VERSIONS.has(version)) {
    return {
      usable: false,
      note: `The git index has version ${String(version)}, and this reader understands versions 2, 3 and 4.`,
    };
  }
  if (bytes.length < HEADER_BYTES + HASH_BYTES) {
    return { usable: false, note: 'The git index is truncated before its checksum.' };
  }
  const count = bytes.readUInt32BE(8);
  const bodyEnd = bytes.length - HASH_BYTES;

  const tracked = new Set<string>();
  let sparse = false;
  let split = false;
  let previous = '';
  let offset = HEADER_BYTES;
  for (let i = 0; i < count; i++) {
    if (offset + 62 > bodyEnd) {
      return { usable: false, note: 'The git index is truncated inside its entries.' };
    }
    const mode = bytes.readUInt32BE(offset + 24);
    const flags = bytes.readUInt16BE(offset + 60);
    const extended = (flags & EXTENDED_FLAG) !== 0;
    if (version === 2 && extended) {
      return { usable: false, note: 'The git index sets the extended flag in version 2, where it must be clear.' };
    }
    const headerBytes = 62 + (extended ? 2 : 0);
    if (offset + headerBytes > bodyEnd) {
      return { usable: false, note: 'The git index is truncated inside its entries.' };
    }

    let name = '';
    if (version === 4) {
      const start = offset + headerBytes;
      const decoded = readVarInt(bytes, start, bodyEnd);
      if (decoded === null) {
        return { usable: false, note: 'The git index is truncated inside a path.' };
      }
      const removed = decoded.value;
      const nul = bytes.indexOf(0, decoded.next);
      if (nul < 0 || nul >= bodyEnd) {
        return { usable: false, note: 'The git index is truncated inside a path.' };
      }
      const suffix = bytes.toString('utf8', decoded.next, nul);
      if (removed > previous.length) {
        return { usable: false, note: 'The git index compresses a path against a shorter one.' };
      }
      name = `${previous.slice(0, previous.length - removed)}${suffix}`;
      offset = nul + 1;
    } else {
      const start = offset + headerBytes;
      const nul = bytes.indexOf(0, start);
      if (nul < 0 || nul >= bodyEnd) {
        return { usable: false, note: 'The git index is truncated inside a path.' };
      }
      name = bytes.toString('utf8', start, nul);
      offset = Math.ceil((nul + 1 - offset) / 8) * 8 + offset;
    }
    const type = objectTypeOf(mode);
    if (type === TYPE_DIRECTORY) {
      // A sparse-index directory entry is a tree with a trailing slash, not a file.
      sparse = true;
      previous = name;
      continue;
    }
    if (!isPlainPath(name)) {
      return { usable: false, note: 'The git index holds a path that git could not track.' };
    }
    if (type === TYPE_REGULAR || type === TYPE_SYMLINK) tracked.add(name);
    previous = name;
  }

  // Extensions sit between the entries and the checksum. A split or a sparse index is named,
  // not read: its entries do not carry the whole tracked set the same way.
  let cursor = offset;
  while (cursor + 8 <= bodyEnd) {
    const signature = bytes.toString('utf8', cursor, cursor + 4);
    const size = bytes.readUInt32BE(cursor + 4);
    if (cursor + 8 + size > bodyEnd) {
      return { usable: false, note: 'The git index is truncated inside an extension.' };
    }
    if (signature === 'link') split = true;
    if (signature === 'sdir') sparse = true;
    cursor += 8 + size;
  }
  if (cursor !== bodyEnd) {
    return { usable: false, note: 'The git index leaves unread bytes after its extensions.' };
  }

  const expected = createHash('sha1').update(bytes.subarray(0, bodyEnd)).digest();
  const trailer = bytes.subarray(bodyEnd);
  // index.skipHash writes an all-zero trailer instead of the SHA-1 checksum.
  const skippedChecksum = trailer.every((byte) => byte === 0);
  if (!skippedChecksum && !expected.equals(trailer)) {
    return { usable: false, note: 'The git index does not match its checksum.' };
  }
  if (split) {
    return { usable: false, note: 'The git index is split, and this reader does not read a split index.' };
  }
  if (sparse) {
    return { usable: false, note: 'The git index is sparse, and this reader does not read a sparse index.' };
  }
  return { usable: true, tracked };
}

/**
 * The tracked set read from `$GIT_DIR/index`, or why it cannot be used. A repository with no
 * index file yet has no tracked file, so that is not an error: the result is null.
 */
export function readIndex(gitDirectory: string): IndexResult | null {
  let bytes: Buffer;
  try {
    bytes = readFileSync(join(gitDirectory, 'index'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    return { usable: false, note: 'The git index cannot be read.' };
  }
  return parseIndex(bytes);
}

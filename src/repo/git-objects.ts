// Reads the objects of a git object store: loose objects and version 2 pack files. Only Node
// built-ins are used and no git program is run (specification, section 4.5).
//
// The layout follows gitformat-pack(5) and gitformat-index(5): a zlib stream, a pack entry
// header, the two delta encodings, and a version 2 pack index.

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { compareCodeUnits } from '../core/text.js';

export type GitObjectType = 'commit' | 'tree' | 'blob' | 'tag';

export interface GitObject {
  type: GitObjectType;
  data: Buffer;
}

/** Thrown when an object cannot be read or is not a git object the reader understands. */
export class GitObjectError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GitObjectError';
  }
}

const TYPE_BY_NUMBER = new Map<number, GitObjectType>([
  [1, 'commit'],
  [2, 'tree'],
  [3, 'blob'],
  [4, 'tag'],
]);

const OBJECT_ID = /^[0-9a-f]{40}$/;

/** A git object the reader will inflate. Larger objects are refused before they fill memory. */
export const MAX_GIT_OBJECT_BYTES = 2 * 1024 * 1024;

interface PackPlace {
  pack: string;
  offset: number;
}

/** The loose objects and pack files that hold the objects of one repository. */
export class GitObjectStore {
  private readonly objectsDirectory: string;
  private readonly packDirectory: string;
  private packPlaces: Map<string, PackPlace> | null = null;
  private readonly packBuffers = new Map<string, Buffer>();
  private readonly cache = new Map<string, GitObject | null>();
  private readonly reading = new Set<string>();

  /** @param commonDirectory the git directory that holds `objects`, usually the git directory itself */
  constructor(commonDirectory: string) {
    this.objectsDirectory = join(commonDirectory, 'objects');
    this.packDirectory = join(this.objectsDirectory, 'pack');
  }

  /** The object named by `oid`, or null when the object is not in this repository. */
  read(oid: string): GitObject | null {
    return this.readObject(oid, 0);
  }

  private readObject(oid: string, depth: number): GitObject | null {
    if (depth > 512) throw new GitObjectError('The delta chain is too long.');
    const cached = this.cache.get(oid);
    if (cached !== undefined) return cached;
    if (!OBJECT_ID.test(oid)) throw new GitObjectError('The object name is not a SHA-1 object name.');
    if (this.reading.has(oid)) throw new GitObjectError(`The object ${oid} refers to itself.`);
    this.reading.add(oid);
    try {
      const loose = this.readLoose(oid);
      if (loose !== null) {
        this.cache.set(oid, loose);
        return loose;
      }
      const place = this.packPlacesIndex().get(oid);
      if (place === undefined) {
        this.cache.set(oid, null);
        return null;
      }
      const object = this.readPackObject(place.pack, place.offset, depth + 1);
      this.cache.set(oid, object);
      return object;
    } finally {
      this.reading.delete(oid);
    }
  }

  private readLoose(oid: string): GitObject | null {
    let compressed: Buffer;
    try {
      compressed = readFileSync(join(this.objectsDirectory, oid.slice(0, 2), oid.slice(2)));
    } catch {
      return null;
    }
    let raw: Buffer;
    try {
      raw = inflateSync(compressed, { maxOutputLength: MAX_GIT_OBJECT_BYTES + 1024 });
    } catch {
      throw new GitObjectError(`The loose object ${oid} is not a valid compressed object.`);
    }
    const nul = raw.indexOf(0);
    if (nul < 0) throw new GitObjectError(`The loose object ${oid} has no header.`);
    const header = raw.toString('ascii', 0, nul);
    const space = header.indexOf(' ');
    if (space < 0) throw new GitObjectError(`The loose object ${oid} has no type.`);
    const type = header.slice(0, space);
    const size = Number(header.slice(space + 1));
    if ((type !== 'commit' && type !== 'tree' && type !== 'blob' && type !== 'tag') || !Number.isSafeInteger(size) || size < 0) {
      throw new GitObjectError(`The loose object ${oid} has a header this reader cannot read.`);
    }
    const data = raw.subarray(nul + 1);
    if (data.length !== size) throw new GitObjectError(`The loose object ${oid} has the wrong size.`);
    if (size > MAX_GIT_OBJECT_BYTES) throw new GitObjectError(`The loose object ${oid} is too large.`);
    return { type, data };
  }

  private packPlacesIndex(): Map<string, PackPlace> {
    if (this.packPlaces !== null) return this.packPlaces;
    const places = new Map<string, PackPlace>();
    let names: string[];
    try {
      names = readdirSync(this.packDirectory).filter((name) => name.endsWith('.idx')).sort(compareCodeUnits);
    } catch {
      names = [];
    }
    for (const name of names) {
      const data = readFileSync(join(this.packDirectory, name));
      const pack = join(this.packDirectory, name.slice(0, -4) + '.pack');
      for (const [oid, offset] of parsePackIndex(data)) {
        if (!places.has(oid)) places.set(oid, { pack, offset });
      }
    }
    this.packPlaces = places;
    return places;
  }

  private packBuffer(pack: string): Buffer {
    const cached = this.packBuffers.get(pack);
    if (cached !== undefined) return cached;
    let buffer: Buffer;
    try {
      buffer = readFileSync(pack);
    } catch {
      throw new GitObjectError('A pack file named by a pack index cannot be read.');
    }
    this.packBuffers.set(pack, buffer);
    return buffer;
  }

  private readPackObject(pack: string, offset: number, depth: number): GitObject {
    if (depth > 512) throw new GitObjectError('The delta chain is too long.');
    const buffer = this.packBuffer(pack);
    if (offset < 12 || offset >= buffer.length) throw new GitObjectError('A pack index points outside its pack.');
    let at = offset;
    const take = (): number => {
      if (at >= buffer.length) throw new GitObjectError('The pack object is truncated.');
      return buffer[at++]!;
    };
    let byte = take();
    const typeNumber = (byte >> 4) & 0x07;
    let size = byte & 0x0f;
    let shift = 4;
    while ((byte & 0x80) !== 0) {
      byte = take();
      size += (byte & 0x7f) * 2 ** shift;
      shift += 7;
      if (shift > 56) throw new GitObjectError('A pack object holds a size that is too large.');
    }
    const type = TYPE_BY_NUMBER.get(typeNumber);
    if (type !== undefined) {
      return { type, data: inflateAt(buffer, at, size) };
    }
    if (typeNumber === 6) {
      let byte2 = take();
      let distance = byte2 & 0x7f;
      while ((byte2 & 0x80) !== 0) {
        distance += 1;
        byte2 = take();
        distance = distance * 128 + (byte2 & 0x7f);
      }
      const base = this.readPackObject(pack, offset - distance, depth + 1);
      return { type: base.type, data: applyDelta(base.data, inflateAt(buffer, at, size)) };
    }
    if (typeNumber === 7) {
      if (at + 20 > buffer.length) throw new GitObjectError('The pack object is truncated.');
      const baseOid = buffer.toString('hex', at, at + 20);
      at += 20;
      const base = this.readObject(baseOid, depth);
      if (base === null) throw new GitObjectError(`A pack object refers to a missing base object ${baseOid}.`);
      return { type: base.type, data: applyDelta(base.data, inflateAt(buffer, at, size)) };
    }
    throw new GitObjectError(`A pack object has the type ${String(typeNumber)}, which this reader does not know.`);
  }
}

function inflateAt(buffer: Buffer, start: number, expected: number): Buffer {
  if (expected > MAX_GIT_OBJECT_BYTES) throw new GitObjectError('A pack object is too large.');
  let data: Buffer;
  try {
    data = inflateSync(buffer.subarray(start), { maxOutputLength: Math.max(1, expected) });
  } catch {
    throw new GitObjectError('A pack object is not a valid compressed stream.');
  }
  if (data.length !== expected) throw new GitObjectError('A pack object has the wrong size.');
  return data;
}

function parsePackIndex(data: Buffer): Map<string, number> {
  if (data.length < 8 + 1024 + 40) throw new GitObjectError('A pack index is too short.');
  if (data.readUInt32BE(0) !== 0xff744f63) {
    throw new GitObjectError('A pack index is not a version 2 pack index.');
  }
  const version = data.readUInt32BE(4);
  if (version !== 2) throw new GitObjectError(`A pack index has version ${String(version)}; this reader reads version 2.`);
  const count = data.readUInt32BE(8 + 255 * 4);
  const oidsStart = 8 + 1024;
  const offsetsStart = oidsStart + count * 20 + count * 4;
  const largeStart = offsetsStart + count * 4;
  if (largeStart + 40 > data.length) throw new GitObjectError('A pack index is truncated.');
  const largeCount = (data.length - 40 - largeStart) / 8;
  if (!Number.isInteger(largeCount) || largeCount < 0) {
    throw new GitObjectError('A pack index has an unexpected length.');
  }
  const result = new Map<string, number>();
  for (let i = 0; i < count; i++) {
    const oid = data.toString('hex', oidsStart + i * 20, oidsStart + i * 20 + 20);
    const small = data.readUInt32BE(offsetsStart + i * 4);
    let offset: number;
    if ((small & 0x80000000) !== 0) {
      const index = small & 0x7fffffff;
      if (index >= largeCount) throw new GitObjectError('A pack index names an offset that is not there.');
      const at = largeStart + index * 8;
      offset = data.readUInt32BE(at) * 0x100000000 + data.readUInt32BE(at + 4);
    } else {
      offset = small;
    }
    result.set(oid, offset);
  }
  return result;
}

/** A size encoding of the pack and delta formats: seven bits per byte, later bytes higher. */
function readSizeEncoding(data: Buffer, at: { index: number }): number {
  let value = 0;
  let shift = 0;
  for (;;) {
    if (at.index >= data.length) throw new GitObjectError('A size encoding is truncated.');
    const byte = data[at.index++]!;
    value += (byte & 0x7f) * 2 ** shift;
    if ((byte & 0x80) === 0) return value;
    shift += 7;
    if (shift > 49) throw new GitObjectError('A size encoding is too large.');
  }
}

/** Applies a git delta to its base and returns the result. */
export function applyDelta(base: Buffer, delta: Buffer): Buffer {
  const at = { index: 0 };
  const take = (): number => {
    if (at.index >= delta.length) throw new GitObjectError('A delta is truncated.');
    return delta[at.index++]!;
  };
  if (readSizeEncoding(delta, at) !== base.length) throw new GitObjectError('A delta is for another base.');
  const resultSize = readSizeEncoding(delta, at);
  const out = Buffer.alloc(resultSize);
  let written = 0;
  while (at.index < delta.length) {
    const op = take();
    if (op === 0) throw new GitObjectError('A delta has an instruction of zero.');
    if ((op & 0x80) !== 0) {
      let copyOffset = 0;
      let copySize = 0;
      if ((op & 0x01) !== 0) copyOffset += take();
      if ((op & 0x02) !== 0) copyOffset += take() * 0x100;
      if ((op & 0x04) !== 0) copyOffset += take() * 0x10000;
      if ((op & 0x08) !== 0) copyOffset += take() * 0x1000000;
      if ((op & 0x10) !== 0) copySize += take();
      if ((op & 0x20) !== 0) copySize += take() * 0x100;
      if ((op & 0x40) !== 0) copySize += take() * 0x10000;
      if (copySize === 0) copySize = 0x10000;
      if (copyOffset + copySize > base.length || written + copySize > resultSize) {
        throw new GitObjectError('A delta copies outside its base or its result.');
      }
      base.copy(out, written, copyOffset, copyOffset + copySize);
      written += copySize;
    } else {
      const count = op;
      if (at.index + count > delta.length || written + count > resultSize) {
        throw new GitObjectError('A delta inserts outside its result.');
      }
      delta.copy(out, written, at.index, at.index + count);
      at.index += count;
      written += count;
    }
  }
  if (written !== resultSize) throw new GitObjectError('A delta does not fill its result.');
  return out;
}

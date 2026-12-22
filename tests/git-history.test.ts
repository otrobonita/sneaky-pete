// The git history reader of section 4.5: commit graphs and blobs from loose objects and pack
// files, read with Node built-ins and no git program. The repository bytes are built here at
// run time, so no binary fixture is stored in the repository.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { crc32, deflateSync } from 'node:zlib';
import { fixtureKey } from '../src/bench/secrets.js';
import { Prng } from '../src/core/prng.js';
import { compareCodeUnits } from '../src/core/text.js';
import type { RunReport } from '../src/core/types.js';
import { DirectoryRepositoryView, MAX_FILE_BYTES } from '../src/repo/directory-view.js';
import { renderPlain } from '../src/report/plain.js';
import { scanLaneZero } from '../src/report/scan.js';
import { CATALOG, NOW, RECALL, TRIGGER, removeFolder, temporaryFolder } from './helpers.js';

const prng = new Prng('tests.git-history');

let folder = '';
let next = 0;

before(() => {
  folder = temporaryFolder();
});

after(() => {
  removeFolder(folder);
});

function newFolder(): string {
  const root = join(folder, `case-${String(next++)}`);
  mkdirSync(root, { recursive: true });
  return root;
}

function writeText(root: string, path: string, content: string): void {
  const target = join(root, ...path.split('/'));
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content, 'utf8');
}

/** One loose object: `<type> <size>\0<data>`, deflated, named by its SHA-1. */
function writeObject(gitDirectory: string, type: string, data: Buffer | string): string {
  const payload = typeof data === 'string' ? Buffer.from(data, 'utf8') : data;
  const bytes = Buffer.concat([Buffer.from(`${type} ${String(payload.length)}\0`, 'utf8'), payload]);
  const oid = createHash('sha1').update(bytes).digest('hex');
  const directory = join(gitDirectory, 'objects', oid.slice(0, 2));
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, oid.slice(2)), deflateSync(bytes));
  return oid;
}

function objectRecord(type: string, data: Buffer | string): { oid: string; payload: Buffer } {
  const payload = typeof data === 'string' ? Buffer.from(data, 'utf8') : data;
  const bytes = Buffer.concat([Buffer.from(`${type} ${String(payload.length)}\0`, 'utf8'), payload]);
  return { oid: createHash('sha1').update(bytes).digest('hex'), payload };
}

/** The tree object of one snapshot: nested maps, sorted as git sorts tree entries. */
function writeTree(gitDirectory: string, files: ReadonlyMap<string, string>): string {
  const leaves: { name: string; mode: string; oid: string; sort: string }[] = [];
  const directories = new Map<string, Map<string, string>>();
  for (const [path, content] of files) {
    const slash = path.indexOf('/');
    if (slash < 0) {
      leaves.push({ name: path, mode: '100644', oid: writeObject(gitDirectory, 'blob', content), sort: path });
    } else {
      const top = path.slice(0, slash);
      const rest = path.slice(slash + 1);
      let inside = directories.get(top);
      if (inside === undefined) {
        inside = new Map<string, string>();
        directories.set(top, inside);
      }
      inside.set(rest, content);
    }
  }
  for (const [name, inside] of directories) {
    leaves.push({ name, mode: '40000', oid: writeTree(gitDirectory, inside), sort: `${name}/` });
  }
  leaves.sort((a, b) => compareCodeUnits(a.sort, b.sort));
  const parts: Buffer[] = [];
  for (const leaf of leaves) {
    parts.push(Buffer.from(`${leaf.mode} ${leaf.name}\0`, 'utf8'), Buffer.from(leaf.oid, 'hex'));
  }
  return writeObject(gitDirectory, 'tree', Buffer.concat(parts));
}

function writeCommit(
  gitDirectory: string,
  tree: string,
  parents: readonly string[],
  time: number,
  message: string,
): string {
  const lines = [
    `tree ${tree}`,
    ...parents.map((parent) => `parent ${parent}`),
    `author Test <test@example.invalid> ${String(time)} +0000`,
    `committer Test <test@example.invalid> ${String(time)} +0000`,
    '',
    message,
    '',
  ];
  return writeObject(gitDirectory, 'commit', lines.join('\n'));
}

interface CommitInput {
  files: Record<string, string>;
  message?: string;
}

/** A repository whose loose objects hold these commits in a line, HEAD at the last one. */
function makeRepo(commits: readonly CommitInput[]): string {
  const root = newFolder();
  const gitDirectory = join(root, '.git');
  mkdirSync(join(gitDirectory, 'objects'), { recursive: true });
  mkdirSync(join(gitDirectory, 'refs', 'heads'), { recursive: true });
  writeFileSync(join(gitDirectory, 'HEAD'), 'ref: refs/heads/main\n');
  let parent: string | null = null;
  let latest: Record<string, string> = {};
  commits.forEach((commit, index) => {
    const tree = writeTree(gitDirectory, new Map(Object.entries(commit.files)));
    const oid = writeCommit(
      gitDirectory,
      tree,
      parent === null ? [] : [parent],
      1000 + index,
      commit.message ?? `commit ${String(index)}`,
    );
    parent = oid;
    latest = commit.files;
  });
  writeFileSync(join(gitDirectory, 'refs', 'heads', 'main'), `${parent ?? ''}\n`);
  for (const [path, content] of Object.entries(latest)) writeText(root, path, content);
  return root;
}

function scan(root: string): RunReport {
  return scanLaneZero({
    reader: new DirectoryRepositoryView(root),
    catalog: CATALOG,
    recall: RECALL,
    seed: 0,
    now: NOW,
    repositoryCommit: null,
    trigger: TRIGGER,
    gateSteps: [],
  });
}

function filesOf(report: RunReport): Record<string, unknown> {
  const last = report.evidence[report.evidence.length - 1];
  const files = last?.payload['files'];
  assert.ok(typeof files === 'object' && files !== null && !Array.isArray(files));
  return files as Record<string, unknown>;
}

describe('the git history reader', () => {
  it('reads earlier contents newest first, from loose commits', () => {
    const root = makeRepo([
      { files: { 'notes.txt': 'one\n', 'same.txt': 'same\n' } },
      { files: { 'notes.txt': 'two\n', 'same.txt': 'same\n' } },
      { files: { 'notes.txt': 'three\n', 'same.txt': 'same\n' } },
    ]);
    const view = new DirectoryRepositoryView(root);
    assert.equal(view.historyAvailable, true);
    assert.equal(view.historyNote, null);
    // The current content is not an earlier version, and an unchanged file has no history.
    assert.deepEqual(view.history('notes.txt'), ['two\n', 'one\n']);
    assert.deepEqual(view.history('same.txt'), []);
    assert.deepEqual(view.history('nowhere.txt'), []);
  });

  it('counts binary and oversized historical versions in its history note', () => {
    const huge = 'a'.repeat(MAX_FILE_BYTES + 1);
    const root = makeRepo([
      { files: { 'notes.txt': 'old\n' } },
      { files: { 'notes.txt': 'binary\0here\n' } },
      { files: { 'notes.txt': huge } },
      { files: { 'notes.txt': 'new\n' } },
    ]);
    const view = new DirectoryRepositoryView(root);
    assert.equal(view.historyAvailable, true);
    assert.deepEqual(view.history('notes.txt'), ['old\n']);
    assert.match(view.historyNote ?? '', /skipped 1 binary and 1 oversized version/);
    const report = scan(root);
    assert.equal(filesOf(report)['historyNote'], view.historyNote);
  });

  it('keeps history readable for other files after one corrupt object', () => {
    const root = makeRepo([
      { files: { 'bad.txt': 'old-bad\n', 'good.txt': 'old-good\n' } },
      { files: { 'bad.txt': 'new-bad\n', 'good.txt': 'new-good\n' } },
    ]);
    const oldBad = Buffer.from('old-bad\n');
    const bytes = Buffer.concat([Buffer.from(`blob ${String(oldBad.length)}\0`, 'utf8'), oldBad]);
    const oid = createHash('sha1').update(bytes).digest('hex');
    writeFileSync(join(root, '.git', 'objects', oid.slice(0, 2), oid.slice(2)), 'not a git object');
    const view = new DirectoryRepositoryView(root);
    assert.deepEqual(view.history('bad.txt'), []);
    assert.match(view.historyNote ?? '', /history could not be read/);
    assert.equal(view.historyAvailable, true);
    assert.deepEqual(view.history('good.txt'), ['old-good\n']);
  });

  it('finds with SP-16 a seeded secret that an earlier commit held and a later commit removed', () => {
    const key = fixtureKey('cloud-access-key', prng);
    const root = makeRepo([
      { files: { 'src/config.ts': `export const apiKey = "${key}";\n` } },
      { files: { 'src/config.ts': "export const appName = 'demo';\n" } },
    ]);
    const view = new DirectoryRepositoryView(root);
    assert.equal(view.historyAvailable, true);
    const report = scan(root);
    const found = report.findings.filter((finding) => finding.catalogId === 'SP-16');
    assert.equal(found.length, 1);
    assert.equal(found[0]?.primaryLocation, null);
    assert.ok(found[0]?.subject.startsWith('src/config.ts#history.'), found[0]?.subject);
    const check = report.evidence.find(
      (event) => event.kind === 'check-ran' && event.payload['catalogId'] === 'SP-16',
    );
    assert.equal(check?.payload['historyRead'], true);
    assert.ok(renderPlain(report, CATALOG).includes('src/config.ts (in git history only)'));
  });

  it('reports nothing when no commit held a secret', () => {
    const root = makeRepo([
      { files: { 'src/config.ts': "export const appName = 'demo';\n" } },
      { files: { 'src/config.ts': "export const appName = 'other';\n" } },
    ]);
    const report = scan(root);
    assert.equal(report.findings.filter((finding) => finding.catalogId === 'SP-16').length, 0);
  });

  it('names an unreadable history without failing the scan', () => {
    const root = newFolder();
    const gitDirectory = join(root, '.git');
    mkdirSync(join(gitDirectory, 'refs', 'heads'), { recursive: true });
    writeFileSync(join(gitDirectory, 'HEAD'), 'ref: refs/heads/main\n');
    writeFileSync(join(gitDirectory, 'refs', 'heads', 'main'), `${'a'.repeat(40)}\n`);
    writeText(root, 'app.ts', 'export const app = 1;\n');
    const view = new DirectoryRepositoryView(root);
    assert.equal(view.historyAvailable, false);
    assert.match(view.historyNote ?? '', /history could not be read/);
    const report = scan(root);
    assert.equal(filesOf(report)['historyNote'], view.historyNote);
    assert.ok(renderPlain(report, CATALOG).includes(view.historyNote ?? ''));
  });

  it('reports no history note when a repository has no commit yet', () => {
    const root = newFolder();
    const gitDirectory = join(root, '.git');
    mkdirSync(join(gitDirectory, 'refs', 'heads'), { recursive: true });
    writeFileSync(join(gitDirectory, 'HEAD'), 'ref: refs/heads/main\n');
    writeText(root, 'app.ts', 'export const app = 1;\n');
    const view = new DirectoryRepositoryView(root);
    assert.equal(view.historyAvailable, false);
    assert.equal(view.historyNote, null);
  });

  it('reads objects from a pack, including an offset delta and a reference delta', () => {
    const root = newFolder();
    const gitDirectory = join(root, '.git');
    mkdirSync(join(gitDirectory, 'refs', 'heads'), { recursive: true });
    mkdirSync(join(gitDirectory, 'objects', 'pack'), { recursive: true });
    writeFileSync(join(gitDirectory, 'HEAD'), 'ref: refs/heads/main\n');
    const oldText = 'const value = "one";\n';
    const newText = 'const value = "two";\n';
    const blobOld = objectRecord('blob', oldText);
    const blobNew = objectRecord('blob', newText);
    const treeOldBytes = Buffer.concat([
      Buffer.from('100644 doc.txt\0', 'utf8'),
      Buffer.from(blobOld.oid, 'hex'),
    ]);
    const treeNewBytes = Buffer.concat([
      Buffer.from('100644 doc.txt\0', 'utf8'),
      Buffer.from(blobNew.oid, 'hex'),
    ]);
    const treeOld = objectRecord('tree', treeOldBytes);
    const treeNew = objectRecord('tree', treeNewBytes);
    const commitOld = objectRecord('commit', `tree ${treeOld.oid}\nauthor T <t@example.invalid> 1000 +0000\ncommitter T <t@example.invalid> 1000 +0000\n\nold\n`);
    const commitNew = objectRecord('commit', `tree ${treeNew.oid}\nparent ${commitOld.oid}\nauthor T <t@example.invalid> 2000 +0000\ncommitter T <t@example.invalid> 2000 +0000\n\nnew\n`);
    buildPack(gitDirectory, [
      { oid: blobOld.oid, kind: 'base', typeNumber: 3, data: blobOld.payload },
      { oid: blobNew.oid, kind: 'ofs', baseOid: blobOld.oid, delta: makeDelta(blobOld.payload, blobNew.payload) },
      { oid: treeOld.oid, kind: 'base', typeNumber: 2, data: treeOld.payload },
      { oid: treeNew.oid, kind: 'ref', baseOid: treeOld.oid, delta: makeDelta(treeOld.payload, treeNew.payload) },
      { oid: commitOld.oid, kind: 'base', typeNumber: 1, data: commitOld.payload },
      { oid: commitNew.oid, kind: 'base', typeNumber: 1, data: commitNew.payload },
    ]);
    writeFileSync(join(gitDirectory, 'refs', 'heads', 'main'), `${commitNew.oid}\n`);
    writeText(root, 'doc.txt', newText);
    const view = new DirectoryRepositoryView(root);
    assert.equal(view.historyAvailable, true, view.historyNote ?? '');
    assert.deepEqual(view.history('doc.txt'), [oldText]);
  });
});

// ---- pack files, built here ----

function packHeader(type: number, size: number): Buffer {
  const bytes: number[] = [];
  let byte = (type << 4) | (size & 0x0f);
  let rest = Math.floor(size / 16);
  while (rest > 0) {
    bytes.push(byte | 0x80);
    byte = rest & 0x7f;
    rest = Math.floor(rest / 128);
  }
  bytes.push(byte);
  return Buffer.from(bytes);
}

/** The offset encoding of OFS_DELTA: seven bits per byte with one added for each step. */
function encodeOffsetDistance(distance: number): Buffer {
  const bytes: number[] = [distance & 0x7f];
  let rest = Math.floor(distance / 128) - 1;
  while (rest >= 0) {
    bytes.push((rest & 0x7f) | 0x80);
    rest = Math.floor(rest / 128) - 1;
  }
  return Buffer.from(bytes.reverse());
}

function sizeEncoding(value: number): Buffer {
  const bytes: number[] = [];
  let rest = value;
  do {
    let byte = rest & 0x7f;
    rest = Math.floor(rest / 128);
    if (rest > 0) byte |= 0x80;
    bytes.push(byte);
  } while (rest > 0);
  return Buffer.from(bytes);
}

/** A git delta from `base` to `target`: copy the shared ends and insert the middle. */
function makeDelta(base: Buffer, target: Buffer): Buffer {
  let prefix = 0;
  while (prefix < base.length && prefix < target.length && base[prefix] === target[prefix]) prefix += 1;
  let suffix = 0;
  while (
    suffix < base.length - prefix &&
    suffix < target.length - prefix &&
    base[base.length - 1 - suffix] === target[target.length - 1 - suffix]
  ) {
    suffix += 1;
  }
  const parts: Buffer[] = [sizeEncoding(base.length), sizeEncoding(target.length)];
  const appendCopy = (offset: number, size: number): void => {
    if (size === 0) return;
    let op = 0x80;
    const args: number[] = [];
    for (let i = 0; i < 4; i++) {
      const byte = Math.floor(offset / 2 ** (8 * i)) & 0xff;
      if (byte !== 0) {
        op |= 1 << i;
        args.push(byte);
      }
    }
    for (let i = 0; i < 3; i++) {
      const byte = Math.floor(size / 2 ** (8 * i)) & 0xff;
      if (byte !== 0) {
        op |= 0x10 << i;
        args.push(byte);
      }
    }
    parts.push(Buffer.from([op, ...args]));
  };
  appendCopy(0, prefix);
  const middle = target.subarray(prefix, target.length - suffix);
  for (let at = 0; at < middle.length; at += 127) {
    const chunk = middle.subarray(at, Math.min(at + 127, middle.length));
    parts.push(Buffer.from([chunk.length]), chunk);
  }
  appendCopy(base.length - suffix, suffix);
  return Buffer.concat(parts);
}

interface PackSpecBase {
  oid: string;
  kind: 'base';
  typeNumber: number;
  data: Buffer;
}
interface PackSpecDelta {
  oid: string;
  kind: 'ofs' | 'ref';
  baseOid: string;
  delta: Buffer;
}
type PackSpec = PackSpecBase | PackSpecDelta;

/** Writes one version 2 pack and its index, built from `specs`. */
function buildPack(gitDirectory: string, specs: readonly PackSpec[]): void {
  const parts: Buffer[] = [];
  const header = Buffer.alloc(12);
  header.write('PACK', 0, 'ascii');
  header.writeUInt32BE(2, 4);
  header.writeUInt32BE(specs.length, 8);
  parts.push(header);
  let offset = 12;
  const offsets = new Map<string, number>();
  const records: { oid: string; offset: number; crc: number }[] = [];
  for (const spec of specs) {
    let entry: Buffer;
    if (spec.kind === 'base') {
      entry = Buffer.concat([packHeader(spec.typeNumber, spec.data.length), deflateSync(spec.data)]);
    } else {
      const baseOffset = offsets.get(spec.baseOid);
      if (baseOffset === undefined) throw new Error(`The base of ${spec.oid} is not packed yet.`);
      if (spec.kind === 'ofs') {
        entry = Buffer.concat([
          packHeader(6, spec.delta.length),
          encodeOffsetDistance(offset - baseOffset),
          deflateSync(spec.delta),
        ]);
      } else {
        entry = Buffer.concat([
          packHeader(7, spec.delta.length),
          Buffer.from(spec.baseOid, 'hex'),
          deflateSync(spec.delta),
        ]);
      }
    }
    parts.push(entry);
    offsets.set(spec.oid, offset);
    records.push({ oid: spec.oid, offset, crc: crc32(entry) });
    offset += entry.length;
  }
  const content = Buffer.concat(parts);
  const packChecksum = createHash('sha1').update(content).digest();
  const packDirectory = join(gitDirectory, 'objects', 'pack');
  mkdirSync(packDirectory, { recursive: true });
  writeFileSync(join(packDirectory, `pack-${packChecksum.toString('hex')}.pack`), Buffer.concat([content, packChecksum]));
  records.sort((a, b) => compareCodeUnits(a.oid, b.oid));
  const head = Buffer.alloc(8 + 1024);
  head.writeUInt32BE(0xff744f63, 0);
  head.writeUInt32BE(2, 4);
  for (let i = 0; i < 256; i++) {
    let count = 0;
    for (const record of records) {
      if (Number.parseInt(record.oid.slice(0, 2), 16) <= i) count += 1;
    }
    head.writeUInt32BE(count, 8 + i * 4);
  }
  const indexParts: Buffer[] = [head];
  for (const record of records) indexParts.push(Buffer.from(record.oid, 'hex'));
  for (const record of records) {
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(record.crc >>> 0, 0);
    indexParts.push(crc);
  }
  for (const record of records) {
    const at = Buffer.alloc(4);
    at.writeUInt32BE(record.offset, 0);
    indexParts.push(at);
  }
  indexParts.push(packChecksum);
  const withoutChecksum = Buffer.concat(indexParts);
  const index = Buffer.concat([withoutChecksum, createHash('sha1').update(withoutChecksum).digest()]);
  writeFileSync(join(packDirectory, `pack-${packChecksum.toString('hex')}.idx`), index);
}

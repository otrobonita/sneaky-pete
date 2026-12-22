// The git index reader of section 4.5: format versions 2, 3 and 4, the tracked-file override
// over an ignore rule, and what the report says about an index that cannot be used.
//
// The index bytes are built here at run time, so no binary fixture is stored in the repository.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fixtureKey } from '../src/bench/secrets.js';
import { Prng } from '../src/core/prng.js';
import type { RunReport } from '../src/core/types.js';
import { DirectoryRepositoryView } from '../src/repo/directory-view.js';
import { parseIndex } from '../src/repo/index.js';
import { renderPlain } from '../src/report/plain.js';
import { scanLaneZero } from '../src/report/scan.js';
import { CATALOG, NOW, RECALL, TRIGGER, removeFolder, temporaryFolder } from './helpers.js';

const prng = new Prng('tests.repo-index');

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

function writeBytes(root: string, path: string, bytes: Buffer): void {
  const target = join(root, ...path.split('/'));
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, bytes);
}

/** The offset encoding of git: lower seven bits per byte with an added one for each step. */
function encodeVarInt(value: number): Buffer {
  const bytes: number[] = [value & 0x7f];
  let rest = Math.floor(value / 128) - 1;
  while (rest >= 0) {
    bytes.push((rest & 0x7f) | 0x80);
    rest = Math.floor(rest / 128) - 1;
  }
  return Buffer.from(bytes.reverse());
}

interface IndexOptions {
  /** Set the extended flag and its extra 16-bit field on every entry. Version 3 and 4 only. */
  extended?: boolean;
  /** The mode of the entries. A regular file by default. */
  mode?: number;
  extensions?: { signature: string; data: Buffer }[];
  /** Write the all-zero trailer that index.skipHash leaves instead of a checksum. */
  skipHash?: boolean;
}

/** The bytes of a git index that lists `paths`, with a real checksum over what precedes it. */
function indexBytes(version: 2 | 3 | 4, paths: readonly string[], options: IndexOptions = {}): Buffer {
  const header = Buffer.alloc(12);
  header.write('DIRC', 0, 'ascii');
  header.writeUInt32BE(version, 4);
  header.writeUInt32BE(paths.length, 8);
  const parts: Buffer[] = [header];
  let previous = '';
  for (const path of paths) {
    const extended = options.extended === true && version >= 3;
    const fixed = Buffer.alloc(62 + (extended ? 2 : 0));
    fixed.writeUInt32BE(options.mode ?? 0o100644, 24);
    createHash('sha1').update(path).digest().copy(fixed, 40);
    fixed.writeUInt16BE(Math.min(path.length, 0xfff) | (extended ? 0x4000 : 0), 60);
    if (extended) fixed.writeUInt16BE(0x4000, 62);
    if (version === 4) {
      let common = 0;
      while (
        common < previous.length &&
        common < path.length &&
        previous.charCodeAt(common) === path.charCodeAt(common)
      ) {
        common += 1;
      }
      parts.push(
        fixed,
        encodeVarInt(previous.length - common),
        Buffer.from(`${path.slice(common)}\0`, 'utf8'),
      );
    } else {
      const body = Buffer.concat([fixed, Buffer.from(`${path}\0`, 'utf8')]);
      const pad = (8 - (body.length % 8)) % 8;
      parts.push(body, Buffer.alloc(pad));
    }
    previous = path;
  }
  for (const extension of options.extensions ?? []) {
    const head = Buffer.alloc(8);
    head.write(extension.signature, 0, 4, 'ascii');
    head.writeUInt32BE(extension.data.length, 4);
    parts.push(head, extension.data);
  }
  const content = Buffer.concat(parts);
  return Buffer.concat([content, options.skipHash === true ? Buffer.alloc(20) : createHash('sha1').update(content).digest()]);
}

/** The `files` object of the run-finished event. */
function filesOf(report: RunReport): Record<string, unknown> {
  const last = report.evidence[report.evidence.length - 1];
  const files = last?.payload['files'];
  assert.ok(typeof files === 'object' && files !== null && !Array.isArray(files));
  return files as Record<string, unknown>;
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

describe('the git index reader', () => {
  it('reads the tracked paths of version 2, 3 and 4 indexes', () => {
    const paths = ['a.txt', 'src/b.txt', 'src/deep/c.txt', 'src/deep/d.txt'];
    for (const version of [2, 3, 4] as const) {
      const result = parseIndex(indexBytes(version, paths));
      assert.equal(result.usable, true, `version ${version}`);
      if (result.usable) assert.deepEqual([...result.tracked].sort(), [...paths].sort(), `version ${version}`);
    }
    // Versions 3 and 4 allow the extended flag and its extra 16-bit field.
    for (const version of [3, 4] as const) {
      const result = parseIndex(indexBytes(version, paths, { extended: true }));
      assert.equal(result.usable, true, `extended version ${version}`);
      if (result.usable) assert.deepEqual([...result.tracked].sort(), [...paths].sort());
    }
  });

  it('accepts the all-zero checksum trailer written by index.skipHash', () => {
    const result = parseIndex(indexBytes(2, ['a.txt', 'b.txt'], { skipHash: true }));
    assert.equal(result.usable, true);
    if (result.usable) assert.deepEqual([...result.tracked].sort(), ['a.txt', 'b.txt']);
  });

  it('names a truncated index and an index with a bad checksum', () => {
    const good = indexBytes(2, ['a.txt', 'src/b.txt']);
    const truncated = parseIndex(good.subarray(0, 40));
    assert.equal(truncated.usable, false);
    if (!truncated.usable) assert.match(truncated.note, /truncated/);

    const bad = Buffer.from(good);
    bad[bad.length - 1] = (bad[bad.length - 1] ?? 0) ^ 0xff;
    const checksum = parseIndex(bad);
    assert.equal(checksum.usable, false);
    if (!checksum.usable) assert.match(checksum.note, /checksum/);
  });

  it('names an index version it does not know and a signature that is not an index', () => {
    const other = indexBytes(2, ['a.txt']);
    other.writeUInt32BE(9, 4);
    const version = parseIndex(other);
    assert.equal(version.usable, false);
    if (!version.usable) assert.match(version.note, /version 9/);

    const notAnIndex = Buffer.from(indexBytes(2, ['a.txt']));
    notAnIndex.write('NOPE', 0, 'ascii');
    const signature = parseIndex(notAnIndex);
    assert.equal(signature.usable, false);
    if (!signature.usable) assert.match(signature.note, /signature/);
  });

  it('names a split index and a sparse index instead of reading them', () => {
    const split = parseIndex(
      indexBytes(2, ['a.txt'], { extensions: [{ signature: 'link', data: Buffer.alloc(4) }] }),
    );
    assert.equal(split.usable, false);
    if (!split.usable) assert.match(split.note, /split/);

    const sparse = parseIndex(
      indexBytes(2, ['a.txt'], { extensions: [{ signature: 'sdir', data: Buffer.alloc(0) }] }),
    );
    assert.equal(sparse.usable, false);
    if (!sparse.usable) assert.match(sparse.note, /sparse/);

    const directory = parseIndex(indexBytes(2, ['vendor/'], { mode: 0o40000 }));
    assert.equal(directory.usable, false);
    if (!directory.usable) assert.match(directory.note, /sparse/);
  });
});

describe('a tracked file in the directory reader', () => {
  it('is read whatever an ignore rule says, and an untracked file is still left out', () => {
    const key = fixtureKey('cloud-access-key', prng);
    const content = `export const apiKey = "${key}";\n`;
    for (const version of [2, 3, 4] as const) {
      const root = newFolder();
      writeText(root, '.gitignore', 'secrets/\n');
      writeText(root, 'secrets/tracked.ts', content);
      writeText(root, 'secrets/untracked.ts', content);
      writeBytes(root, '.git/index', indexBytes(version, ['secrets/tracked.ts']));
      const view = new DirectoryRepositoryView(root);
      assert.deepEqual(view.list('**'), ['.gitignore', 'secrets/tracked.ts'], `version ${version}`);
      assert.deepEqual(view.gitIndex, { trackedIgnored: 1, note: null }, `version ${version}`);
      assert.equal(view.read('secrets/tracked.ts'), content);
    }
  });

  it('is found by SP-16 when a seeded secret sits in an ignored tracked file', () => {
    const trackedKey = fixtureKey('cloud-access-key', prng);
    const untrackedKey = fixtureKey('cloud-access-key', prng);
    const root = newFolder();
    writeText(root, '.gitignore', 'secrets/\n');
    writeText(root, 'secrets/tracked.ts', `export const apiKey = "${trackedKey}";\n`);
    writeText(root, 'secrets/untracked.ts', `export const apiKey = "${untrackedKey}";\n`);
    writeBytes(root, '.git/index', indexBytes(2, ['secrets/tracked.ts']));
    const report = scan(root);
    const found = report.findings.filter((finding) => finding.catalogId === 'SP-16');
    assert.equal(found.length, 1);
    assert.equal(found[0]?.primaryLocation?.file, 'secrets/tracked.ts');
    assert.deepEqual(filesOf(report), { read: 2, binary: 0, tooLarge: 0, links: 0, ignored: 1, trackedIgnored: 1 });
    assert.ok(!JSON.stringify(report).includes('secrets/untracked.ts'));
    assert.ok(
      renderPlain(report, CATALOG).includes('Read despite an ignore rule, because the git index tracks 1 file.'),
    );
  });

  it('is skipped by SP-16 when the same file is not tracked', () => {
    const key = fixtureKey('cloud-access-key', prng);
    const root = newFolder();
    writeText(root, '.gitignore', 'secrets/\n');
    writeText(root, 'secrets/api.ts', `export const apiKey = "${key}";\n`);
    writeText(root, 'src/keep.ts', 'export const keep = 1;\n');
    writeBytes(root, '.git/index', indexBytes(2, ['src/keep.ts']));
    const view = new DirectoryRepositoryView(root);
    assert.deepEqual(view.list('**'), ['.gitignore', 'src/keep.ts']);
    assert.deepEqual(view.gitIndex, { trackedIgnored: 0, note: null });
    const report = scan(root);
    assert.equal(report.findings.filter((finding) => finding.catalogId === 'SP-16').length, 0);
  });

  it('falls back and says why when the index is truncated or its checksum is wrong', () => {
    const corruptions = [
      ['truncated', (bytes: Buffer) => bytes.subarray(0, 40)],
      [
        'bad checksum',
        (bytes: Buffer) => {
          const copy = Buffer.from(bytes);
          copy[copy.length - 1] = (copy[copy.length - 1] ?? 0) ^ 0xff;
          return copy;
        },
      ],
    ] as const;
    for (const [name, corrupt] of corruptions) {
      const root = newFolder();
      writeText(root, '.gitignore', 'secrets/\n');
      writeText(root, 'secrets/api.ts', `export const apiKey = "${fixtureKey('cloud-access-key', prng)}";\n`);
      writeBytes(root, '.git/index', corrupt(indexBytes(2, ['secrets/api.ts'])));
      const view = new DirectoryRepositoryView(root);
      assert.equal(view.gitIndex?.trackedIgnored, 0, name);
      assert.ok(view.gitIndex?.note !== null && view.gitIndex?.note !== undefined, name);
      assert.deepEqual(view.list('**'), ['.gitignore'], name);
      const report = scan(root);
      assert.equal(filesOf(report)['note'], view.gitIndex?.note, name);
      assert.ok(renderPlain(report, CATALOG).includes(String(view.gitIndex?.note)), name);
      assert.equal(report.findings.filter((finding) => finding.catalogId === 'SP-16').length, 0, name);
    }
  });

  it('keeps a folder without git exactly as it was', () => {
    const root = newFolder();
    writeText(root, '.gitignore', '*.log\n');
    writeText(root, 'a.txt', 'a\n');
    writeText(root, 'debug.log', 'x\n');
    const view = new DirectoryRepositoryView(root);
    assert.equal(view.gitIndex, null);
    assert.deepEqual(view.list('**'), ['.gitignore', 'a.txt']);
    const report = scan(root);
    assert.equal(filesOf(report)['ignored'], 1);
    assert.deepEqual(Object.keys(filesOf(report)).sort(), ['binary', 'ignored', 'links', 'read', 'tooLarge']);
  });
});

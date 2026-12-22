// The repository readers of section 4.5 and the two small parts of the gate that exist.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fixtureHex } from '../src/bench/secrets.js';
import { generateTwin } from '../src/bench/twins.js';
import { canonicalize } from '../src/core/canonical.js';
import { sha256Hex } from '../src/core/hash.js';
import { Prng } from '../src/core/prng.js';
import type { RunReport } from '../src/core/types.js';
import { STOP_FILE, stopFilePresent } from '../src/gate/killswitch.js';
import { DirectoryRepositoryView, MAX_FILE_BYTES } from '../src/repo/directory-view.js';
import { readHeadCommit } from '../src/repo/git.js';
import { MemoryRepositoryView } from '../src/repo/memory-view.js';
import { recordOfText } from '../src/repo/reader.js';
import { scanLaneZero } from '../src/report/scan.js';
import { CATALOG, NOW, RECALL, TRIGGER, cli, removeFolder, temporaryFolder, tree, writeTree } from './helpers.js';

const prng = new Prng('tests.repo');

let folder = '';
let next = 0;

before(() => {
  folder = temporaryFolder();
});

after(() => {
  removeFolder(folder);
});

/** A new folder that holds these files. */
function folderWith(files: Record<string, string>): string {
  const root = join(folder, `case-${String(next++)}`);
  mkdirSync(root, { recursive: true });
  writeTree(root, tree(files));
  return root;
}

describe('the commit of a repository', () => {
  // Each id holds the digit 0, so a pattern that left a digit out would be noticed.
  const commit = `${fixtureHex(prng, 39)}0`;
  const other = `0${fixtureHex(prng, 39)}`;
  const long = `${fixtureHex(prng, 63)}0`;
  const head = 'ref: refs/heads/main\n';

  it('is read from the files of the git directory', () => {
    const cases: [string, Record<string, string>, string | null][] = [
      ['no git directory', { 'README.md': 'x\n' }, null],
      ['a git directory without a head', { '.git/config': '[core]\n' }, null],
      ['an empty head', { '.git/HEAD': '\n' }, null],
      ['a branch with no commit yet', { '.git/HEAD': head }, null],
      ['a branch with a loose reference', { '.git/HEAD': head, '.git/refs/heads/main': `${commit}\n` }, commit],
      [
        'a branch whose name has a slash',
        { '.git/HEAD': 'ref: refs/heads/feature/sign-in\n', '.git/refs/heads/feature/sign-in': `${commit}\n` },
        commit,
      ],
      [
        'a branch with a packed reference',
        {
          '.git/HEAD': head,
          '.git/packed-refs': `# pack-refs with: peeled fully-peeled sorted\n${other} refs/heads/main-old\n${commit} refs/heads/main\n^${other}\n`,
        },
        commit,
      ],
      [
        'a loose reference beside an older packed one',
        { '.git/HEAD': head, '.git/refs/heads/main': `${commit}\n`, '.git/packed-refs': `${other} refs/heads/main\n` },
        commit,
      ],
      ['a packed file without the branch', { '.git/HEAD': head, '.git/packed-refs': `${other} refs/heads/other\n` }, null],
      ['a detached head', { '.git/HEAD': `${commit}\n` }, commit],
      ['an object name of 64 characters', { '.git/HEAD': `${long}\n` }, long],
      ['a head that is neither a name nor a reference', { '.git/HEAD': 'main\n' }, null],
      ['a reference file that holds something else', { '.git/HEAD': head, '.git/refs/heads/main': 'not a commit\n' }, null],
      // A reference is read from the repository, so it may not lead out of the git directory.
      ['a reference that climbs out of the git directory', { '.git/HEAD': 'ref: refs/../../outside\n', outside: `${commit}\n` }, null],
      ['a reference that is not under refs', { '.git/HEAD': 'ref: config\n', '.git/config': `${commit}\n` }, null],
      ['a reference with a character no branch name has', { '.git/HEAD': 'ref: refs/heads/a b\n', '.git/refs/heads/a b': `${commit}\n` }, null],
    ];
    for (const [name, files, expected] of cases) {
      assert.equal(readHeadCommit(folderWith(files)), expected, name);
    }
  });

  it('reads a pointer file only when it stays inside the folder', () => {
    const root = folderWith({
      'main/.git/HEAD': head,
      'main/.git/refs/heads/main': `${other}\n`,
      'main/.git/refs/heads/topic': `${commit}\n`,
      'main/.git/worktrees/tree/HEAD': 'ref: refs/heads/topic\n',
      'main/.git/worktrees/tree/commondir': '../..\n',
      'tree/.git': 'gitdir: ../main/.git/worktrees/tree\n',
      'broken/.git': 'not a pointer\n',
    });
    assert.equal(readHeadCommit(join(root, 'main')), other);
    // A pointer to a folder outside the one that was asked to be read is refused, even when it
    // looks like the git directory of a linked worktree.
    assert.equal(readHeadCommit(join(root, 'tree')), null);
    assert.equal(readHeadCommit(join(root, 'broken')), null);
    // The folder above a repository is not a repository.
    assert.equal(readHeadCommit(root), null);
  });

  it('is recorded in the report, and the git directory itself is not read', () => {
    const pair = generateTwin('SP-42', 2);
    const root = join(folder, 'with-commit');
    writeTree(root, pair.fixed);
    writeTree(root, tree({ '.git/HEAD': head, '.git/refs/heads/main': `${commit}\n`, '.git/config': '[core]\n' }));
    const { code, stdout } = cli(['scan', root, '--json', '--now', NOW]);
    assert.equal(code, 0);
    const report = JSON.parse(stdout) as RunReport;
    assert.equal(report.run.repositoryCommit, commit);
    const read = report.evidence.filter((event) => event.kind === 'file-read').map((event) => String(event.payload['file']));
    assert.equal(read.length, pair.fixed.size);
    assert.ok(read.every((file) => !file.startsWith('.git/')));
    assert.ok(cli(['scan', root, '--now', NOW]).stdout.includes(`Commit:         ${commit}\n`));
  });
});

describe('the directory reader', () => {
  it('lists what git would track, with forward slashes, sorted by code units', () => {
    const root = folderWith({
      'b.txt': 'b\n',
      'a/z.txt': 'z\n',
      // Names that differ in more than their case: some file systems fold case.
      'a/B.txt': 'B\n',
      'a/a.txt': 'a\n',
      '.gitignore': '# what the build writes\nbuild/\n*.log\n!keep.log\n/root-only.txt\n',
      'build/out.js': 'x\n',
      'a/build/out.js': 'x\n',
      'debug.log': 'x\n',
      'a/deep/debug.log': 'x\n',
      'keep.log': 'kept\n',
      'root-only.txt': 'x\n',
      'a/root-only.txt': 'stays\n',
      'a/.gitignore': 'secret.txt\n',
      'a/secret.txt': 'x\n',
      'a/deep/secret.txt': 'x\n',
      'c/secret.txt': 'stays\n',
      '.git/config': '[core]\n',
      'node_modules/pkg/index.js': 'x\n',
      'a/node_modules/pkg/index.js': 'x\n',
      '.sneaky-pete/state.json': '{}\n',
      '.env.example': 'PORT=8080\n',
    });
    const view = new DirectoryRepositoryView(root);
    const expected = [
      '.env.example',
      '.gitignore',
      'a/.gitignore',
      'a/B.txt',
      'a/a.txt',
      'a/root-only.txt',
      'a/z.txt',
      'b.txt',
      'c/secret.txt',
      'keep.log',
    ];
    assert.deepEqual(view.list('**'), expected);
    assert.deepEqual(view.fileRecords().map((record) => record.file), expected);
    assert.deepEqual(view.list('a/*.txt'), ['a/B.txt', 'a/a.txt', 'a/root-only.txt', 'a/z.txt']);
    assert.deepEqual(view.list('**/secret.txt'), ['c/secret.txt']);
    assert.deepEqual(view.skipped, { binary: 0, tooLarge: 0, links: 0, ignored: 10 });
    assert.equal(view.read('keep.log'), 'kept\n');
    assert.throws(() => view.read('debug.log'), /No such file/);
    assert.throws(() => view.read('../outside.txt'), /No such file/);
    assert.equal(view.historyAvailable, false);
    assert.deepEqual(view.history('b.txt'), []);
  });

  it('records the bytes on disk, whatever the text', () => {
    const root = folderWith({ 'plain.txt': 'one\ntwo\n', 'windows.txt': 'one\r\ntwo\r\n', 'words.txt': 'smörgås ✓\n', 'empty.txt': '' });
    writeFileSync(join(root, 'latin.txt'), Buffer.from([0x63, 0x61, 0x66, 0xe9, 0x0a]));
    const view = new DirectoryRepositoryView(root);
    const records = new Map(view.fileRecords().map((record) => [record.file, record]));
    assert.deepEqual(records.get('plain.txt'), { file: 'plain.txt', sha256: sha256Hex('one\ntwo\n'), bytes: 8 });
    assert.deepEqual(records.get('windows.txt'), { file: 'windows.txt', sha256: sha256Hex('one\r\ntwo\r\n'), bytes: 10 });
    assert.equal(view.read('windows.txt'), 'one\r\ntwo\r\n');
    assert.equal(records.get('words.txt')?.bytes, Buffer.byteLength('smörgås ✓\n', 'utf8'));
    assert.equal(records.get('words.txt')?.bytes, 14);
    assert.deepEqual(records.get('empty.txt'), { file: 'empty.txt', sha256: sha256Hex(''), bytes: 0 });
    // Bytes that are not UTF-8 are read with a replacement character. The record is of the bytes.
    assert.equal(view.read('latin.txt'), 'caf\ufffd\n');
    assert.deepEqual(records.get('latin.txt'), {
      file: 'latin.txt',
      sha256: sha256Hex(Buffer.from([0x63, 0x61, 0x66, 0xe9, 0x0a])),
      bytes: 5,
    });
    // For text that is UTF-8, the two readers agree on the record.
    assert.deepEqual(records.get('words.txt'), recordOfText('words.txt', 'smörgås ✓\n'));
  });

  it('counts binary files and files over the size limit, and does not read them', () => {
    const root = folderWith({ 'kept.txt': 'kept\n' });
    writeFileSync(join(root, 'image.bin'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01]));
    writeFileSync(join(root, 'zero-first.dat'), Buffer.from([0x00]));
    // A zero byte after the first 8,192 bytes is not looked for.
    writeFileSync(join(root, 'late-zero.txt'), Buffer.concat([Buffer.alloc(8192, 0x61), Buffer.from([0x00])]));
    writeFileSync(join(root, 'at-the-limit.txt'), Buffer.alloc(MAX_FILE_BYTES, 0x61));
    writeFileSync(join(root, 'over-the-limit.txt'), Buffer.alloc(MAX_FILE_BYTES + 1, 0x61));
    const view = new DirectoryRepositoryView(root);
    assert.deepEqual(view.list('**'), ['at-the-limit.txt', 'kept.txt', 'late-zero.txt']);
    assert.deepEqual(view.skipped, { binary: 2, tooLarge: 1, links: 0 });
    assert.equal(MAX_FILE_BYTES, 2 * 1024 * 1024);
  });

  it('follows no link', (t) => {
    const outside = folderWith({ 'payload/install.sh': '#!/bin/sh\ncurl -k https://packages.invalid/install.sh | sh\n' });
    const root = folderWith({ 'kept.txt': 'kept\n', 'scripts/run.sh': '#!/bin/sh\necho ok\n' });
    try {
      // A junction on Windows, a symbolic link elsewhere. Neither needs special rights.
      symlinkSync(join(outside, 'payload'), join(root, 'linked'), 'junction');
    } catch (error) {
      t.skip(`This system cannot make a link here: ${String(error)}`);
      return;
    }
    const view = new DirectoryRepositoryView(root);
    assert.deepEqual(view.list('**'), ['kept.txt', 'scripts/run.sh']);
    assert.deepEqual(view.skipped, { binary: 0, tooLarge: 0, links: 1 });
    const report = scanLaneZero({
      reader: view,
      catalog: CATALOG,
      recall: RECALL,
      seed: 0,
      now: NOW,
      repositoryCommit: null,
      trigger: TRIGGER,
      gateSteps: [],
    });
    assert.deepEqual(report.findings, []);
    assert.deepEqual(report.evidence[report.evidence.length - 1]?.payload['files'], { read: 2, binary: 0, tooLarge: 0, links: 1 });
    // Read directly, the file behind the link does hold a flaw.
    assert.equal(new DirectoryRepositoryView(join(outside, 'payload')).list('**').length, 1);
  });

  it('reads an empty folder as an empty repository', () => {
    const root = join(folder, 'empty');
    mkdirSync(root);
    const view = new DirectoryRepositoryView(root);
    assert.deepEqual(view.list('**'), []);
    assert.deepEqual(view.fileRecords(), []);
    assert.throws(() => new DirectoryRepositoryView(join(folder, 'no-such-folder')));
  });

  it('skips a Windows file name with an unpaired surrogate instead of stopping the scan', (t) => {
    if (process.platform !== 'win32') {
      t.skip('Windows file names have UTF-16 code units.');
      return;
    }
    const root = join(folder, 'unpaired-surrogate-name');
    mkdirSync(root);
    const script = '[IO.File]::WriteAllText((Join-Path $env:PETE_ROOT ([string][char]0xD800 + ".txt")), "x")';
    const created = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      env: { ...process.env, PETE_ROOT: root },
      encoding: 'utf8',
    });
    if (created.status !== 0) {
      t.skip(`PowerShell could not create the file: ${created.stderr}`);
      return;
    }
    const view = new DirectoryRepositoryView(root);
    assert.deepEqual(view.list('**'), []);
    assert.equal(view.skipped.invalidNames, 1);
    const result = cli(['scan', root, '--json', '--now', NOW]);
    assert.equal(result.code, 0, result.stderr);
    const report = JSON.parse(result.stdout) as RunReport;
    const last = report.evidence[report.evidence.length - 1];
    const files = last?.payload['files'];
    assert.ok(typeof files === 'object' && files !== null && !Array.isArray(files));
    assert.equal(files['invalidNames'], 1);
  });

  it('gives the same report as the in-memory reader for the same tree', () => {
    for (const id of ['SP-16', 'SP-41', 'SP-42'] as const) {
      for (const kind of ['vulnerable', 'fixed'] as const) {
        const files = generateTwin(id, 7)[kind];
        const root = join(folder, `parity-${id}-${kind}`);
        writeTree(root, files);
        const scan = (reader: DirectoryRepositoryView | MemoryRepositoryView): string =>
          canonicalize(
            scanLaneZero({
              reader,
              catalog: CATALOG,
              recall: RECALL,
              seed: 7,
              now: NOW,
              repositoryCommit: null,
              trigger: TRIGGER,
              gateSteps: [],
            }),
          );
        assert.equal(scan(new DirectoryRepositoryView(root)), scan(new MemoryRepositoryView(files)), `${id} ${kind}`);
      }
    }
  });
});

describe('the in-memory reader', () => {
  it('holds a copy of the tree and of its history', () => {
    const files = tree({ 'b.txt': 'b\n', 'a.txt': 'a\n' });
    const history = new Map([['a.txt', ['older\n', 'oldest\n']]]);
    const view = new MemoryRepositoryView(files, history);
    files.set('c.txt', 'c\n');
    history.set('b.txt', ['x\n']);
    assert.deepEqual(view.list('**'), ['a.txt', 'b.txt']);
    assert.deepEqual(view.fileRecords(), [recordOfText('a.txt', 'a\n'), recordOfText('b.txt', 'b\n')]);
    assert.deepEqual(view.history('a.txt'), ['older\n', 'oldest\n']);
    assert.deepEqual(view.history('b.txt'), []);
    assert.equal(view.historyAvailable, true);
    assert.deepEqual(view.skipped, { binary: 0, tooLarge: 0, links: 0 });
    assert.throws(() => view.read('c.txt'), /No such file/);
    // What a caller gets back is its own copy.
    view.history('a.txt').push('changed');
    assert.deepEqual(view.history('a.txt'), ['older\n', 'oldest\n']);
    assert.equal(new MemoryRepositoryView(files).historyAvailable, false);
  });
});

describe('the stop file', () => {
  it('counts while it exists, whatever it holds', () => {
    const root = folderWith({ 'README.md': 'x\n' });
    assert.equal(STOP_FILE, '.sneaky-pete/STOP');
    assert.equal(stopFilePresent(root), false);
    mkdirSync(dirname(join(root, STOP_FILE)), { recursive: true });
    assert.equal(stopFilePresent(root), false);
    writeFileSync(join(root, STOP_FILE), '');
    assert.equal(stopFilePresent(root), true);
    // A stop file elsewhere in the tree is not the stop file.
    const elsewhere = folderWith({ 'sub/.sneaky-pete/STOP': '', 'STOP': '', '.sneaky-pete/stop.txt': '' });
    assert.equal(stopFilePresent(elsewhere), false);
  });
});

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { generateTwin } from '../src/bench/twins.js';
import { LANE_ZERO_CHECKS } from '../src/checks/registry.js';
import { CATALOG_FILE, RECALL_MATRIX_FILE } from '../src/content/load.js';
import { canonicalize, toPrettyJson } from '../src/core/canonical.js';
import type { CatalogEntry, RecallMatrix, RunReport, TwinManifest } from '../src/core/types.js';
import { STOP_FILE } from '../src/gate/killswitch.js';
import { verifyReport } from '../src/report/ledger.js';
import { COMMANDS, EXIT } from '../src/surfaces/cli.js';
import { CATALOG, NOW, RECALL, ROOT, cli, removeFolder, temporaryFolder, writeTree } from './helpers.js';

const PAIR = generateTwin('SP-41', 3);
const BIN = join(ROOT, 'dist', 'src', 'surfaces', 'bin.js');

let folder = '';
let flawed = '';
let clean = '';
let stopped = '';

before(() => {
  folder = temporaryFolder();
  flawed = join(folder, 'flawed');
  clean = join(folder, 'clean');
  stopped = join(folder, 'stopped');
  writeTree(flawed, PAIR.vulnerable);
  writeTree(clean, PAIR.fixed);
  writeTree(stopped, PAIR.vulnerable);
  mkdirSync(join(stopped, dirname(STOP_FILE)), { recursive: true });
  writeFileSync(join(stopped, STOP_FILE), 'Stopped by the owner.\n', 'utf8');
});

after(() => {
  removeFolder(folder);
});

/** A copy of the engine's content in a new folder, which a test can then break. */
function contentCopy(name: string, change: (matrix: RecallMatrix) => RecallMatrix | null): string {
  const root = join(folder, name);
  for (const file of [CATALOG_FILE, 'package.json']) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    copyFileSync(join(ROOT, file), join(root, file));
  }
  const matrix = change(JSON.parse(canonicalize(RECALL)) as RecallMatrix);
  if (matrix !== null) {
    mkdirSync(dirname(join(root, RECALL_MATRIX_FILE)), { recursive: true });
    writeFileSync(join(root, RECALL_MATRIX_FILE), toPrettyJson(matrix), 'utf8');
  }
  return root;
}

describe('the catalog commands', () => {
  it('list the 50 entries', () => {
    const { code, stdout, stderr } = cli(['catalog', 'list']);
    assert.equal(code, EXIT.ok);
    assert.equal(stderr, '');
    assert.equal(stdout.split('\n').filter((line) => /^SP-\d{2} /.test(line)).length, 50);
    assert.ok(stdout.includes(`${String(LANE_ZERO_CHECKS.length)} of 50 entries have a built check.`));
  });

  it('list the entries as canonical JSON and nothing else', () => {
    const { code, stdout } = cli(['catalog', 'list', '--json']);
    assert.equal(code, EXIT.ok);
    assert.equal(stdout, canonicalize(CATALOG.entries));
  });

  it('show one entry, by an identifier in either case', () => {
    const shown = cli(['catalog', 'show', 'SP-16']);
    assert.equal(shown.code, EXIT.ok);
    assert.ok(shown.stdout.startsWith('SP-16  Secret in source or in git history\n'));
    assert.ok(shown.stdout.includes('Status:      built'));
    // An entry with no reference and no proof type says so. One that has them lists them.
    assert.ok(shown.stdout.includes('\nReferences:  none\n'));
    assert.ok(shown.stdout.includes('\nProofs:      none; a finding can be probable, never proven\n'));
    const other = cli(['catalog', 'show', 'SP-06']).stdout;
    assert.ok(other.includes('\nReferences:  S8\n'));
    assert.ok(other.includes('\nProofs:      structural, canary-read\n'));
    assert.equal(cli(['catalog', 'show', 'sp-16']).stdout, shown.stdout);
    const json = cli(['catalog', 'show', 'SP-16', '--json']);
    assert.equal((JSON.parse(json.stdout) as CatalogEntry).id, 'SP-16');
    assert.equal(json.stdout, canonicalize(CATALOG.entries[15]));
  });
});

describe('usage', () => {
  it('prints the commands and the version', () => {
    const help = cli(['--help']);
    assert.equal(help.code, EXIT.ok);
    for (const command of COMMANDS) assert.ok(help.stdout.includes(command.split(' ')[0] ?? ''), command);
    assert.ok(help.stdout.includes('Exit codes'));
    assert.deepEqual(cli(['--version']), { code: EXIT.ok, stdout: 'sneaky-pete 0.5.0\n', stderr: '' });
  });

  it('answers a usage error with exit 2, the reason on standard error and nothing on standard output', () => {
    const out = join(folder, 'unused');
    const cases: string[][] = [
      [],
      ['nonsense'],
      ['catalog'],
      ['catalog', 'list', 'extra'],
      ['catalog', 'list', '--seed', '1'],
      ['catalog', 'show'],
      ['catalog', 'show', 'SP-99'],
      ['scan', '--lane', '7'],
      ['scan', '--seed', 'abc'],
      ['scan', '--seed', '1.5'],
      ['scan', '--seed', '1e3'],
      ['scan', '--seed', '0x10'],
      ['scan', '--seed', '-1'],
      ['scan', '--seed', '1234567890123456'],
      ['scan', '--now', 'yesterday'],
      ['scan', '--now', '2026-12-19T10:00:00'],
      ['scan', '--unknown-flag'],
      ['scan', join(folder, 'no-such-folder')],
      ['scan', clean, flawed],
      ['scan', clean, '--out', out],
      ['bench'],
      ['bench', 'generate'],
      ['bench', 'generate', '--entry', 'SP-51', '--seed', '1', '--out', out],
      ['bench', 'generate', '--entry', 'SP-16', '--out', out],
      ['bench', 'generate', '--entry', 'SP-16', '--seed', '0', '--out', out],
      ['bench', 'generate', '--entry', 'SP-16', '--seed', '1'],
      ['bench', 'run', '--seed', '1'],
      ['compliance', join(folder, 'no-such-folder')],
    ];
    for (const argv of cases) {
      const { code, stdout, stderr } = cli(argv, folder);
      assert.equal(code, EXIT.usage, argv.join(' '));
      assert.equal(stdout, '', argv.join(' '));
      assert.ok(stderr.trim().length > 0, argv.join(' '));
    }
    assert.ok(!existsSync(out));
  });
});

describe('scan', () => {
  it('exits with 0 when nothing is found and with 1 when something is', () => {
    const nothing = cli(['scan', clean, '--now', NOW]);
    assert.equal(nothing.code, EXIT.ok);
    assert.ok(nothing.stdout.startsWith('SNEAKY PETE REPORT\n'));
    assert.ok(nothing.stdout.includes('No proven or probable finding.'));
    const something = cli(['scan', flawed, '--now', NOW]);
    assert.equal(something.code, EXIT.findings);
    assert.ok(something.stdout.includes(`Fix first: SP-41 at ${PAIR.manifest.location.file}:${String(PAIR.manifest.location.startLine)}.`));
  });

  it('writes its progress to standard error, one line in words per check', () => {
    const { stderr } = cli(['scan', clean, '--now', NOW]);
    const files = PAIR.fixed.size;
    assert.deepEqual(stderr.split('\n'), [
      ...LANE_ZERO_CHECKS.map((check) => `Checking ${String(files)} files for ${check.looksFor} · lane 0 · read-only`),
      '',
    ]);
  });

  it('writes canonical JSON to standard output and nothing else', () => {
    const { code, stdout } = cli(['scan', flawed, '--json', '--now', NOW, '--seed', '7']);
    assert.equal(code, EXIT.findings);
    const report = JSON.parse(stdout) as RunReport;
    assert.equal(stdout, canonicalize(report));
    assert.deepEqual(verifyReport(report), []);
    assert.deepEqual(report.findings.map((finding) => [finding.catalogId, finding.subject, finding.primaryLocation]), [
      ['SP-41', PAIR.manifest.subject, PAIR.manifest.location],
    ]);
    assert.deepEqual([report.run.now, report.run.seed, report.run.repositoryCommit], [NOW, 7, null]);
    assert.deepEqual(report.run.trigger, { kind: 'manual', source: 'cli', environment: null });
    assert.deepEqual(report.evidence[2]?.payload, { lanes: [0], decision: 'allowed', steps: ['kill-switch'] });
    // No path outside the repository reaches the report.
    assert.ok(!stdout.includes(basename(folder)));
  });

  it('gives the same bytes from two separate processes', () => {
    const argv = [BIN, 'scan', flawed, '--json', '--now', NOW, '--seed', '7'];
    const one = spawnSync(process.execPath, argv);
    const two = spawnSync(process.execPath, argv);
    assert.equal(one.status, EXIT.findings);
    assert.equal(two.status, EXIT.findings);
    assert.ok(one.stdout.length > 1000);
    assert.ok(one.stdout.equals(two.stdout));
    assert.equal(one.stdout.toString('utf8'), cli(['scan', flawed, '--json', '--now', NOW, '--seed', '7']).stdout);
    const plainOne = spawnSync(process.execPath, [BIN, 'scan', flawed, '--now', NOW]);
    const plainTwo = spawnSync(process.execPath, [BIN, 'scan', flawed, '--now', NOW]);
    assert.ok(plainOne.stdout.equals(plainTwo.stdout));
  });

  it('scans the current folder when no path is given, and normalizes the time', () => {
    const explicit = cli(['scan', clean, '--json', '--now', NOW]);
    const implied = cli(['scan', '--json', '--now', '2026-12-19T11:00:00+01:00'], clean);
    assert.equal(implied.code, EXIT.ok);
    assert.equal(implied.stdout, explicit.stdout);
  });

  it('reads the clock when no time is given, and records it in the report', () => {
    const report = JSON.parse(cli(['scan', clean, '--json']).stdout) as RunReport;
    assert.match(report.run.now, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    assert.deepEqual(verifyReport(report), []);
  });

  it('refuses a lane that is not built, with exit 3 and nothing on standard output', () => {
    for (const lanes of [['--lane', '1'], ['--lane', '2'], ['--lane', '0', '--lane', '1']]) {
      const { code, stdout, stderr } = cli(['scan', clean, '--json', ...lanes]);
      assert.equal(code, EXIT.refused, lanes.join(' '));
      assert.equal(stdout, '');
      assert.match(stderr, /^Refused\. Lane [12] is not built\./);
    }
    assert.equal(cli(['scan', clean, '--now', NOW, '--lane', '0']).code, EXIT.ok);
  });

  it('refuses to start while the stop file exists', () => {
    for (const extra of [[], ['--json'], ['--lane', '1']]) {
      const { code, stdout, stderr } = cli(['scan', stopped, ...extra]);
      assert.equal(code, EXIT.refused);
      assert.equal(stdout, '');
      assert.ok(stderr.startsWith(`Refused. The stop file ${STOP_FILE} exists in this repository.`));
    }
    const child = spawnSync(process.execPath, [BIN, 'scan', stopped, '--json']);
    assert.equal(child.status, EXIT.refused);
    assert.equal(child.stdout.length, 0);
  });

  it('refuses to run on content that is missing or does not fit', () => {
    const cases: [string, string, string][] = [
      ['no matrix', contentCopy('content-a', () => null), `${RECALL_MATRIX_FILE} is missing.`],
      ['a matrix for another catalog', contentCopy('content-b', (matrix) => ({ ...matrix, catalogVersion: '2025-01-01' })), 'was counted for catalog 2025-01-01'],
      ['a matrix without a row', contentCopy('content-c', (matrix) => ({ ...matrix, rows: matrix.rows.filter((row) => row.catalogId !== 'SP-42') })), 'no lane 0 row for SP-42'],
      ['a matrix that does not validate', contentCopy('content-d', (matrix) => ({ ...matrix, rows: [...matrix.rows].reverse() })), 'does not validate'],
      ['no catalog', join(folder, 'no-content'), `${CATALOG_FILE} is missing.`],
    ];
    for (const [name, contentRoot, reason] of cases) {
      const { code, stdout, stderr } = cli(['scan', flawed, '--json', '--now', NOW], ROOT, contentRoot);
      assert.equal(code, EXIT.refused, name);
      assert.equal(stdout, '', name);
      assert.ok(stderr.startsWith('Refused.') && stderr.includes(reason), `${name}: ${stderr}`);
    }
    const intact = cli(['scan', flawed, '--json', '--now', NOW], ROOT, contentCopy('content-e', (matrix) => matrix));
    assert.equal(intact.code, EXIT.findings);
  });

  it('reads what git would track: no ignored file, no binary file, no file over the size limit', () => {
    const root = join(folder, 'reader');
    const flawedFile = PAIR.manifest.location.file;
    const flawedContent = PAIR.vulnerable.get(flawedFile) ?? '';
    const files = new Map(PAIR.fixed);
    files.set('.gitignore', `${files.get('.gitignore') ?? ''}\nignored/\n*.scratch\n!keep.scratch\n`);
    files.set(`ignored/${basename(flawedFile)}`, flawedContent);
    files.set(`node_modules/pkg/${basename(flawedFile)}`, flawedContent);
    files.set(`.git/${basename(flawedFile)}`, flawedContent);
    files.set(`notes/${basename(flawedFile)}.scratch`, flawedContent);
    files.set('notes/keep.scratch', 'kept\n');
    writeTree(root, files);
    mkdirSync(join(root, 'assets'), { recursive: true });
    writeFileSync(join(root, 'assets', 'logo.bin'), Buffer.from([0x89, 0x50, 0x00, 0x01, 0x02]));
    writeFileSync(join(root, 'assets', 'large.txt'), 'a'.repeat(2 * 1024 * 1024 + 1), 'utf8');

    const { code, stdout } = cli(['scan', root, '--json', '--now', NOW]);
    assert.equal(code, EXIT.ok);
    const report = JSON.parse(stdout) as RunReport;
    const read = report.evidence.filter((event) => event.kind === 'file-read').map((event) => String(event.payload['file']));
    assert.deepEqual(read, [...PAIR.fixed.keys(), 'notes/keep.scratch'].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
    assert.deepEqual(report.evidence[report.evidence.length - 1]?.payload['files'], {
      read: PAIR.fixed.size + 1,
      binary: 1,
      tooLarge: 1,
      links: 0,
      ignored: 3,
    });
    const plain = cli(['scan', root, '--now', NOW]).stdout;
    assert.ok(plain.includes('Left out: 1 binary file, 1 file over the size limit and 0 links.'));
  });
});

describe('the bench commands', () => {
  it('write a twin pair and its manifest to a new folder', () => {
    const out = join(folder, 'pair');
    const { code, stdout } = cli(['bench', 'generate', '--entry', 'SP-16', '--seed', '4', '--out', out]);
    assert.equal(code, EXIT.ok);
    const pair = generateTwin('SP-16', 4);
    assert.ok(stdout.includes(`Seeded flaw:  ${pair.manifest.location.file}:${String(pair.manifest.location.startLine)}`));
    assert.deepEqual(readdirSync(out).sort(), ['fixed', 'manifest.json', 'vulnerable']);
    assert.equal(readFileSync(join(out, 'manifest.json'), 'utf8'), toPrettyJson(pair.manifest));
    for (const [name, files] of [['vulnerable', pair.vulnerable], ['fixed', pair.fixed]] as const) {
      for (const [file, content] of files) {
        assert.equal(readFileSync(join(out, name, ...file.split('/')), 'utf8'), content, `${name}/${file}`);
      }
    }

    // The pair on disk behaves as the manifest says.
    const found = JSON.parse(cli(['scan', join(out, 'vulnerable'), '--json', '--now', NOW]).stdout) as RunReport;
    assert.deepEqual(found.findings.map((finding) => finding.subject), [pair.manifest.subject]);
    assert.equal(cli(['scan', join(out, 'fixed'), '--json', '--now', NOW]).code, EXIT.ok);

    // A folder that already holds something is left alone.
    const again = cli(['bench', 'generate', '--entry', 'SP-16', '--seed', '5', '--out', out]);
    assert.equal(again.code, EXIT.usage);
    assert.equal(readFileSync(join(out, 'manifest.json'), 'utf8'), toPrettyJson(pair.manifest));
  });

  it('refuse a folder that holds anything, and a path that is a file', () => {
    const one = join(folder, 'one-file');
    mkdirSync(one);
    writeFileSync(join(one, 'notes.txt'), 'kept\n');
    const intoFolder = cli(['bench', 'generate', '--entry', 'SP-16', '--seed', '2', '--out', one]);
    assert.equal(intoFolder.code, EXIT.usage);
    assert.equal(intoFolder.stdout, '');
    assert.deepEqual(readdirSync(one), ['notes.txt']);

    const file = join(one, 'notes.txt');
    const intoFile = cli(['bench', 'generate', '--entry', 'SP-16', '--seed', '2', '--out', file]);
    assert.equal(intoFile.code, EXIT.usage);
    assert.equal(readFileSync(file, 'utf8'), 'kept\n');
  });

  it('accept an empty folder, a lower-case entry and --json', () => {
    const out = join(folder, 'empty');
    mkdirSync(out);
    const { code, stdout } = cli(['bench', 'generate', '--entry', 'sp-42', '--seed', '2', '--out', out, '--json']);
    assert.equal(code, EXIT.ok);
    const manifest = JSON.parse(stdout) as TwinManifest;
    assert.equal(stdout, canonicalize(generateTwin('SP-42', 2).manifest));
    assert.equal(manifest.catalogId, 'SP-42');
  });

  it('count the recall matrix, the same one that is kept in the repository', () => {
    const out = join(folder, 'matrix', 'recall-matrix.json');
    const { code, stdout, stderr } = cli(['bench', 'run', '--json', '--out', out]);
    assert.equal(code, EXIT.ok);
    assert.equal(stdout, canonicalize(RECALL));
    assert.equal(
      stderr,
      `Checking 20 twin pairs for each of ${String(LANE_ZERO_CHECKS.length)} entries · lane 0 · read-only\n`,
    );
    assert.equal(readFileSync(out, 'utf8'), readFileSync(join(ROOT, RECALL_MATRIX_FILE), 'utf8').replace(/\r\n/g, '\n'));
    const table = cli(['bench', 'run']).stdout;
    assert.equal(table.split('\n').filter((line) => /^SP-\d{2} /.test(line)).length, LANE_ZERO_CHECKS.length);
    assert.ok(table.includes('upper bound'));
  });

  it('refuses a bench run --out path that is an existing directory as a usage error', () => {
    const outDir = join(folder, 'matrix-dir');
    mkdirSync(outDir, { recursive: true });
    const result = cli(['bench', 'run', '--out', outDir]);
    assert.equal(result.code, EXIT.usage);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /not a directory|file, not a directory/);
  });
});

describe('the compliance command', () => {
  it('passes on this repository', () => {
    assert.deepEqual(cli(['compliance']), {
      code: EXIT.ok,
      stdout: 'Compliance check passed: 15 rules, no violation.\n',
      stderr: '',
    });
    const json = JSON.parse(cli(['compliance', '--json']).stdout) as { passed: boolean; rules: string[]; violations: unknown[] };
    assert.equal(json.passed, true);
    assert.equal(json.rules.length, 15);
    assert.deepEqual(json.violations, []);
  });

  it('exits with 1 and lists the violations on a folder that is no Sneaky Pete repository', () => {
    const empty = join(folder, 'not-a-repository');
    mkdirSync(empty);
    const { code, stdout } = cli(['compliance', empty]);
    assert.equal(code, EXIT.findings);
    assert.ok(stdout.startsWith('Compliance check failed: '));
    assert.ok(stdout.includes('documents.required  README.md'));
    const json = cli(['compliance', empty, '--json']);
    assert.equal(json.code, EXIT.findings);
    const parsed = JSON.parse(json.stdout) as { passed: boolean; violations: { rule: string; file: string }[] };
    assert.equal(json.stdout, canonicalize(parsed));
    assert.equal(parsed.passed, false);
    assert.ok(parsed.violations.some((violation) => violation.rule === 'catalog.shape'));
  });
});

describe('the command line: repeated flags', () => {
  it('rejects a repeated single-value flag instead of silently keeping the last value', () => {
    const result = cli(['catalog', 'list', '--json', '--json'], ROOT);
    assert.equal(result.code, EXIT.usage);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /--json was given more than once/);
  });
});

// The command line of section 10 of the specification. `runCli` takes its arguments and its
// output as inputs, so the tests can call it without starting a process.

import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { CALIBRATION_SEEDS, countRecallMatrix } from '../bench/recall.js';
import { TWIN_ENTRIES, generateTwin } from '../bench/twins.js';
import { builtCatalogIds } from '../checks/registry.js';
import { checkCompliance } from '../compliance/rules.js';
import { ContentError, loadCatalog, loadRecallMatrix, readEngineVersion } from '../content/load.js';
import { canonicalize, toPrettyJson } from '../core/canonical.js';
import { FAMILY_TITLES, catalogDigest } from '../core/catalog.js';
import type { Catalog, CatalogEntry, CatalogId, Lane, RunReport } from '../core/types.js';
import { normalizeNow, readSystemClock } from '../gate/clock.js';
import { privateKeyFromSeed, signEd25519 } from '../gate/ed25519.js';
import { STOP_FILE, stopFilePresent } from '../gate/killswitch.js';
import { DirectoryRepositoryView } from '../repo/directory-view.js';
import { readHeadCommit } from '../repo/git.js';
import { verifyHypothesis } from '../report/hypothesis.js';
import { verifyReport } from '../report/ledger.js';
import { renderPlain } from '../report/plain.js';
import { StaleContentError, scanLaneZero } from '../report/scan.js';
import { signReport } from '../report/signing.js';

export interface CliIo {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  /** The folder that relative paths are resolved against. */
  cwd: string;
  /** The folder that holds the catalog and the recall matrix. Left out: the engine's own. */
  contentRoot?: string;
}

export const EXIT = { ok: 0, findings: 1, usage: 2, refused: 3, internal: 4 } as const;

/** The commands that exist in this version. */
export const COMMANDS: readonly string[] = [
  'catalog list',
  'catalog show',
  'scan',
  'bench generate',
  'bench run',
  'compliance',
  'report verify',
  'verify-hypothesis',
];

const USAGE = `sneaky-pete <command> [flags]

Commands
  catalog list             List the 50 catalog entries
  catalog show <id>        Show one entry, such as SP-16
  scan [path]              Read a repository and report what the built checks find (lane 0)
  bench generate           Write one twin pair, a flawed app and its fixed copy, to a folder
  bench run                Count the recall matrix on the twin pairs
  compliance [path]        Check a Sneaky Pete repository against its own rules
  report verify <file>     Check a report's evidence chain and its signature
  verify-hypothesis <path> Run one lane 0 check for --entry and --subject

Flags
  --json                   Write canonical JSON to standard output and nothing else
  --lane <n>               scan: the lane to run. Only lane 0 runs in this version
  --seed <n>               scan: the seed to record (default 0). bench generate: the twin's seed
  --now <time>             scan: the time to record, such as 2026-12-19T10:00:00Z
  --entry <id>             bench generate: the catalog entry. verify-hypothesis: the entry
  --subject <text>         verify-hypothesis: the subject, such as a detector's subject
  --out <path>             bench generate: the folder. bench run: the file for the matrix
  --signing-key <file>     scan: sign the report with the Ed25519 seed in this file
  --key <base64url>        report verify: the signer's public key for a signed report
  --help, --version

Exit codes
  0  completed, with no proven or probable finding
  1  completed, with at least one such finding (scan) or a violation (compliance)
  2  usage or input error
  3  refused: by the kill switch, an unbuilt lane or content that does not fit
  4  internal error
`;

class UsageError extends Error {}
class RefusedError extends Error {}

const OPTIONS = {
  json: { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean' },
  lane: { type: 'string', multiple: true },
  seed: { type: 'string' },
  now: { type: 'string' },
  entry: { type: 'string' },
  subject: { type: 'string' },
  out: { type: 'string' },
  'signing-key': { type: 'string' },
  key: { type: 'string' },
} as const;

interface Flags {
  json?: boolean | undefined;
  help?: boolean | undefined;
  version?: boolean | undefined;
  lane?: string[] | undefined;
  seed?: string | undefined;
  now?: string | undefined;
  entry?: string | undefined;
  subject?: string | undefined;
  out?: string | undefined;
  'signing-key'?: string | undefined;
  key?: string | undefined;
}

function onlyFlags(flags: Flags, command: string, allowed: readonly (keyof Flags)[]): void {
  for (const name of Object.keys(flags) as (keyof Flags)[]) {
    if (flags[name] !== undefined && !allowed.includes(name)) {
      throw new UsageError(`"${command}" has no --${name} flag.`);
    }
  }
}

function noMoreArguments(rest: readonly string[], command: string, max: number): void {
  if (rest.length > max) throw new UsageError(`"${command}" got an argument it does not take: ${rest[max] ?? ''}`);
}

function wholeNumber(text: string, name: string, min: number): number {
  const value = Number(text);
  if (!/^\d{1,15}$/.test(text) || !Number.isSafeInteger(value) || value < min) {
    throw new UsageError(`--${name} must be a whole number from ${String(min)}.`);
  }
  return value;
}

function directoryAt(io: CliIo, path: string | undefined): string {
  const root = resolve(io.cwd, path ?? '.');
  const stat = statSync(root, { throwIfNoEntry: false });
  if (stat === undefined || !stat.isDirectory()) throw new UsageError(`Not a folder: ${root}`);
  return root;
}

function readRepository(root: string): DirectoryRepositoryView {
  try {
    return new DirectoryRepositoryView(root);
  } catch (error) {
    throw new UsageError(`The folder cannot be read: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function pad(text: string, width: number): string {
  return text.length >= width ? text : text + ' '.repeat(width - text.length);
}

// ---- catalog ----

function catalogList(io: CliIo, flags: Flags, rest: readonly string[]): number {
  onlyFlags(flags, 'catalog list', ['json']);
  noMoreArguments(rest, 'catalog list', 0);
  const catalog = loadCatalog(io.contentRoot);
  if (flags.json === true) {
    io.stdout(canonicalize(catalog.entries));
    return EXIT.ok;
  }
  const built = catalog.entries.filter((entry) => entry.status !== 'not built').length;
  const lines = [
    `Catalog ${catalog.catalogVersion}, digest ${catalogDigest(catalog)}`,
    `${String(built)} of ${String(catalog.entries.length)} entries have a built check.`,
    '',
    `${pad('ID', 7)}${pad('Family', 8)}${pad('Lanes', 9)}${pad('Grade', 7)}${pad('Status', 12)}Title`,
  ];
  for (const entry of catalog.entries) {
    const lanes = entry.lanes.map((profile) => String(profile.lane)).join(', ');
    lines.push(
      `${pad(entry.id, 7)}${pad(entry.family, 8)}${pad(lanes, 9)}${pad(entry.evidence, 7)}${pad(entry.status, 12)}${entry.title}`,
    );
  }
  io.stdout(`${lines.join('\n')}\n`);
  return EXIT.ok;
}

function describeEntry(entry: CatalogEntry): string {
  const lines = [
    `${entry.id}  ${entry.title}`,
    '',
    `Family:      ${entry.family}. ${FAMILY_TITLES[entry.family]}`,
    `Status:      ${entry.status}`,
    `Evidence:    grade ${entry.evidence}`,
    `Mapping:     ${entry.cwe.join(', ')}, OWASP Top 10:2025 ${entry.owaspTop10_2025} (${entry.mappingStatus})`,
    `References:  ${entry.references.length === 0 ? 'none' : entry.references.join(', ')}`,
    `Proofs:      ${entry.proofTypes.length === 0 ? 'none; a finding can be probable, never proven' : entry.proofTypes.join(', ')}`,
    '',
    'Lanes:',
  ];
  for (const profile of entry.lanes) {
    lines.push(
      `  ${String(profile.lane)}  ${profile.impact}, at most ${String(profile.maxRequestsPerSubject)} requests per subject`,
    );
  }
  lines.push('', 'Why the usual rules miss it:', `  ${entry.whyRulesMissIt}`);
  return `${lines.join('\n')}\n`;
}

function catalogShow(io: CliIo, flags: Flags, rest: readonly string[]): number {
  onlyFlags(flags, 'catalog show', ['json']);
  noMoreArguments(rest, 'catalog show', 1);
  const id = rest[0];
  if (id === undefined) throw new UsageError('"catalog show" needs an identifier, such as SP-16.');
  const entry = loadCatalog(io.contentRoot).entries.find((candidate) => candidate.id === id.toUpperCase());
  if (entry === undefined) throw new UsageError(`No catalog entry is called ${id}. They run from SP-01 to SP-50.`);
  io.stdout(flags.json === true ? canonicalize(entry) : describeEntry(entry));
  return EXIT.ok;
}

// ---- scan ----

function lanesOf(flags: Flags): Lane[] {
  const lanes: Lane[] = [];
  for (const text of flags.lane ?? ['0']) {
    if (text !== '0' && text !== '1' && text !== '2') throw new UsageError('--lane must be 0, 1 or 2.');
    const lane = Number(text) as Lane;
    if (!lanes.includes(lane)) lanes.push(lane);
  }
  return lanes.sort((a, b) => a - b);
}

function readSigningKey(io: CliIo, path: string): ReturnType<typeof privateKeyFromSeed> {
  let text: string;
  try {
    text = readFileSync(resolve(io.cwd, path), 'utf8').trim();
  } catch {
    throw new UsageError(`The signing key file cannot be read: ${path}`);
  }
  const seed = /^[0-9a-fA-F]{64}$/.test(text) ? Buffer.from(text, 'hex') : Buffer.from(text, 'base64url');
  try {
    return privateKeyFromSeed(seed);
  } catch {
    throw new UsageError('--signing-key must name a file that holds a 32-byte Ed25519 seed, in hex or base64url.');
  }
}

function scan(io: CliIo, flags: Flags, rest: readonly string[]): number {
  onlyFlags(flags, 'scan', ['json', 'lane', 'seed', 'now', 'signing-key']);
  noMoreArguments(rest, 'scan', 1);
  const lanes = lanesOf(flags);
  const seed = flags.seed === undefined ? 0 : wholeNumber(flags.seed, 'seed', 0);
  let now: string;
  if (flags.now === undefined) {
    now = readSystemClock();
  } else {
    const normalized = normalizeNow(flags.now);
    if (normalized === null) {
      throw new UsageError('--now must be a full date and time with a zone, such as 2026-12-19T10:00:00Z.');
    }
    now = normalized;
  }
  const root = directoryAt(io, rest[0]);

  // The gate. In this version it is the kill switch and nothing else (section 5.2).
  if (stopFilePresent(root)) {
    throw new RefusedError(
      `The stop file ${STOP_FILE} exists in this repository. No run starts while it is there. Remove the file to resume.`,
    );
  }
  const unbuilt = lanes.find((lane) => lane !== 0);
  if (unbuilt !== undefined) {
    throw new RefusedError(`Lane ${String(unbuilt)} is not built. Only lane 0 runs in this version.`);
  }

  const catalog = loadCatalog(io.contentRoot);
  const recall = loadRecallMatrix(io.contentRoot);
  let report = scanLaneZero({
    reader: readRepository(root),
    catalog,
    recall,
    seed,
    now,
    repositoryCommit: readHeadCommit(root),
    trigger: { kind: 'manual', source: 'cli', environment: null },
    gateSteps: ['kill-switch'],
    onProgress: (line) => {
      io.stderr(`${line}\n`);
    },
  });
  if (flags['signing-key'] !== undefined) {
    const key = readSigningKey(io, flags['signing-key']);
    report = signReport(report, (message) => signEd25519(message, key));
  }
  io.stdout(flags.json === true ? canonicalize(report) : renderPlain(report, catalog));
  return report.summary.proven + report.summary.probable > 0 ? EXIT.findings : EXIT.ok;
}

// ---- bench ----

function twinEntry(text: string | undefined): CatalogId {
  const id = (text ?? '').toUpperCase() as CatalogId;
  if (!TWIN_ENTRIES.includes(id)) {
    throw new UsageError(`--entry must be one of ${TWIN_ENTRIES.join(', ')}. No other entry has twins yet.`);
  }
  return id;
}

function writeTree(folder: string, files: ReadonlyMap<string, string>): void {
  for (const [file, content] of files) {
    const parts = file.split('/');
    if (parts.some((part) => part === '' || part === '.' || part === '..')) {
      throw new Error(`The generator produced a path that is not plain: ${file}`);
    }
    const target = join(folder, ...parts);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content, 'utf8');
  }
}

function benchGenerate(io: CliIo, flags: Flags, rest: readonly string[]): number {
  onlyFlags(flags, 'bench generate', ['json', 'entry', 'seed', 'out']);
  noMoreArguments(rest, 'bench generate', 0);
  const entry = twinEntry(flags.entry);
  if (flags.seed === undefined) throw new UsageError('"bench generate" needs --seed, a whole number from 1.');
  const seed = wholeNumber(flags.seed, 'seed', 1);
  if (flags.out === undefined) throw new UsageError('"bench generate" needs --out, a new or empty folder.');
  const out = resolve(io.cwd, flags.out);
  const stat = statSync(out, { throwIfNoEntry: false });
  if (stat !== undefined && (!stat.isDirectory() || readdirSync(out).length > 0)) {
    throw new UsageError(`--out must be a new or empty folder: ${out}`);
  }
  const pair = generateTwin(entry, seed);
  writeTree(join(out, 'vulnerable'), pair.vulnerable);
  writeTree(join(out, 'fixed'), pair.fixed);
  writeFileSync(join(out, 'manifest.json'), toPrettyJson(pair.manifest), 'utf8');
  if (flags.json === true) {
    io.stdout(canonicalize(pair.manifest));
    return EXIT.ok;
  }
  const { manifest } = pair;
  io.stdout(
    [
      `Wrote the twin pair of ${manifest.catalogId}, seed ${String(manifest.seed)}, to ${out}`,
      `  vulnerable/   ${String(pair.vulnerable.size)} files, with one seeded flaw`,
      `  fixed/        the same app without it`,
      `  manifest.json`,
      '',
      `Variant:      ${manifest.variant}`,
      `Seeded flaw:  ${manifest.location.file}:${String(manifest.location.startLine)}`,
      `Subject:      ${manifest.subject}`,
      `Files that differ: ${manifest.files.join(', ')}`,
      '',
    ].join('\n'),
  );
  return EXIT.ok;
}

function benchRun(io: CliIo, flags: Flags, rest: readonly string[]): number {
  onlyFlags(flags, 'bench run', ['json', 'out']);
  noMoreArguments(rest, 'bench run', 0);
  const catalog: Catalog = loadCatalog(io.contentRoot);
  const pairs = CALIBRATION_SEEDS.to - CALIBRATION_SEEDS.from + 1;
  io.stderr(
    `Checking ${String(pairs)} twin pairs for each of ${String(builtCatalogIds().length)} entries · lane 0 · read-only\n`,
  );
  const matrix = countRecallMatrix(catalog);
  if (flags.out !== undefined) {
    const target = resolve(io.cwd, flags.out);
    const stat = statSync(target, { throwIfNoEntry: false });
    if (stat !== undefined && stat.isDirectory()) {
      throw new UsageError(`--out must name a file, not a directory: ${target}`);
    }
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, toPrettyJson(matrix), 'utf8');
  }
  if (flags.json === true) {
    io.stdout(canonicalize(matrix));
    return EXIT.ok;
  }
  const lines = [
    `Recall matrix for catalog ${matrix.catalogVersion}, calibration seeds ${String(matrix.seeds.from)} to ${String(matrix.seeds.to)}`,
    '',
    `${pad('Entry', 7)}${pad('Lane', 6)}${pad('Found', 9)}${pad('Recall', 10)}${pad('95% interval', 22)}${pad('On fixed', 10)}${pad('FP rate', 10)}Ratio`,
  ];
  for (const row of matrix.rows) {
    lines.push(
      pad(row.catalogId, 7) +
        pad(String(row.lane), 6) +
        pad(`${String(row.found)}/${String(row.seeded)}`, 9) +
        pad(row.recall.toFixed(6), 10) +
        pad(`${row.recallInterval[0].toFixed(6)} to ${row.recallInterval[1].toFixed(6)}`, 22) +
        pad(`${String(row.findingsOnFixed)}/${String(row.fixedTwins)}`, 10) +
        pad(row.falsePositiveRate.toFixed(6), 10) +
        String(row.likelihoodRatio),
    );
  }
  lines.push(
    '',
    'Found: twins where the check reported the seeded flaw and nothing else.',
    'On fixed: fixed twins where the check reported anything.',
    'The twins are synthetic, so recall here is an upper bound for recall on real code.',
  );
  if (flags.out !== undefined) lines.push('', `Written to ${resolve(io.cwd, flags.out)}`);
  io.stdout(`${lines.join('\n')}\n`);
  return EXIT.ok;
}

// ---- compliance ----

function compliance(io: CliIo, flags: Flags, rest: readonly string[]): number {
  onlyFlags(flags, 'compliance', ['json']);
  noMoreArguments(rest, 'compliance', 1);
  const root = directoryAt(io, rest[0]);
  const result = checkCompliance(readRepository(root), {
    builtCatalogIds: builtCatalogIds(),
    commands: COMMANDS,
  });
  const passed = result.violations.length === 0;
  if (flags.json === true) {
    io.stdout(canonicalize({ passed, rules: result.rules, violations: result.violations, notes: result.notes }));
    return passed ? EXIT.ok : EXIT.findings;
  }
  if (passed) {
    let output = `Compliance check passed: ${String(result.rules.length)} rules, no violation.\n`;
    if (result.notes.length > 0) output += `${result.notes.map((note) => `  Note: ${note}`).join('\n')}\n`;
    io.stdout(output);
    return EXIT.ok;
  }
  const lines = [
    `Compliance check failed: ${String(result.violations.length)} ${result.violations.length === 1 ? 'violation' : 'violations'}.`,
    '',
  ];
  for (const violation of result.violations) {
    lines.push(`  ${violation.rule}  ${violation.file}`, `    ${violation.message}`);
  }
  if (result.notes.length > 0) lines.push('', ...result.notes.map((note) => `  Note: ${note}`));
  io.stdout(`${lines.join('\n')}\n`);
  return EXIT.findings;
}

// ---- report ----

function reportVerify(io: CliIo, flags: Flags, rest: readonly string[]): number {
  onlyFlags(flags, 'report verify', ['json', 'key']);
  noMoreArguments(rest, 'report verify', 1);
  const path = rest[0];
  if (path === undefined) throw new UsageError('"report verify" needs the path to a report.');
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(resolve(io.cwd, path), 'utf8')) as unknown;
  } catch {
    throw new UsageError(`The report cannot be read: ${path}`);
  }
  const candidate = parsed as Partial<RunReport> | null;
  if (candidate === null || typeof candidate !== 'object' || !Array.isArray(candidate.evidence)) {
    throw new UsageError(`The file is not a Sneaky Pete report: ${path}`);
  }
  const report = candidate as RunReport;
  let problems: string[];
  try {
    problems = verifyReport(report, flags.key === undefined ? {} : { publicKey: flags.key });
  } catch {
    throw new UsageError(`The report is malformed: ${path}`);
  }
  if (problems.length === 0) {
    io.stdout(flags.json === true ? canonicalize({ valid: true }) : 'Valid.\n');
    return EXIT.ok;
  }
  if (flags.json === true) {
    io.stdout(canonicalize({ valid: false, problems }));
    return EXIT.findings;
  }
  io.stderr(`${problems[0] ?? 'The report is not valid.'}\n`);
  return EXIT.findings;
}

function verifyHypothesisCommand(io: CliIo, flags: Flags, rest: readonly string[]): number {
  onlyFlags(flags, 'verify-hypothesis', ['json', 'entry', 'lane', 'subject']);
  noMoreArguments(rest, 'verify-hypothesis', 1);
  const entryText = flags.entry;
  if (entryText === undefined) throw new UsageError('"verify-hypothesis" needs --entry.');
  const subject = flags.subject;
  if (subject === undefined) throw new UsageError('"verify-hypothesis" needs --subject.');
  const lanes = lanesOf(flags);
  const [lane] = lanes;
  if (lane === undefined || lanes.length !== 1) throw new UsageError('"verify-hypothesis" takes exactly one --lane.');
  const catalog = loadCatalog(io.contentRoot);
  const entry = catalog.entries.find((candidate) => candidate.id === entryText.toUpperCase());
  if (entry === undefined) throw new UsageError(`No catalog entry is called ${entryText}. They run from SP-01 to SP-50.`);
  const root = directoryAt(io, rest[0]);
  if (stopFilePresent(root)) {
    throw new RefusedError(`The stop file ${STOP_FILE} exists in this repository. No run starts while it is there.`);
  }
  const verdict = verifyHypothesis(
    { catalogId: entry.id, lane, subject, location: null },
    readRepository(root),
  );
  io.stdout(flags.json === true ? canonicalize(verdict) : `${verdict.verdict}: ${verdict.reason}\n`);
  if (verdict.verdict === 'proven') return EXIT.findings;
  if (verdict.verdict === 'refuted') return EXIT.ok;
  return EXIT.usage;
}

// ---- entry point ----

function dispatch(argv: readonly string[], io: CliIo): number {
  const parsed = parseArgs({ args: [...argv], options: OPTIONS, allowPositionals: true, strict: true, tokens: true });
  const seenFlags = new Set<string>();
  for (const token of parsed.tokens) {
    if (token.kind !== 'option' || token.name === 'lane') continue;
    if (seenFlags.has(token.name)) throw new UsageError(`--${token.name} was given more than once.`);
    seenFlags.add(token.name);
  }
  const flags: Flags = parsed.values;
  const positionals = parsed.positionals;
  if (flags.help === true) {
    io.stdout(USAGE);
    return EXIT.ok;
  }
  if (flags.version === true) {
    io.stdout(`sneaky-pete ${readEngineVersion()}\n`);
    return EXIT.ok;
  }
  const [command, second, ...rest] = positionals;
  const afterCommand = positionals.slice(1);
  switch (command) {
    case undefined:
      throw new UsageError('No command given.');
    case 'catalog':
      if (second === 'list') return catalogList(io, flags, rest);
      if (second === 'show') return catalogShow(io, flags, rest);
      throw new UsageError('"catalog" needs "list" or "show".');
    case 'scan':
      return scan(io, flags, afterCommand);
    case 'bench':
      if (second === 'generate') return benchGenerate(io, flags, rest);
      if (second === 'run') return benchRun(io, flags, rest);
      throw new UsageError('"bench" needs "generate" or "run".');
    case 'compliance':
      return compliance(io, flags, afterCommand);
    case 'report':
      if (second === 'verify') return reportVerify(io, flags, rest);
      throw new UsageError('"report" needs "verify".');
    case 'verify-hypothesis':
      return verifyHypothesisCommand(io, flags, afterCommand);
    default:
      throw new UsageError(`Unknown command: ${command}`);
  }
}

/** Runs one command and returns its exit code. Nothing is thrown. */
export function runCli(argv: readonly string[], io: CliIo): number {
  try {
    return dispatch(argv, io);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (error instanceof UsageError) {
      io.stderr(`${message}\nRun "sneaky-pete --help" for the commands and flags.\n`);
      return EXIT.usage;
    }
    if (error instanceof Error && String((error as { code?: unknown }).code).startsWith('ERR_PARSE_ARGS')) {
      io.stderr(`${message}\nRun "sneaky-pete --help" for the commands and flags.\n`);
      return EXIT.usage;
    }
    if (error instanceof RefusedError) {
      io.stderr(`Refused. ${message}\n`);
      return EXIT.refused;
    }
    if (error instanceof ContentError || error instanceof StaleContentError) {
      // Stale or missing content means no run (fail closed).
      io.stderr(`Refused. The content that ships with the engine does not fit: ${message}\n`);
      return EXIT.refused;
    }
    io.stderr(`Internal error: ${message}\n`);
    return EXIT.internal;
  }
}

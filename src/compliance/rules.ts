// The compliance check of section 11 of the specification: a static check of the repository
// itself. Every rule reads through a `RepositoryView`, so the same rules run on the folder on
// disk and on a changed copy held in memory.
//
// The patterns below are written so that this file's own text does not match them.

import { findPrivateKeyBlocks, findProviderKeys } from '../checks/sp16.js';
import { CATALOG_SIZE, catalogIdAt, familyAt, validateCatalog } from '../core/catalog.js';
import { validateRecallMatrix } from '../core/recall-matrix.js';
import { SYNTHETIC_VALUE_MARKER, compareCodeUnits, lineOfIndex, splitLines, stripComment } from '../core/text.js';
import type { Catalog, CatalogId, RecallMatrix, RepositoryView } from '../core/types.js';

export interface Violation {
  rule: string;
  file: string;
  message: string;
}

export interface ComplianceContext {
  /** The catalog entries that have a check registered in this engine. */
  builtCatalogIds: readonly CatalogId[];
  /** The commands this engine's command line has, such as "catalog list". */
  commands: readonly string[];
}

export interface ComplianceResult {
  rules: string[];
  violations: Violation[];
  /** Things the check could not inspect for a stated reason. */
  notes: string[];
}

export const SPEC = 'specs/sneaky-pete-spec.md';
export const REQUIRED_DOCUMENTS: readonly string[] = [
  'README.md',
  'VISION.md',
  'VERIFICATION.md',
  'CONTINUE.md',
  SPEC,
];
export const CATALOG = 'catalog/sneaky-pete-50.json';
export const RECALL_MATRIX = 'bench/recall-matrix.json';
export const ACCEPTANCE_BARS = 23;
export const STATUS_WORDS: readonly string[] = ['checked', 'not built', 'not run'];

export const RULES: readonly string[] = [
  'catalog.shape',
  'catalog.vision',
  'catalog.status',
  'code.dependencies',
  'code.network',
  'code.determinism',
  'code.check-isolation',
  'code.secrets',
  'documents.required',
  'documents.statuses',
  'documents.rule-rows',
  'documents.bars',
  'documents.sources',
  'documents.references',
  'documents.wording',
];

type Report = (rule: string, file: string, message: string) => void;

interface Files {
  has(file: string): boolean;
  read(file: string): string | null;
  list(glob: string): string[];
}

function filesOf(view: RepositoryView): Files {
  const all = new Set(view.list('**'));
  return {
    has: (file) => all.has(file),
    read: (file) => (all.has(file) ? view.read(file) : null),
    list: (glob) => view.list(glob),
  };
}

function parseJson(text: string | null): unknown {
  if (text === null) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The cells of one table row, without the outer bars. */
function cellsOf(line: string): string[] | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|') || !trimmed.endsWith('|')) return null;
  return trimmed
    .slice(1, -1)
    .split('|')
    .map((cell) => cell.trim());
}

function unticked(cell: string): string {
  return cell.startsWith('`') && cell.endsWith('`') && cell.length >= 2 ? cell.slice(1, -1) : cell;
}

// ---- The catalog ----

function loadCatalogFrom(files: Files, report: Report): Catalog | null {
  const text = files.read(CATALOG);
  if (text === null) {
    report('catalog.shape', CATALOG, 'The catalog file is missing.');
    return null;
  }
  const value = parseJson(text);
  if (value === undefined) {
    report('catalog.shape', CATALOG, 'The catalog file is not valid JSON.');
    return null;
  }
  const errors = validateCatalog(value);
  for (const error of errors) report('catalog.shape', CATALOG, error);
  return errors.length === 0 ? (value as Catalog) : null;
}

interface VisionRow {
  id: string;
  family: string;
  title: string;
  lanes: string;
  evidence: string;
  cwe: string;
  owasp: string;
}

function visionRows(vision: string): VisionRow[] {
  const rows: VisionRow[] = [];
  let family = '';
  for (const line of splitLines(vision)) {
    const heading = /^### ([A-J])\. /.exec(line);
    if (heading?.[1] !== undefined) family = heading[1];
    if (/^## /.test(line)) family = '';
    const cells = cellsOf(line);
    if (cells === null || cells.length !== 6) continue;
    const id = unticked(cells[0] ?? '');
    if (!/^SP-\d{2}$/.test(id)) continue;
    rows.push({
      id,
      family,
      title: cells[1] ?? '',
      lanes: (cells[2] ?? '').replace(/\s+/g, ''),
      evidence: cells[3] ?? '',
      cwe: (cells[4] ?? '').replace(/\s+/g, ''),
      owasp: cells[5] ?? '',
    });
  }
  return rows;
}

function catalogAgainstVision(files: Files, catalog: Catalog | null, report: Report): void {
  const vision = files.read('VISION.md');
  if (vision === null || catalog === null) return;
  const rows = visionRows(vision);
  if (rows.length !== CATALOG_SIZE) {
    report('catalog.vision', 'VISION.md', `The vision lists ${String(rows.length)} catalog entries, not ${String(CATALOG_SIZE)}.`);
  }
  rows.slice(0, CATALOG_SIZE).forEach((row, index) => {
    const expectedId = catalogIdAt(index);
    if (row.id !== expectedId) {
      report('catalog.vision', 'VISION.md', `Position ${String(index + 1)} of the vision holds ${row.id}, not ${expectedId}.`);
      return;
    }
    if (row.family !== familyAt(index)) {
      report('catalog.vision', 'VISION.md', `${row.id} sits under family ${row.family === '' ? '(none)' : row.family}, not ${familyAt(index)}.`);
    }
    const entry = catalog.entries[index];
    if (entry === undefined) return;
    const differences: string[] = [];
    if (entry.title !== row.title) differences.push('title');
    if (entry.lanes.map((profile) => String(profile.lane)).join(',') !== row.lanes) differences.push('lanes');
    if (entry.evidence !== row.evidence) differences.push('evidence grade');
    if (entry.cwe.join(',') !== row.cwe) differences.push('CWE');
    if (entry.owaspTop10_2025 !== row.owasp) differences.push('OWASP category');
    if (differences.length > 0) {
      report('catalog.vision', CATALOG, `${row.id}: the catalog and the vision disagree on ${differences.join(', ')}.`);
    }
  });
}

function catalogStatus(files: Files, catalog: Catalog | null, context: ComplianceContext, report: Report): void {
  if (catalog === null) return;
  const registered = new Set<string>(context.builtCatalogIds);
  const known = new Set<string>(catalog.entries.map((entry) => entry.id));
  for (const id of context.builtCatalogIds) {
    if (!known.has(id)) report('catalog.status', CATALOG, `A check is registered for ${id}, which is not in the catalog.`);
  }
  for (const entry of catalog.entries) {
    const says = entry.status !== 'not built';
    if (says && !registered.has(entry.id)) {
      report('catalog.status', CATALOG, `${entry.id} has the status "${entry.status}" and no registered check.`);
    }
    if (!says && registered.has(entry.id)) {
      report('catalog.status', CATALOG, `${entry.id} has a registered check and the status "not built".`);
    }
  }
  const text = files.read(RECALL_MATRIX);
  if (text === null) {
    if (registered.size > 0) report('catalog.status', RECALL_MATRIX, 'The recall matrix is missing.');
    return;
  }
  const value = parseJson(text);
  const errors = value === undefined ? ['The recall matrix is not valid JSON.'] : validateRecallMatrix(value);
  for (const error of errors) report('catalog.status', RECALL_MATRIX, error);
  if (errors.length > 0) return;
  const matrix = value as RecallMatrix;
  if (matrix.catalogVersion !== catalog.catalogVersion) {
    report(
      'catalog.status',
      RECALL_MATRIX,
      `The recall matrix was counted for catalog ${matrix.catalogVersion}, and the catalog is ${catalog.catalogVersion}.`,
    );
  }
  for (const id of context.builtCatalogIds) {
    if (!matrix.rows.some((row) => row.catalogId === id)) {
      report('catalog.status', RECALL_MATRIX, `${id} has a registered check and no row in the recall matrix.`);
    }
  }
  for (const row of matrix.rows) {
    if (!registered.has(row.catalogId)) {
      report('catalog.status', RECALL_MATRIX, `The recall matrix has a row for ${row.catalogId}, which has no registered check.`);
    }
  }
}

// ---- The code ----

const IMPORT_FROM = /^[ \t]*(?:import|export)\b[^'"`;]*?\bfrom\s*(['"])([^'"\n]+)\1/gm;
const IMPORT_BARE = /^[ \t]*import\s*(['"])([^'"\n]+)\1/gm;
// A module loaded by a call. The name is read from what follows the opening bracket.
const LOAD_CALL = /(?<![\w.$])(?:import|require|process\s*\.\s*getBuiltinModule)\s*\(/g;
const FIXED_NAME = /^\s*(?:'([^'\n]+)'|"([^"\n]+)"|`([^`$\n]+)`)\s*[,)]/;

/** Blank slash comments without moving any index, so import regexes can see through them. */
function withoutLineComments(content: string): string {
  return content
    .split('\n')
    .map((line) => {
      const kept = stripComment(line, 'slash');
      return kept + ' '.repeat(line.length - kept.length);
    })
    .join('\n');
}

function loadCalls(content: string): { specifier: string | null; line: number }[] {
  const calls: { specifier: string | null; line: number }[] = [];
  const code = withoutLineComments(content);
  for (const match of code.matchAll(LOAD_CALL)) {
    const name = FIXED_NAME.exec(code.slice(match.index + match[0].length));
    calls.push({ specifier: name?.[1] ?? name?.[2] ?? name?.[3] ?? null, line: lineOfIndex(content, match.index) });
  }
  return calls;
}

/** The module names a source file imports, with the line of each import. */
export function importsOf(content: string): { specifier: string; line: number }[] {
  const found: { specifier: string; line: number }[] = [];
  const code = withoutLineComments(content);
  for (const pattern of [IMPORT_FROM, IMPORT_BARE]) {
    for (const match of code.matchAll(pattern)) {
      if (match[2] !== undefined) found.push({ specifier: match[2], line: lineOfIndex(content, match.index) });
    }
  }
  for (const { specifier, line } of loadCalls(content)) {
    if (specifier !== null) found.push({ specifier, line });
  }
  return found.sort((a, b) => a.line - b.line || compareCodeUnits(a.specifier, b.specifier));
}

/**
 * The lines that load a module by a name that is put together when the code runs. Such a name
 * cannot be read from the text, so it cannot be checked against the allow-list.
 */
export function computedImportLines(content: string): number[] {
  return loadCalls(content)
    .filter((loaded) => loaded.specifier === null)
    .map((loaded) => loaded.line);
}

const ALLOWED_DEV_DEPENDENCIES = new Set(['typescript', '@types/node']);
const DEPENDENCY_FIELDS = ['dependencies', 'optionalDependencies', 'peerDependencies', 'bundledDependencies', 'bundleDependencies'];

const NETWORK_MODULES = new Set([
  'node:http', 'node:https', 'node:http2', 'node:net', 'node:tls', 'node:dgram', 'node:dns',
  'node:dns/promises', 'node:inspector', 'node:inspector/promises',
]);
const PROCESS_MODULES = new Set([
  'node:child_process', 'node:worker_threads', 'node:cluster', 'node:process', 'node:vm',
]);
const FILE_SYSTEM_MODULES = new Set(['node:fs', 'node:fs/promises', 'node:os']);

interface LinePattern {
  pattern: RegExp;
  says: string;
}

const NETWORK_CALLS: readonly LinePattern[] = [
  { pattern: /(?<![\w.$])fetch\s*\(/, says: 'calls the request function of the runtime' },
  { pattern: /\b(?:globalThis|global|self|window)\s*\.\s*fetch\b/, says: 'reaches the request function of the runtime' },
  { pattern: /\[\s*(['"`])fetch\1\s*\]/, says: 'reaches the request function of the runtime' },
  { pattern: /\bnew\s+(?:WebSocket|XMLHttpRequest|EventSource)\b/, says: 'opens a connection' },
  { pattern: /\bsendBeaco[n]\s*\(/, says: 'sends a beacon' },
];
const RANDOMNESS: readonly LinePattern[] = [
  { pattern: /\bMath\s*\.\s*random\b/, says: 'uses unseeded randomness' },
  { pattern: /\brandom(?:Bytes|UUID|Int|Fill|FillSync)\b/, says: 'uses unseeded randomness' },
  { pattern: /\bgetRandomValue[s]\b/, says: 'uses unseeded randomness' },
];
const CLOCK: readonly LinePattern[] = [
  { pattern: /\bDate\s*\.\s*now\b/, says: 'reads the clock' },
  { pattern: /\bDate\s*\[\s*(['"`])now\1\s*\]\s*\(/, says: 'reads the clock' },
  { pattern: /\bnew\s+Date\s*\(\s*\)/, says: 'reads the clock' },
  { pattern: /\bnew\s+Date\b(?!\s*\()/, says: 'reads the clock' },
  { pattern: /(?<![\w.$])Date\s*\(\s*\)/, says: 'reads the clock' },
  { pattern: /\bperformance\s*\.\s*now\b/, says: 'reads the clock' },
  { pattern: /\bhrtim[e]\b/, says: 'reads the clock' },
];
const PROCESS_OBJECT = /(?<![\w.$])(?:globalThis\s*\.\s*)?process\s*[.[]/;

const CLOCK_MODULE = 'src/gate/clock.ts';

function matchLines(content: string, patterns: readonly LinePattern[], each: (line: number, says: string) => void): void {
  splitLines(content).forEach((text, index) => {
    for (const { pattern, says } of patterns) {
      if (pattern.test(text)) {
        each(index + 1, says);
        return;
      }
    }
  });
}

function isRelative(specifier: string): boolean {
  return specifier.startsWith('./') || specifier.startsWith('../');
}

/** The source file a relative import names, or null when it leaves the repository. */
export function resolveImport(from: string, specifier: string): string | null {
  const parts = from.split('/');
  parts.pop();
  for (const part of specifier.split('/')) {
    if (part === '.' || part === '') continue;
    if (part === '..') {
      if (parts.length === 0) return null;
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  return parts.join('/').replace(/\.js$/, '.ts');
}

function codeRules(files: Files, report: Report): void {
  const manifest = parseJson(files.read('package.json'));
  if (!isRecord(manifest)) {
    report('code.dependencies', 'package.json', 'The package file is missing or is not valid JSON.');
  } else {
    for (const field of DEPENDENCY_FIELDS) {
      const value = manifest[field];
      const names = Array.isArray(value) ? value.map(String) : isRecord(value) ? Object.keys(value) : [];
      for (const name of names) {
        report('code.dependencies', 'package.json', `"${field}" holds ${name}. The engine has no runtime dependency.`);
      }
    }
    const dev = manifest['devDependencies'];
    for (const name of isRecord(dev) ? Object.keys(dev) : []) {
      if (!ALLOWED_DEV_DEPENDENCIES.has(name)) {
        report('code.dependencies', 'package.json', `"devDependencies" holds ${name}, which is not on the allow-list.`);
      }
    }
  }

  const sources = files.list('src/**/*.ts');
  const tests = files.list('tests/**/*.ts');
  const imports = new Map<string, { specifier: string; line: number }[]>();
  for (const file of [...sources, ...tests]) {
    const content = files.read(file) ?? '';
    const found = importsOf(content);
    imports.set(file, found);
    for (const { specifier, line } of found) {
      if (!specifier.startsWith('node:') && !isRelative(specifier)) {
        report('code.dependencies', file, `Line ${String(line)} imports "${specifier}". Only built-in and relative modules are allowed.`);
      }
    }
    for (const line of computedImportLines(content)) {
      report('code.dependencies', file, `Line ${String(line)} loads a module by a name that is put together when the code runs. Only a fixed name can be checked.`);
    }
  }

  for (const file of sources) {
    const content = files.read(file) ?? '';
    for (const { specifier, line } of imports.get(file) ?? []) {
      if (NETWORK_MODULES.has(specifier)) {
        report('code.network', file, `Line ${String(line)} imports the network module "${specifier}".`);
      }
    }
    matchLines(content, NETWORK_CALLS, (line, says) => {
      report('code.network', file, `Line ${String(line)} ${says}.`);
    });
    matchLines(content, RANDOMNESS, (line, says) => {
      report('code.determinism', file, `Line ${String(line)} ${says}.`);
    });
    if (file !== CLOCK_MODULE) {
      matchLines(content, CLOCK, (line, says) => {
        report('code.determinism', file, `Line ${String(line)} ${says} outside ${CLOCK_MODULE}.`);
      });
    }
  }

  // A check, and every module it reaches through relative imports, stays inside the process.
  const isolated = sources.filter((file) => file.startsWith('src/checks/') || file.startsWith('src/graph/'));
  for (const root of isolated) {
    const reached = new Set<string>([root]);
    const queue = [root];
    while (queue.length > 0) {
      const file = queue.shift();
      if (file === undefined) break;
      const content = files.read(file);
      if (content === null) continue;
      const via = file === root ? '' : ` (reached from ${root})`;
      for (const { specifier, line } of imports.get(file) ?? importsOf(content)) {
        if (NETWORK_MODULES.has(specifier) || PROCESS_MODULES.has(specifier) || FILE_SYSTEM_MODULES.has(specifier)) {
          report('code.check-isolation', file, `Line ${String(line)} imports "${specifier}"${via}. A check may not.`);
        }
        if (!isRelative(specifier)) continue;
        const target = resolveImport(file, specifier);
        if (target !== null && !reached.has(target)) {
          reached.add(target);
          queue.push(target);
        }
      }
      splitLines(content).forEach((text, index) => {
        if (PROCESS_OBJECT.test(text)) {
          report('code.check-isolation', file, `Line ${String(index + 1)} uses the process object${via}. A check may not.`);
        }
      });
    }
  }

  for (const file of [...sources, ...tests]) {
    realSecrets(file, files.read(file) ?? '', report);
  }
}

function realSecrets(file: string, content: string, report: Report): void {
  for (const key of findProviderKeys(content)) {
    if (!key.value.includes(SYNTHETIC_VALUE_MARKER)) {
      report(
        'code.secrets',
        file,
        `Line ${String(lineOfIndex(content, key.index))} holds a value in the format of ${key.format.label} without the fixture marker.`,
      );
    }
  }
  for (const block of findPrivateKeyBlocks(content)) {
    if (!block.material.includes(SYNTHETIC_VALUE_MARKER)) {
      report(
        'code.secrets',
        file,
        `Line ${String(lineOfIndex(content, block.index))} holds a private key block without the fixture marker.`,
      );
    }
  }
}

// ---- The documents ----

function sectionBody(document: string, number: number): string[] {
  const lines = splitLines(document);
  const start = lines.findIndex((line) => line.startsWith(`## ${String(number)}. `));
  if (start < 0) return [];
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith('## '));
  return end < 0 ? rest : rest.slice(0, end);
}

function idsInRows(lines: readonly string[], pattern: RegExp): string[] {
  const ids: string[] = [];
  for (const line of lines) {
    const id = unticked(cellsOf(line)?.[0] ?? '');
    if (pattern.test(id)) ids.push(id);
  }
  return ids;
}

function sameList(found: readonly string[], expected: readonly string[]): boolean {
  return found.length === expected.length && found.every((id, index) => id === expected[index]);
}

function barId(index: number): string {
  return `SP-ACC-${String(index + 1).padStart(3, '0')}`;
}

function documentTables(files: Files, context: ComplianceContext, report: Report): void {
  const spec = files.read(SPEC);
  const register = files.read('VERIFICATION.md');
  const expectedBars = Array.from({ length: ACCEPTANCE_BARS }, (_, index) => barId(index));

  if (spec !== null) {
    const expectedRules = Array.from({ length: CATALOG_SIZE }, (_, index) => catalogIdAt(index));
    if (!sameList(idsInRows(sectionBody(spec, 3), /^SP-\d{2}$/), expectedRules)) {
      report('documents.rule-rows', SPEC, 'Section 3 does not hold one rule row for each of the 50 entries, in order.');
    }
    if (!sameList(idsInRows(sectionBody(spec, 12), /^SP-ACC-\d{3}$/), expectedBars)) {
      report('documents.bars', SPEC, `Section 12 does not hold the ${String(ACCEPTANCE_BARS)} acceptance bars, in order.`);
    }
  }
  if (register === null) return;
  const rows = splitLines(register)
    .map((line) => cellsOf(line))
    .filter((cells): cells is string[] => cells !== null && /^SP-ACC-\d{3}$/.test(unticked(cells[0] ?? '')));
  if (!sameList(rows.map((cells) => unticked(cells[0] ?? '')), expectedBars)) {
    report('documents.bars', 'VERIFICATION.md', `The register does not hold the ${String(ACCEPTANCE_BARS)} acceptance bars, in order.`);
  }

  const manifest = parseJson(files.read('package.json'));
  const scriptMap = isRecord(manifest) && isRecord(manifest['scripts']) ? manifest['scripts'] : {};
  const scripts = Object.keys(scriptMap);
  const runsTests = (name: string, seen: Set<string> = new Set()): boolean => {
    if (seen.has(name)) return false;
    seen.add(name);
    const value = scriptMap[name];
    if (typeof value !== 'string') return false;
    if (/\bnode\s+--test\b/.test(value)) return true;
    for (const match of value.matchAll(/\bnpm\s+run\s+([A-Za-z0-9:_-]+)/g)) {
      if (match[1] !== undefined && runsTests(match[1], seen)) return true;
    }
    return false;
  };
  const testText = files
    .list('tests/**/*.ts')
    .map((file) => files.read(file) ?? '')
    .join('\n');
  for (const cells of rows) {
    const id = unticked(cells[0] ?? '');
    const status = unticked(cells[cells.length - 1] ?? '');
    const command = cells[cells.length - 2] ?? '';
    if (!STATUS_WORDS.includes(status)) {
      report('documents.statuses', 'VERIFICATION.md', `${id} has the status "${status}". The register defines: ${STATUS_WORDS.join(', ')}.`);
      continue;
    }
    if (status !== 'checked') continue;
    const named = /`([^`]+)`/.exec(command)?.[1] ?? '';
    const script = /^npm run (\S+)$/.exec(named)?.[1];
    const cliCommand = /^sneaky-pete (.+)$/.exec(named)?.[1];
    const exists =
      (script !== undefined && scripts.includes(script)) ||
      (cliCommand !== undefined && context.commands.some((known) => cliCommand === known || cliCommand.startsWith(`${known} `)));
    if (!exists || /planned/i.test(command)) {
      report('documents.statuses', 'VERIFICATION.md', `${id} is "checked", and its command does not exist: ${command}`);
    } else if (script !== undefined && !runsTests(script)) {
      report('documents.statuses', 'VERIFICATION.md', `${id} is "checked", and its command does not run the tests: ${command}`);
    } else if (!testText.includes(id)) {
      report('documents.statuses', 'VERIFICATION.md', `${id} is "checked", but no test names it: ${command}`);
    }
  }
}

function sources(files: Files, catalog: Catalog | null, report: Report): void {
  const vision = files.read('VISION.md');
  if (vision === null) return;
  const listed: string[] = [];
  const cited = new Set<string>();
  for (const line of splitLines(vision)) {
    const first = cellsOf(line)?.[0] ?? '';
    if (/^S\d+$/.test(first)) listed.push(first);
    for (const match of line.matchAll(/\[(S\d+)\]/g)) {
      if (match[1] !== undefined) cited.add(match[1]);
    }
  }
  for (const id of [...cited].sort(compareCodeUnits)) {
    if (!listed.includes(id)) report('documents.sources', 'VISION.md', `${id} is cited and not listed in the sources table.`);
  }
  for (const id of new Set(listed)) {
    if (!cited.has(id)) report('documents.sources', 'VISION.md', `${id} is listed in the sources table and cited nowhere.`);
    if (listed.indexOf(id) !== listed.lastIndexOf(id)) {
      report('documents.sources', 'VISION.md', `${id} is listed more than once in the sources table.`);
    }
  }
  for (const entry of catalog?.entries ?? []) {
    for (const reference of entry.references) {
      if (!listed.includes(reference)) {
        report('documents.sources', CATALOG, `${entry.id} refers to ${reference}, which the vision does not list.`);
      }
    }
  }
}

const SECTION_REFERENCE =
  /\bsections?\s+(\d+(?:\.\d+)?(?:(?:\s*,\s*|\s+to\s+|\s+and\s+)\d+(?:\.\d+)?)*)/gi;
const LINK = /\[[^\]\n]*\]\(([^)\s]+)\)/g;

function headingNumbers(document: string, withSubsections: boolean): Set<string> {
  const numbers = new Set<string>();
  for (const line of splitLines(document)) {
    const section = /^## (\d+)\. /.exec(line)?.[1];
    if (section !== undefined) numbers.add(section);
    const subsection = withSubsections ? /^### (\d+\.\d+) /.exec(line)?.[1] : undefined;
    if (subsection !== undefined) numbers.add(subsection);
  }
  return numbers;
}

type Target = 'specification' | 'vision';

/** Which document a section reference points at: named after it, named before it, or its own. */
function targetOf(file: string, content: string, start: number, end: number): Target {
  const after = /^\s+of\s+the\s+(specification|vision)\b/i.exec(content.slice(end, end + 40))?.[1];
  if (after !== undefined) return after.toLowerCase() as Target;
  const before = content.slice(Math.max(0, start - 160), start);
  if (/sneaky-pete-spec\.md\)\s*,\s*$/i.test(before) || /\bspecification\s*,\s*$/i.test(before)) {
    return 'specification';
  }
  if (/VISION\.md\)\s*,\s*$/.test(before) || /\bvision\s*,\s*$/i.test(before)) return 'vision';
  return file === 'VISION.md' ? 'vision' : 'specification';
}

function resolveLink(from: string, target: string): string | null {
  const parts = from.split('/');
  parts.pop();
  for (const part of target.split('/')) {
    if (part === '.' || part === '') continue;
    if (part === '..') {
      if (parts.length === 0) return null;
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  return parts.join('/');
}

function references(files: Files, report: Report): void {
  const spec = files.read(SPEC);
  const vision = files.read('VISION.md');
  const known: Record<Target, Set<string> | null> = {
    specification: spec === null ? null : headingNumbers(spec, true),
    vision: vision === null ? null : headingNumbers(vision, false),
  };
  const all = files.list('**');
  for (const file of REQUIRED_DOCUMENTS) {
    const content = files.read(file);
    if (content === null) continue;
    for (const match of content.matchAll(SECTION_REFERENCE)) {
      const numbers = (match[1] ?? '').match(/\d+(?:\.\d+)?/g) ?? [];
      const target = targetOf(file, content, match.index, match.index + match[0].length);
      const headings = known[target];
      if (headings === null) continue;
      for (const number of numbers) {
        if (!headings.has(number)) {
          report(
            'documents.references',
            file,
            `Line ${String(lineOfIndex(content, match.index))} refers to section ${number} of the ${target}, which does not exist.`,
          );
        }
      }
    }
    if (file === SPEC && known.specification !== null) {
      for (const match of content.matchAll(/\(([1-9]\d*\.\d+)\)/g)) {
        if (match[1] !== undefined && !known.specification.has(match[1])) {
          report(
            'documents.references',
            file,
            `Line ${String(lineOfIndex(content, match.index))} refers to section ${match[1]}, which does not exist.`,
          );
        }
      }
    }
    for (const match of content.matchAll(LINK)) {
      const raw = match[1] ?? '';
      if (/^[a-z][a-z0-9+.-]*:/i.test(raw) || raw.startsWith('#')) continue;
      const path = resolveLink(file, raw.split('#')[0] ?? '');
      const exists = path !== null && (files.has(path) || all.some((other) => other.startsWith(`${path}/`)));
      if (!exists) {
        report(
          'documents.references',
          file,
          `Line ${String(lineOfIndex(content, match.index))} links to ${raw}, which does not exist.`,
        );
      }
    }
  }
}

const ELLIPSIS = '\u2026';
// Names the project used before it was called Sneaky Pete.
const STALE_NAMES: readonly RegExp[] = [/PNY-/, /pennyscan/i, /penny-spec/i, /penny-50/i, /penny\.(?:scope|token|report|jurisdiction)/i];

function wording(files: Files, report: Report): void {
  for (const file of REQUIRED_DOCUMENTS) {
    const content = files.read(file);
    if (content === null) continue;
    splitLines(content).forEach((line, index) => {
      if (line.includes(ELLIPSIS)) {
        report('documents.wording', file, `Line ${String(index + 1)} holds the single-character ellipsis.`);
      }
      const stale = STALE_NAMES.find((pattern) => pattern.test(line));
      if (stale !== undefined) {
        report('documents.wording', file, `Line ${String(index + 1)} uses a name the project no longer uses: ${stale.exec(line)?.[0] ?? ''}`);
      }
    });
  }
}

/** Runs every rule of section 11. An empty list of violations means the repository passes. */
export function checkCompliance(view: RepositoryView, context: ComplianceContext): ComplianceResult {
  const files = filesOf(view);
  const violations: Violation[] = [];
  const report: Report = (rule, file, message) => {
    violations.push({ rule, file, message });
  };

  for (const file of REQUIRED_DOCUMENTS) {
    if (!files.has(file)) report('documents.required', file, 'A required document is missing.');
  }
  const catalog = loadCatalogFrom(files, report);
  catalogAgainstVision(files, catalog, report);
  catalogStatus(files, catalog, context, report);
  codeRules(files, report);
  documentTables(files, context, report);
  sources(files, catalog, report);
  references(files, report);
  wording(files, report);

  violations.sort(
    (a, b) =>
      RULES.indexOf(a.rule) - RULES.indexOf(b.rule) ||
      compareCodeUnits(a.file, b.file) ||
      compareCodeUnits(a.message, b.message),
  );
  const notes: string[] = [];
  const skipped = view.skipped;
  if (skipped !== undefined && skipped.tooLarge > 0) {
    notes.push(
      `${String(skipped.tooLarge)} ${skipped.tooLarge === 1 ? 'file was' : 'files were'} over 2 MiB and skipped by the reader; compliance did not inspect ${skipped.tooLarge === 1 ? 'it' : 'them'}.`,
    );
  }
  return { rules: [...RULES], violations, notes };
}

// The compliance check of section 11, on this repository and on changed copies of it (SP-ACC-002).
//
// The check reads this file too. Everything it must refuse (a package import, a real-looking
// hostname, a key without the fixture marker) is therefore put together at run time, so that
// the text of this file holds none of it.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fixtureKey, fixtureKeyMaterial } from '../src/bench/secrets.js';
import { LANE_ZERO_CHECKS } from '../src/checks/registry.js';
import { findPrivateKeyBlocks, findProviderKeys } from '../src/checks/sp16.js';
import {
  CATALOG as CATALOG_FILE,
  RECALL_MATRIX as MATRIX_FILE,
  REQUIRED_DOCUMENTS,
  RULES,
  SPEC,
  checkCompliance,
  computedImportLines,
  importsOf,
  resolveImport,
} from '../src/compliance/rules.js';
import type { ComplianceContext, Violation } from '../src/compliance/rules.js';
import { toPrettyJson } from '../src/core/canonical.js';
import { Prng } from '../src/core/prng.js';
import { SYNTHETIC_VALUE_MARKER, compareCodeUnits } from '../src/core/text.js';
import type { Catalog, CatalogEntry, CatalogId, RecallMatrix } from '../src/core/types.js';
import { MemoryRepositoryView } from '../src/repo/memory-view.js';
import { COMMANDS } from '../src/surfaces/cli.js';
import { fileOf, replaceOnce, repositoryCopy } from './helpers.js';

const prng = new Prng('tests.compliance');

const CONTEXT: ComplianceContext = {
  builtCatalogIds: LANE_ZERO_CHECKS.map((check) => check.catalogId),
  commands: COMMANDS,
};

const REPOSITORY = repositoryCopy();

type Change = string | null | ((content: string) => string);

/** A copy of the repository with files changed (a function), added (a text) or removed (null). */
function changed(changes: Record<string, Change>): Map<string, string> {
  const copy = new Map(REPOSITORY);
  for (const [file, change] of Object.entries(changes)) {
    if (change === null) {
      if (!copy.delete(file)) throw new Error(`The copy holds no ${file}.`);
    } else if (typeof change === 'string') {
      if (copy.has(file)) throw new Error(`The copy already holds ${file}.`);
      copy.set(file, change);
    } else {
      copy.set(file, change(fileOf(copy, file)));
    }
  }
  return copy;
}

function check(files: ReadonlyMap<string, string>, context: ComplianceContext = CONTEXT): Violation[] {
  return checkCompliance(new MemoryRepositoryView(files), context).violations;
}

function withCatalog(change: (catalog: Catalog) => void): Map<string, string> {
  return changed({
    [CATALOG_FILE]: (content) => {
      const catalog = JSON.parse(content) as Catalog;
      change(catalog);
      return toPrettyJson(catalog);
    },
  });
}

function withMatrix(change: (matrix: RecallMatrix) => void): Map<string, string> {
  return changed({
    [MATRIX_FILE]: (content) => {
      const matrix = JSON.parse(content) as RecallMatrix;
      change(matrix);
      return toPrettyJson(matrix);
    },
  });
}

function entryOf(catalog: Catalog, id: string): CatalogEntry {
  const entry = catalog.entries.find((candidate) => candidate.id === id);
  if (entry === undefined) throw new Error(`The catalog holds no ${id}.`);
  return entry;
}

function text(...lines: string[]): string {
  return `${lines.join('\n')}\n`;
}

/** Adds lines at the end of a document. */
function append(...lines: string[]): (content: string) => string {
  return (content) => `${content}\n${lines.join('\n')}\n`;
}

/** Takes out the first table row that starts with this identifier. */
function withoutRow(id: string): (content: string) => string {
  return (content) => replaceOnce(content, new RegExp(`^\\| \`${id}\` \\|.*\\n`, 'm'), '');
}

/** Swaps two table rows that follow each other. */
function swapRows(first: string, second: string): (content: string) => string {
  return (content) =>
    replaceOnce(content, new RegExp(`^(\\| \`${first}\` \\|.*\\n)(\\| \`${second}\` \\|.*\\n)`, 'm'), '$2$1');
}

// ---- Text this file may not hold as written ----

const QUOTE = "'";
const PACKAGE = ['left', 'pad'].join('-');

function importFrom(specifier: string): string {
  return ['import value from ', QUOTE, specifier, QUOTE, ';'].join('');
}

function importBare(specifier: string): string {
  return ['import ', QUOTE, specifier, QUOTE, ';'].join('');
}

function exportFrom(specifier: string): string {
  return ['export { value } from ', QUOTE, specifier, QUOTE, ';'].join('');
}

function call(name: 'import' | 'require', specifier: string): string {
  return ['const loaded = ', name, '(', QUOTE, specifier, QUOTE, ');'].join('');
}

/** A call that loads a module by whatever follows the opening bracket. */
function load(name: 'import' | 'require', argument: string): string {
  return ['const loaded = ', name, '(', argument, ');'].join('');
}

const BARE_KEY = fixtureKey('code-host-token', prng).replace(SYNTHETIC_VALUE_MARKER, 'ABCDEFGHI');
const MARKED_KEY = fixtureKey('code-host-token', prng);
const KEY_HEADER = ['-----BEGIN', 'PRIVATE KEY-----'].join(' ');
const KEY_FOOTER = ['-----END', 'PRIVATE KEY-----'].join(' ');

function keyBlock(marked: boolean): string {
  const material = fixtureKeyMaterial(prng).map((line) => (marked ? line : line.replace(SYNTHETIC_VALUE_MARKER, 'ABCDEFGHI')));
  return [KEY_HEADER, ...material, KEY_FOOTER].join('\n');
}

// ---- The register row the status cases change ----

const BAR_ROW = 'adds none | Milestone 1 | `npm run verify` | `checked` |';

function bar(command: string, status: string): (content: string) => string {
  return (content) => replaceOnce(content, BAR_ROW, `adds none | Milestone 1 | ${command} | ${status} |`);
}

interface Case {
  name: string;
  /** The rule that must fire. */
  rule: string;
  /** The file the violation names. */
  file: string;
  /** What the violation says, in part. */
  says: string;
  /** Other rules the same change trips as well. */
  also?: readonly string[];
  files: () => Map<string, string>;
  context?: ComplianceContext;
}

const CASES: readonly Case[] = [
  // The catalog
  {
    name: 'the catalog file is gone',
    rule: 'catalog.shape',
    file: CATALOG_FILE,
    says: 'The catalog file is missing.',
    files: () => changed({ [CATALOG_FILE]: null }),
  },
  {
    name: 'the catalog file is not JSON',
    rule: 'catalog.shape',
    file: CATALOG_FILE,
    says: 'The catalog file is not valid JSON.',
    files: () => changed({ [CATALOG_FILE]: (content) => content.slice(0, -3) }),
  },
  {
    name: 'the catalog holds 49 entries',
    rule: 'catalog.shape',
    file: CATALOG_FILE,
    says: 'The catalog must hold exactly 50 entries, found 49.',
    files: () => withCatalog((catalog) => catalog.entries.pop()),
  },
  {
    name: 'two catalog entries have changed places',
    rule: 'catalog.shape',
    file: CATALOG_FILE,
    says: 'Position 1 must hold SP-01, found SP-02.',
    files: () => withCatalog((catalog) => catalog.entries.splice(0, 2, entryOf(catalog, 'SP-02'), entryOf(catalog, 'SP-01'))),
  },
  {
    name: 'a lane 0 profile writes',
    rule: 'catalog.shape',
    file: CATALOG_FILE,
    says: 'SP-16: the lane 0 profile must be read-only.',
    files: () => withCatalog((catalog) => Object.assign(entryOf(catalog, 'SP-16').lanes[0] ?? {}, { impact: 'canary-write' })),
  },
  {
    name: 'a lane 0 profile sends requests',
    rule: 'catalog.shape',
    file: CATALOG_FILE,
    says: 'SP-16: the lane 0 profile must allow 0 requests.',
    files: () => withCatalog((catalog) => Object.assign(entryOf(catalog, 'SP-16').lanes[0] ?? {}, { maxRequestsPerSubject: 1 })),
  },
  {
    name: 'a lane 2 profile is intrusive',
    rule: 'catalog.shape',
    file: CATALOG_FILE,
    says: 'SP-02: an intrusive profile is not allowed in lane 2.',
    files: () => withCatalog((catalog) => Object.assign(entryOf(catalog, 'SP-02').lanes[2] ?? {}, { impact: 'intrusive' })),
  },
  {
    name: 'the vision gives another title',
    rule: 'catalog.vision',
    file: CATALOG_FILE,
    says: 'SP-16: the catalog and the vision disagree on title.',
    files: () => changed({ 'VISION.md': (content) => replaceOnce(content, '| Secret in source or in git history |', '| Secret in source |') }),
  },
  {
    name: 'the catalog gives another title',
    rule: 'catalog.vision',
    file: CATALOG_FILE,
    says: 'SP-16: the catalog and the vision disagree on title.',
    files: () => withCatalog((catalog) => Object.assign(entryOf(catalog, 'SP-16'), { title: 'Secret in source' })),
  },
  {
    name: 'the vision gives other lanes, another grade, another CWE and another category',
    rule: 'catalog.vision',
    file: CATALOG_FILE,
    says: 'SP-16: the catalog and the vision disagree on lanes, evidence grade, CWE, OWASP category.',
    files: () => changed({ 'VISION.md': (content) => replaceOnce(content, '| 0 | A | CWE-798 | A07 |', '| 0, 1 | B | CWE-321 | A02 |') }),
  },
  {
    name: 'the vision lists 49 entries',
    rule: 'catalog.vision',
    file: 'VISION.md',
    says: 'The vision lists 49 catalog entries, not 50.',
    files: () => changed({ 'VISION.md': withoutRow('SP-50') }),
  },
  {
    name: 'two rows of the vision have changed places',
    rule: 'catalog.vision',
    file: 'VISION.md',
    says: 'Position 1 of the vision holds SP-02, not SP-01.',
    files: () => changed({ 'VISION.md': swapRows('SP-01', 'SP-02') }),
  },
  {
    name: 'a family heading of the vision is gone',
    rule: 'catalog.vision',
    file: 'VISION.md',
    says: 'SP-16 sits under family C, not D.',
    files: () => changed({ 'VISION.md': (content) => replaceOnce(content, '### D. Secrets and configuration', '### Secrets and configuration') }),
  },
  {
    name: 'an entry with a check says "not built"',
    rule: 'catalog.status',
    file: CATALOG_FILE,
    says: 'SP-16 has a registered check and the status "not built".',
    files: () => withCatalog((catalog) => Object.assign(entryOf(catalog, 'SP-16'), { status: 'not built' })),
  },
  {
    name: 'an entry without a check says "built"',
    rule: 'catalog.status',
    file: CATALOG_FILE,
    says: 'SP-35 has the status "built" and no registered check.',
    files: () => withCatalog((catalog) => Object.assign(entryOf(catalog, 'SP-35'), { status: 'built' })),
  },
  {
    name: 'an entry without a check says "calibrated"',
    rule: 'catalog.status',
    file: CATALOG_FILE,
    says: 'SP-35 has the status "calibrated" and no registered check.',
    files: () => withCatalog((catalog) => Object.assign(entryOf(catalog, 'SP-35'), { status: 'calibrated' })),
  },
  {
    name: 'a check is taken out of the engine',
    rule: 'catalog.status',
    file: CATALOG_FILE,
    says: 'SP-42 has the status "built" and no registered check.',
    files: () => changed({}),
    context: { ...CONTEXT, builtCatalogIds: CONTEXT.builtCatalogIds.filter((id) => id !== 'SP-42') },
  },
  {
    name: 'a check is taken out of the engine and its row stays',
    rule: 'catalog.status',
    file: MATRIX_FILE,
    says: 'The recall matrix has a row for SP-42, which has no registered check.',
    files: () => changed({}),
    context: { ...CONTEXT, builtCatalogIds: CONTEXT.builtCatalogIds.filter((id) => id !== 'SP-42') },
  },
  {
    name: 'a check is registered for an entry the catalog does not hold',
    rule: 'catalog.status',
    file: CATALOG_FILE,
    says: 'A check is registered for SP-51, which is not in the catalog.',
    files: () => changed({}),
    context: { ...CONTEXT, builtCatalogIds: [...CONTEXT.builtCatalogIds, 'SP-51' as CatalogId] },
  },
  {
    name: 'the recall matrix is gone',
    rule: 'catalog.status',
    file: MATRIX_FILE,
    says: 'The recall matrix is missing.',
    files: () => changed({ [MATRIX_FILE]: null }),
  },
  {
    name: 'the recall matrix is not JSON',
    rule: 'catalog.status',
    file: MATRIX_FILE,
    says: 'The recall matrix is not valid JSON.',
    files: () => changed({ [MATRIX_FILE]: (content) => `${content}}` }),
  },
  {
    name: 'the recall matrix was counted for another catalog',
    rule: 'catalog.status',
    file: MATRIX_FILE,
    says: 'The recall matrix was counted for catalog 2025-01-01, and the catalog is',
    files: () => withMatrix((matrix) => Object.assign(matrix, { catalogVersion: '2025-01-01' })),
  },
  {
    name: 'the catalog has a new version and the matrix has not been counted again',
    rule: 'catalog.status',
    file: MATRIX_FILE,
    says: 'and the catalog is 2027-01-01.',
    files: () => withCatalog((catalog) => Object.assign(catalog, { catalogVersion: '2027-01-01' })),
  },
  {
    name: 'a built entry has no row in the recall matrix',
    rule: 'catalog.status',
    file: MATRIX_FILE,
    says: 'SP-42 has a registered check and no row in the recall matrix.',
    files: () =>
      withMatrix((matrix) => {
        matrix.rows = matrix.rows.filter((row) => row.catalogId !== 'SP-42');
      }),
  },
  {
    name: 'a recall that its counts do not give',
    rule: 'catalog.status',
    file: MATRIX_FILE,
    says: 'SP-01: "recall" does not follow from "found" and "seeded".',
    files: () => withMatrix((matrix) => Object.assign(matrix.rows[0] ?? {}, { recall: 0.5 })),
  },
  {
    name: 'a likelihood ratio raised by hand',
    rule: 'catalog.status',
    file: MATRIX_FILE,
    says: 'SP-02: "likelihoodRatio" does not follow from the four counts.',
    files: () => withMatrix((matrix) => Object.assign(matrix.rows[1] ?? {}, { likelihoodRatio: 1000 })),
  },

  // The code
  {
    name: 'the engine has a runtime dependency',
    rule: 'code.dependencies',
    file: 'package.json',
    says: `"dependencies" holds ${PACKAGE}. The engine has no runtime dependency.`,
    files: () =>
      changed({ 'package.json': (content) => toPrettyJson({ ...(JSON.parse(content) as object), dependencies: { [PACKAGE]: '1.3.0' } }) }),
  },
  {
    name: 'the engine has an optional dependency',
    rule: 'code.dependencies',
    file: 'package.json',
    says: `"optionalDependencies" holds ${PACKAGE}.`,
    files: () =>
      changed({
        'package.json': (content) => toPrettyJson({ ...(JSON.parse(content) as object), optionalDependencies: { [PACKAGE]: '1.3.0' } }),
      }),
  },
  {
    name: 'a development dependency is not on the allow-list',
    rule: 'code.dependencies',
    file: 'package.json',
    says: `"devDependencies" holds ${PACKAGE}, which is not on the allow-list.`,
    files: () =>
      changed({
        'package.json': (content) => {
          const manifest = JSON.parse(content) as { devDependencies: Record<string, string> };
          return toPrettyJson({ ...manifest, devDependencies: { ...manifest.devDependencies, [PACKAGE]: '1.3.0' } });
        },
      }),
  },
  {
    name: 'the package file is gone',
    rule: 'code.dependencies',
    file: 'package.json',
    says: 'The package file is missing or is not valid JSON.',
    // Without the package file no script exists, so a bar that is "checked" by a script fails too.
    also: ['documents.statuses'],
    files: () => changed({ 'package.json': null }),
  },
  {
    name: 'a source file imports a package',
    rule: 'code.dependencies',
    file: 'src/extra.ts',
    says: `Line 2 imports "${PACKAGE}". Only built-in and relative modules are allowed.`,
    files: () => changed({ 'src/extra.ts': text('// A new module.', importFrom(PACKAGE), 'export const out = value;') }),
  },
  {
    name: 'a source file imports a package for its side effects',
    rule: 'code.dependencies',
    file: 'src/extra.ts',
    says: `Line 1 imports "${PACKAGE}".`,
    files: () => changed({ 'src/extra.ts': text(importBare(PACKAGE)) }),
  },
  {
    name: 'a source file imports a package after a comment containing a quote',
    rule: 'code.dependencies',
    file: 'src/extra.ts',
    says: `Line 1 imports "${PACKAGE}".`,
    files: () =>
      changed({
        'src/extra.ts': text('import {', "  // it's a quote", '  value,', `} from '${PACKAGE}';`, 'export const out = value;'),
      }),
  },
  {
    name: 'a source file exports from a package',
    rule: 'code.dependencies',
    file: 'src/extra.ts',
    says: `Line 1 imports "${PACKAGE}".`,
    files: () => changed({ 'src/extra.ts': text(exportFrom(PACKAGE)) }),
  },
  {
    name: 'a source file loads a package when it runs',
    rule: 'code.dependencies',
    file: 'src/extra.ts',
    says: `Line 2 imports "${PACKAGE}".`,
    files: () => changed({ 'src/extra.ts': text('export async function load(): Promise<unknown> {', `  ${call('import', PACKAGE)}`, '  return loaded;', '}') }),
  },
  {
    name: 'a test file requires a package',
    rule: 'code.dependencies',
    file: 'tests/extra.test.ts',
    says: `Line 1 imports "${PACKAGE}".`,
    files: () => changed({ 'tests/extra.test.ts': text(call('require', PACKAGE)) }),
  },
  {
    name: 'a source file loads a package named between backticks',
    rule: 'code.dependencies',
    file: 'src/extra.ts',
    says: `Line 1 imports "${PACKAGE}".`,
    files: () => changed({ 'src/extra.ts': text(load('import', `\`${PACKAGE}\``)) }),
  },
  {
    name: 'a source file loads a module by a name it is given',
    rule: 'code.dependencies',
    file: 'src/extra.ts',
    says: 'Line 2 loads a module by a name that is put together when the code runs. Only a fixed name can be checked.',
    files: () => changed({ 'src/extra.ts': text('export function read(name: string): unknown {', `  ${load('require', 'name')}`, '  return loaded;', '}') }),
  },
  {
    name: 'a source file puts a module name together',
    rule: 'code.dependencies',
    file: 'src/extra.ts',
    says: 'Line 1 loads a module by a name that is put together when the code runs.',
    files: () => changed({ 'src/extra.ts': text(load('import', ['`./${', 'name}.js`'].join(''))) }),
  },
  {
    name: 'a test file joins a module name from parts',
    rule: 'code.dependencies',
    file: 'tests/extra.test.ts',
    says: 'Line 1 loads a module by a name that is put together when the code runs.',
    files: () => changed({ 'tests/extra.test.ts': text(load('import', "'left' + '-pad'")) }),
  },
  {
    name: 'a source file imports a network module',
    rule: 'code.network',
    file: 'src/extra.ts',
    says: 'Line 1 imports the network module "node:https".',
    files: () => changed({ 'src/extra.ts': text(importFrom('node:https'), 'export const out = value;') }),
  },
  {
    name: 'a source file calls the request function',
    rule: 'code.network',
    file: 'src/extra.ts',
    says: 'Line 2 calls the request function of the runtime.',
    files: () => changed({ 'src/extra.ts': text('export async function load(target: string): Promise<unknown> {', '  return fetch(target);', '}') }),
  },
  {
    name: 'a source file opens a socket',
    rule: 'code.network',
    file: 'src/extra.ts',
    says: 'Line 1 opens a connection.',
    files: () => changed({ 'src/extra.ts': text('export const socket = new WebSocket(target);') }),
  },
  {
    name: 'a source file takes the request function from the global object',
    rule: 'code.network',
    file: 'src/extra.ts',
    says: 'Line 1 reaches the request function of the runtime.',
    files: () => changed({ 'src/extra.ts': text('export const send = globalThis.fetch;') }),
  },
  {
    name: 'a source file takes the request function by its name in brackets',
    rule: 'code.network',
    file: 'src/extra.ts',
    says: 'Line 1 reaches the request function of the runtime.',
    files: () => changed({ 'src/extra.ts': text("export const send = (globalThis as Record<string, unknown>)['fetch'];") }),
  },
  {
    name: 'a source file loads a network module when it runs',
    rule: 'code.network',
    file: 'src/extra.ts',
    says: 'Line 1 imports the network module "node:http".',
    files: () => changed({ 'src/extra.ts': text(call('import', 'node:http')) }),
  },
  {
    name: 'a source file loads a network module through process.getBuiltinModule',
    rule: 'code.network',
    file: 'src/extra.ts',
    says: 'Line 1 imports the network module "node:http".',
    files: () => changed({ 'src/extra.ts': text("export const loaded = process.getBuiltinModule('node:http');") }),
  },
  {
    name: 'a source file uses unseeded randomness',
    rule: 'code.determinism',
    file: 'src/extra.ts',
    says: 'Line 1 uses unseeded randomness.',
    files: () => changed({ 'src/extra.ts': text('export const pick = Math.random();') }),
  },
  {
    name: 'a source file asks the runtime for a random identifier',
    rule: 'code.determinism',
    file: 'src/extra.ts',
    says: 'Line 2 uses unseeded randomness.',
    files: () => changed({ 'src/extra.ts': text(importFrom('node:crypto'), 'export const id = value.randomUUID();') }),
  },
  {
    name: 'the clock module uses unseeded randomness',
    rule: 'code.determinism',
    file: 'src/gate/clock.ts',
    says: 'uses unseeded randomness.',
    files: () => changed({ 'src/gate/clock.ts': append('export const pick = Math.random();') }),
  },
  {
    name: 'a source file reads the clock',
    rule: 'code.determinism',
    file: 'src/extra.ts',
    says: 'Line 1 reads the clock outside src/gate/clock.ts.',
    files: () => changed({ 'src/extra.ts': text('export const started = Date.now();') }),
  },
  {
    name: 'a source file makes a date of the present',
    rule: 'code.determinism',
    file: 'src/report/extra.ts',
    says: 'Line 1 reads the clock outside src/gate/clock.ts.',
    files: () => changed({ 'src/report/extra.ts': text('export const started = new Date().toISOString();') }),
  },
  {
    name: 'a source file makes a date without parentheses',
    rule: 'code.determinism',
    file: 'src/report/extra.ts',
    says: 'Line 1 reads the clock outside src/gate/clock.ts.',
    files: () => changed({ 'src/report/extra.ts': text('export const started = new Date;') }),
  },
  {
    name: 'a source file reaches Date.now through a bracketed name',
    rule: 'code.determinism',
    file: 'src/extra.ts',
    says: 'Line 1 reads the clock outside src/gate/clock.ts.',
    files: () => changed({ 'src/extra.ts': text("export const started = Date['now']();") }),
  },
  {
    name: 'a check imports the file system',
    rule: 'code.check-isolation',
    file: 'src/checks/extra.ts',
    says: 'Line 1 imports "node:fs". A check may not.',
    files: () => changed({ 'src/checks/extra.ts': text(importFrom('node:fs'), 'export const out = value;') }),
  },
  {
    name: 'a graph module starts a process',
    rule: 'code.check-isolation',
    file: 'src/graph/extra.ts',
    says: 'Line 1 imports "node:child_process". A check may not.',
    files: () => changed({ 'src/graph/extra.ts': text(importFrom('node:child_process'), 'export const out = value;') }),
  },
  {
    name: 'a check imports a network module',
    rule: 'code.check-isolation',
    file: 'src/checks/extra.ts',
    says: 'Line 1 imports "node:net". A check may not.',
    also: ['code.network'],
    files: () => changed({ 'src/checks/extra.ts': text(importFrom('node:net'), 'export const out = value;') }),
  },
  {
    name: 'a check reaches the file system through another module',
    rule: 'code.check-isolation',
    file: 'src/content/load.ts',
    says: 'imports "node:fs" (reached from src/checks/extra.ts). A check may not.',
    files: () => changed({ 'src/checks/extra.ts': text(exportFrom('../content/load.js')) }),
  },
  {
    name: 'a check reads the environment',
    rule: 'code.check-isolation',
    file: 'src/checks/extra.ts',
    says: 'Line 1 uses the process object. A check may not.',
    files: () => changed({ 'src/checks/extra.ts': text("export const debug = process.env['DEBUG'] === '1';") }),
  },
  {
    name: 'a key without the fixture marker',
    rule: 'code.secrets',
    file: 'tests/extra.test.ts',
    says: 'Line 1 holds a value in the format of',
    files: () => changed({ 'tests/extra.test.ts': text(`const token = '${BARE_KEY}';`) }),
  },
  {
    name: 'a private key block without the fixture marker',
    rule: 'code.secrets',
    file: 'src/extra.ts',
    says: 'Line 2 holds a private key block without the fixture marker.',
    files: () => changed({ 'src/extra.ts': text('export const pem = `', keyBlock(false), '`;') }),
  },

  // The documents
  ...REQUIRED_DOCUMENTS.map(
    (document): Case => ({
      name: `${document} is gone`,
      rule: 'documents.required',
      file: document,
      says: 'A required document is missing.',
      // The other documents link to it.
      also: ['documents.references'],
      files: () => changed({ [document]: null }),
    }),
  ),
  {
    name: 'a status the register does not define',
    rule: 'documents.statuses',
    file: 'VERIFICATION.md',
    says: 'SP-ACC-003 has the status "done". The register defines: checked, not built, not run.',
    files: () => changed({ 'VERIFICATION.md': bar('Planned graph recovery suite', '`done`') }),
  },
  {
    name: 'a status left empty',
    rule: 'documents.statuses',
    file: 'VERIFICATION.md',
    says: 'SP-ACC-003 has the status "".',
    files: () => changed({ 'VERIFICATION.md': bar('Planned graph recovery suite', '') }),
  },
  {
    name: 'a bar is "checked" and names no command',
    rule: 'documents.statuses',
    file: 'VERIFICATION.md',
    says: 'SP-ACC-003 is "checked", and its command does not exist: Planned graph recovery suite',
    files: () => changed({ 'VERIFICATION.md': bar('Planned graph recovery suite', '`checked`') }),
  },
  {
    name: 'a bar is "checked" by a script the package file does not have',
    rule: 'documents.statuses',
    file: 'VERIFICATION.md',
    says: 'SP-ACC-003 is "checked", and its command does not exist: `npm run verify-all`',
    files: () => changed({ 'VERIFICATION.md': bar('`npm run verify-all`', '`checked`') }),
  },
  {
    name: 'a bar is "checked" by an existing script that runs no tests',
    rule: 'documents.statuses',
    file: 'VERIFICATION.md',
    says: 'SP-ACC-003 is "checked", and its command does not run the tests: `npm run clean`',
    files: () => changed({ 'VERIFICATION.md': bar('`npm run clean`', '`checked`') }),
  },
  {
    name: 'a bar is "checked" by a script that works but no test names the bar',
    rule: 'documents.statuses',
    file: 'VERIFICATION.md',
    says: 'SP-ACC-003 is "checked", but no test names it: `npm run verify`',
    files: () => {
      const copy = new Map(REPOSITORY);
      for (const [file, content] of copy) {
        if (file.startsWith('tests/') && file.endsWith('.ts')) {
          copy.set(file, content.replaceAll('SP-ACC-003', 'SP-ACC-XXX'));
        }
      }
      return copy;
    },
  },
  {
    name: 'a bar is "checked" by a command that is still planned',
    rule: 'documents.statuses',
    file: 'VERIFICATION.md',
    says: 'SP-ACC-003 is "checked", and its command does not exist: `npm run verify` (planned)',
    files: () => changed({ 'VERIFICATION.md': bar('`npm run verify` (planned)', '`checked`') }),
  },
  {
    name: 'a bar is "checked" by a command the engine does not have',
    rule: 'documents.statuses',
    file: 'VERIFICATION.md',
    says: 'SP-ACC-003 is "checked", and its command does not exist: `sneaky-pete report render`',
    files: () => changed({ 'VERIFICATION.md': bar('`sneaky-pete report render`', '`checked`') }),
  },
  {
    name: 'a bar is "checked" by a command that only starts like one the engine has',
    rule: 'documents.statuses',
    file: 'VERIFICATION.md',
    says: 'SP-ACC-003 is "checked", and its command does not exist: `sneaky-pete scanner`',
    files: () => changed({ 'VERIFICATION.md': bar('`sneaky-pete scanner`', '`checked`') }),
  },
  {
    name: 'a rule row is gone from section 3',
    rule: 'documents.rule-rows',
    file: SPEC,
    says: 'Section 3 does not hold one rule row for each of the 50 entries, in order.',
    files: () => changed({ [SPEC]: withoutRow('SP-03') }),
  },
  {
    name: 'two rule rows of section 3 have changed places',
    rule: 'documents.rule-rows',
    file: SPEC,
    says: 'Section 3 does not hold one rule row',
    files: () => changed({ [SPEC]: swapRows('SP-01', 'SP-02') }),
  },
  {
    name: 'a bar is gone from section 12',
    rule: 'documents.bars',
    file: SPEC,
    says: 'Section 12 does not hold the 23 acceptance bars, in order.',
    files: () => changed({ [SPEC]: withoutRow('SP-ACC-023') }),
  },
  {
    name: 'a bar is gone from the register',
    rule: 'documents.bars',
    file: 'VERIFICATION.md',
    says: 'The register does not hold the 23 acceptance bars, in order.',
    files: () => changed({ 'VERIFICATION.md': withoutRow('SP-ACC-005') }),
  },
  {
    name: 'two bars of the register have changed places',
    rule: 'documents.bars',
    file: 'VERIFICATION.md',
    says: 'The register does not hold the 23 acceptance bars, in order.',
    files: () => changed({ 'VERIFICATION.md': swapRows('SP-ACC-004', 'SP-ACC-005') }),
  },
  {
    name: 'the vision cites a source it does not list',
    rule: 'documents.sources',
    file: 'VISION.md',
    says: 'S99 is cited and not listed in the sources table.',
    files: () => changed({ 'VISION.md': append('A claim with a new source [S99].') }),
  },
  {
    name: 'a cited source is gone from the sources table',
    rule: 'documents.sources',
    file: 'VISION.md',
    says: 'S6 is cited and not listed in the sources table.',
    files: () => changed({ 'VISION.md': (content) => replaceOnce(content, /^\| S6 \|.*\n/m, '') }),
  },
  {
    name: 'a listed source is cited nowhere',
    rule: 'documents.sources',
    file: 'VISION.md',
    says: 'S99 is listed in the sources table and cited nowhere.',
    files: () => changed({ 'VISION.md': (content) => replaceOnce(content, /^(\| S21 \|.*)$/m, '$1\n| S99 | A source nobody cites | Note |') }),
  },
  {
    name: 'a source is listed twice',
    rule: 'documents.sources',
    file: 'VISION.md',
    says: 'S21 is listed more than once in the sources table.',
    files: () => changed({ 'VISION.md': (content) => replaceOnce(content, /^(\| S21 \|.*)$/m, '$1\n$1') }),
  },
  {
    name: 'a catalog entry refers to a source the vision does not list',
    rule: 'documents.sources',
    file: CATALOG_FILE,
    says: 'SP-01 refers to S99, which the vision does not list.',
    files: () => withCatalog((catalog) => Object.assign(entryOf(catalog, 'SP-01'), { references: ['S99'] })),
  },
  {
    name: 'a reference to a section the specification does not have',
    rule: 'documents.references',
    file: 'README.md',
    says: 'refers to section 99 of the specification, which does not exist.',
    files: () => changed({ 'README.md': append('See section 99 of the specification.') }),
  },
  {
    name: 'a reference with no document named points at the specification',
    rule: 'documents.references',
    file: 'CONTINUE.md',
    says: 'refers to section 14.7 of the specification, which does not exist.',
    files: () => changed({ 'CONTINUE.md': append('This follows section 14.7.') }),
  },
  {
    name: 'a reference in the vision points at the vision',
    rule: 'documents.references',
    file: 'VISION.md',
    says: 'refers to section 42 of the vision, which does not exist.',
    files: () => changed({ 'VISION.md': append('See section 42.') }),
  },
  {
    name: 'a reference to the vision from another document',
    rule: 'documents.references',
    file: 'README.md',
    says: 'refers to section 42 of the vision, which does not exist.',
    files: () => changed({ 'README.md': append('See the vision, section 42.') }),
  },
  {
    name: 'a reference to the specification from the vision, named before it',
    rule: 'documents.references',
    file: 'VISION.md',
    says: 'refers to section 99 of the specification, which does not exist.',
    files: () => changed({ 'VISION.md': append('See the specification, section 99.') }),
  },
  {
    name: 'a reference to the specification from the vision, linked before it',
    rule: 'documents.references',
    file: 'VISION.md',
    says: 'refers to section 99 of the specification, which does not exist.',
    files: () => changed({ 'VISION.md': append('See [the build plan](specs/sneaky-pete-spec.md), section 99.') }),
  },
  {
    name: 'a reference to the vision from another document, linked before it',
    rule: 'documents.references',
    file: 'README.md',
    says: 'refers to section 42 of the vision, which does not exist.',
    files: () => changed({ 'README.md': append('See [the plan](VISION.md), section 42.') }),
  },
  {
    name: 'a subsection the vision does not number',
    rule: 'documents.references',
    file: 'README.md',
    says: 'refers to section 2.1 of the vision, which does not exist.',
    files: () => changed({ 'README.md': append('See section 2.1 of the vision.') }),
  },
  {
    name: 'one bad number in a list of sections',
    rule: 'documents.references',
    file: 'VERIFICATION.md',
    says: 'refers to section 99 of the specification, which does not exist.',
    files: () => changed({ 'VERIFICATION.md': append('See sections 2, 8.4 and 99.') }),
  },
  {
    name: 'a short reference in the specification',
    rule: 'documents.references',
    file: SPEC,
    says: 'refers to section 9.9, which does not exist.',
    files: () => changed({ [SPEC]: append('The chain is checked on every read (9.9).') }),
  },
  {
    name: 'a link to a file that does not exist',
    rule: 'documents.references',
    file: 'README.md',
    says: 'links to ./docs/no-such-file.md, which does not exist.',
    files: () => changed({ 'README.md': append('Read [the missing page](./docs/no-such-file.md).') }),
  },
  {
    name: 'a link that leaves the repository',
    rule: 'documents.references',
    file: SPEC,
    says: 'links to ../../outside.md, which does not exist.',
    files: () => changed({ [SPEC]: append('Read [the page outside](../../outside.md).') }),
  },
  {
    name: 'a link whose target is gone',
    rule: 'documents.references',
    file: 'README.md',
    says: 'docs/the-triggers.md, which does not exist.',
    files: () => changed({ 'docs/the-triggers.md': null }),
  },
  {
    name: 'the single-character ellipsis',
    rule: 'documents.wording',
    file: 'README.md',
    says: 'holds the single-character ellipsis.',
    files: () => changed({ 'README.md': append('More to come\u2026') }),
  },
  ...[
    ['PNY-16', 'PNY-'],
    ['pennyscan', 'pennyscan'],
    ['specs/penny-spec.md', 'penny-spec'],
    ['catalog/penny-50.json', 'penny-50'],
    ['penny.report.v1', 'penny.report'],
  ].map(
    ([written, named]): Case => ({
      name: `the old name ${String(written)}`,
      rule: 'documents.wording',
      file: 'CONTINUE.md',
      says: `uses a name the project no longer uses: ${String(named)}`,
      files: () => changed({ 'CONTINUE.md': append(`The old text said ${String(written)} here.`) }),
    }),
  ),
];

describe('the compliance check', () => {
  it('passes on this repository', () => {
    assert.ok(REPOSITORY.size > 40);
    for (const file of [...REQUIRED_DOCUMENTS, CATALOG_FILE, MATRIX_FILE, 'package.json', 'tests/compliance.test.ts']) {
      assert.ok(REPOSITORY.has(file), file);
    }
    const result = checkCompliance(new MemoryRepositoryView(REPOSITORY), CONTEXT);
    assert.deepEqual(result.violations, []);
    assert.deepEqual(result.rules, [...RULES]);
    assert.equal(RULES.length, 15);
    assert.equal(new Set(RULES).size, 15);
  });

  it('has a case below for every rule', () => {
    assert.deepEqual([...new Set(CASES.map((one) => one.rule))].sort(compareCodeUnits), [...RULES].sort(compareCodeUnits));
  });

  for (const rule of RULES) {
    describe(rule, () => {
      for (const one of CASES.filter((candidate) => candidate.rule === rule)) {
        it(`fires: ${one.name}`, () => {
          const violations = check(one.files(), one.context);
          const hit = violations.filter(
            (violation) => violation.rule === one.rule && violation.file === one.file && violation.message.includes(one.says),
          );
          const listing = violations.map((violation) => `${violation.rule}  ${violation.file}  ${violation.message}`).join('\n');
          assert.ok(hit.length >= 1, `No such violation among:\n${listing}`);
          const allowed = new Set([one.rule, ...(one.also ?? [])]);
          const others = violations.filter((violation) => !allowed.has(violation.rule));
          assert.deepEqual(others, [], `Other rules fired as well:\n${listing}`);
        });
      }
    });
  }
});

describe('what the compliance check lets through', () => {
  const quiet: [string, () => Map<string, string>, ComplianceContext?][] = [
    ['an entry with a check that says "calibrated"', () => withCatalog((catalog) => Object.assign(entryOf(catalog, 'SP-16'), { status: 'calibrated' }))],
    [
      'imports of built-in and relative modules, in every form',
      () =>
        changed({
          'src/extra.ts': text(
            importFrom('node:path'),
            importFrom('./core/text.js'),
            importBare('./core/hash.js'),
            exportFrom('./core/prng.js'),
            `  ${call('import', './core/glob.js')}`,
            'export const out = [value, loaded];',
          ),
        }),
    ],
    [
      'a type import, a module name between backticks, the address of the module, and a method named like a loader',
      () =>
        changed({
          'src/extra.ts': text(
            "export type Text = typeof import('./core/text.js');",
            'export const lazy = import(`./core/hash.js`);',
            'export const here = import.meta.url;',
            'export const plugin = registry.require(name);',
            "export const data = import('./core/glob.js', { with: { type: 'json' } });",
          ),
        }),
    ],
    [
      'an import that is only text',
      () =>
        changed({
          'src/extra.ts': text(
            `// ${importFrom(PACKAGE)}`,
            `export const sample = "${importFrom(PACKAGE)}";`,
            `export const note = 'Packages are loaded with a call such as require and a name.';`,
          ),
        }),
    ],
    [
      'a method or a longer name that only ends in the request function',
      () =>
        changed({
          'src/extra.ts': text(
            'export function load(cache: Map<string, string>, key: string): string | undefined {',
            '  prefetch(key);',
            '  return cache.fetch(key);',
            '}',
          ),
        }),
    ],
    ['a network call in a test file', () => changed({ 'tests/extra.test.ts': text('const answer = await fetch(target);', 'const pick = Math.random();', 'const started = Date.now();') })],
    ['the clock, read in the clock module', () => changed({ 'src/gate/clock.ts': append('export const again = Date.now();', 'export const date = new Date();') })],
    ['a date made of a given time', () => changed({ 'src/extra.ts': text('export const parsed = new Date(given).toISOString();', 'export const updatedAt = record.date();') })],
    [
      'a file-system import outside the checks and the graph',
      () => changed({ 'src/report/extra.ts': text(importFrom('node:fs'), "export const out = process.env['HOME'] ?? value;") }),
    ],
    [
      'names in a check that only look like the process object',
      () =>
        changed({
          'src/checks/extra.ts': text(
            'export function count(subprocess: { pid: number }, state: { process: { pid: number } }, processed: number[]): number {',
            '  return subprocess.pid + state.process.pid + processed.length;',
            '}',
          ),
        }),
    ],
    [
      'fixture hosts, with a port, a user and a variable',
      () =>
        changed({
          'tests/extra.test.ts': text(
            "const registry = 'https://packages.invalid/v1';",
            "const local = 'http://localhost:3000/health';",
            "const sub = 'http://api.localhost/health';",
            "const origin = 'git@code.invalid:team/app.git';",
            "const database = 'postgres://app:${password}@db.invalid:5432/app';",
            "const dotted = 'https://packages.invalid./v1';",
            "const upper = 'https://PACKAGES.INVALID/v1';",
          ),
        }),
    ],
    ['a key and a private key block with the fixture marker', () => changed({ 'tests/extra.test.ts': text(`const token = '${MARKED_KEY}';`, 'const pem = `', keyBlock(true), '`;') })],
    ['a status written without backticks', () => changed({ 'VERIFICATION.md': bar('Planned graph recovery suite', 'not run') })],
    ['a bar that is "not run" with a command that does not exist', () => changed({ 'VERIFICATION.md': bar('`npm run verify-all`', '`not run`') })],
    ['a bar "checked" by a script of the package file', () => changed({ 'VERIFICATION.md': bar('`npm run test`', '`checked`') })],
    ['a bar "checked" by a command of the engine', () => changed({ 'VERIFICATION.md': bar('`sneaky-pete bench run`', '`checked`') })],
    ['a bar "checked" by a command of the engine with arguments', () => changed({ 'VERIFICATION.md': bar('`sneaky-pete bench run --json`', '`checked`') })],
    [
      'references to sections that exist',
      () =>
        changed({
          'README.md': append(
            'See section 8.4 of the specification and section 12 of the vision.',
            'See the vision, section 2, and the specification, section 11.',
            'See sections 2, 8.4 and 12.',
            'See sections 9.1 to 9.4 and section 13.',
          ),
          [SPEC]: append('The chain is checked on every read (9.1).', 'A value in brackets is no reference (0.5), and neither is a count (12).'),
        }),
    ],
    [
      'links to a file, a folder, a heading and an address',
      () =>
        changed({
          'README.md': append(
            'Read [the vision](./VISION.md), [its sources](./VISION.md#12-sources), [the documents](./docs/) and [the folder](docs).',
            'Read [the top](#sneaky-pete), [a site](https://example.invalid/page) and [a mailbox](mailto:owner@example.invalid).',
          ),
          [SPEC]: append('Read [the register](../VERIFICATION.md) and [the catalog](../catalog/sneaky-pete-50.json).'),
        }),
    ],
    ['the working name on its own, and three dots', () => changed({ 'README.md': append('The working name was Penny. More to come...') })],
    ['the ellipsis and an old name outside the five documents', () => changed({ 'docs/notes.md': text('The old text said PNY-16\u2026') })],
  ];

  for (const [name, files, context] of quiet) {
    it(`accepts: ${name}`, () => {
      assert.deepEqual(check(files(), context), []);
    });
  }
});

describe('the result of the compliance check', () => {
  it('asks for a recall matrix only when a check is registered', () => {
    const files = changed({ [MATRIX_FILE]: null });
    const aboutTheMatrix = (context: ComplianceContext): string[] =>
      check(files, context)
        .filter((violation) => violation.file === MATRIX_FILE)
        .map((violation) => violation.message);
    assert.deepEqual(aboutTheMatrix(CONTEXT), ['The recall matrix is missing.']);
    assert.deepEqual(aboutTheMatrix({ ...CONTEXT, builtCatalogIds: [] }), []);
  });

  it('walks past an import whose file is not in the tree', () => {
    const files = changed({ 'src/checks/extra.ts': text(exportFrom('./not-there.js')) });
    assert.deepEqual(check(files).filter((violation) => violation.rule === 'code.check-isolation'), []);
  });

  it('lists violations by rule, then file, then message, and is the same every time', () => {
    const files = (): Map<string, string> =>
      changed({
        'README.md': append('See section 99 of the specification.', 'More to come\u2026'),
        'CONTINUE.md': append('See section 98.'),
        'src/b.ts': text('export const started = Date.now();', 'export const pick = Math.random();'),
        'src/a.ts': text('export const pick = Math.random();'),
        'package.json': (content) => toPrettyJson({ ...(JSON.parse(content) as object), dependencies: { [PACKAGE]: '1.3.0' } }),
      });
    const violations = check(files());
    assert.deepEqual(
      // The line numbers of the two documents depend on their length, so they are left out.
      violations.map((violation) => [violation.rule, violation.file, violation.message.replace(/^Line \d{2,} /, '')]),
      [
        ['code.dependencies', 'package.json', `"dependencies" holds ${PACKAGE}. The engine has no runtime dependency.`],
        ['code.determinism', 'src/a.ts', 'Line 1 uses unseeded randomness.'],
        ['code.determinism', 'src/b.ts', 'Line 1 reads the clock outside src/gate/clock.ts.'],
        ['code.determinism', 'src/b.ts', 'Line 2 uses unseeded randomness.'],
        ['documents.references', 'CONTINUE.md', 'refers to section 98 of the specification, which does not exist.'],
        ['documents.references', 'README.md', 'refers to section 99 of the specification, which does not exist.'],
        ['documents.wording', 'README.md', 'holds the single-character ellipsis.'],
      ],
    );
    assert.deepEqual(check(files()), violations);
  });

  it('reports one bad number of a list once, and each bad row once', () => {
    const listed = check(changed({ 'VERIFICATION.md': append('See sections 2, 8.4 and 99.') }));
    assert.equal(listed.length, 1);
    const twice = check(changed({ 'VISION.md': (content) => replaceOnce(content, /^(\| S21 \|.*)$/m, '$1\n$1') }));
    assert.deepEqual(twice.map((violation) => violation.message), ['S21 is listed more than once in the sources table.']);
    const family = check(changed({ 'VISION.md': (content) => replaceOnce(content, '### D. Secrets and configuration', '### Secrets and configuration') }));
    assert.deepEqual(
      family.map((violation) => violation.message),
      ['SP-16', 'SP-17', 'SP-18', 'SP-19', 'SP-20'].map((id) => `${id} sits under family C, not D.`),
    );
  });

  it('reads the keys the fixture helpers of this file build', () => {
    // The cases above are only worth something when the unmarked values are still keys.
    assert.equal(findProviderKeys(BARE_KEY).length, 1);
    assert.ok(!BARE_KEY.includes(SYNTHETIC_VALUE_MARKER));
    assert.ok(MARKED_KEY.includes(SYNTHETIC_VALUE_MARKER));
    assert.equal(findPrivateKeyBlocks(keyBlock(false)).length, 1);
    assert.ok(!keyBlock(false).includes(SYNTHETIC_VALUE_MARKER));
  });
});

describe('reading imports', () => {
  it('finds every form of import, with its line', () => {
    const content = [
      "import { readFileSync } from 'node:fs';",
      "import type { A } from './a.js';",
      'import {',
      '  one,',
      '  two,',
      "} from '../two.js';",
      "import './side-effect.js';",
      "export { three } from './three.js';",
      "export * from './four.js';",
      "const lazy = await import('./five.js');",
      'const old = require("./six.js");',
      "// import nothing from './comment.js';",
      'const sample = "import nothing from \'./string.js\'";',
      'export const from = 1;',
      "export function read(from: string): string { return from + './not-an-import.js'; }",
    ].join('\n');
    assert.deepEqual(importsOf(content), [
      { specifier: 'node:fs', line: 1 },
      { specifier: './a.js', line: 2 },
      { specifier: '../two.js', line: 3 },
      { specifier: './side-effect.js', line: 7 },
      { specifier: './three.js', line: 8 },
      { specifier: './four.js', line: 9 },
      { specifier: './five.js', line: 10 },
      { specifier: './six.js', line: 11 },
    ]);
    assert.deepEqual(importsOf(''), []);
  });

  it('tells a fixed module name from one that is put together', () => {
    const content = [
      "const a = await import('./a.js');",
      load('import', 'name'),
      load('require', 'name'),
      load('import', ['`./${', 'name}.js`'].join('')),
      load('require', "'./parts' + '.js'"),
      'const b = registry.require(name);',
      'const c = import.meta.url;',
      "const d = await import('./d.js', { with: { type: 'json' } });",
      'const e = await import(`./e.js`);',
      'const f = require( "./f.js" );',
    ].join('\n');
    assert.deepEqual(computedImportLines(content), [2, 3, 4, 5]);
    assert.deepEqual(importsOf(content), [
      { specifier: './a.js', line: 1 },
      { specifier: './d.js', line: 8 },
      { specifier: './e.js', line: 9 },
      { specifier: './f.js', line: 10 },
    ]);
    assert.deepEqual(computedImportLines("import { a } from './a.js';\nexport * from './b.js';"), []);
  });

  it('resolves a relative import to the source file it names', () => {
    assert.equal(resolveImport('src/checks/sp16.ts', './check.js'), 'src/checks/check.ts');
    assert.equal(resolveImport('src/checks/sp16.ts', '../core/text.js'), 'src/core/text.ts');
    assert.equal(resolveImport('tests/core.test.ts', '../src/core/hash.js'), 'src/core/hash.ts');
    assert.equal(resolveImport('src/a.ts', './b/../c.js'), 'src/c.ts');
    assert.equal(resolveImport('src/a.ts', '../../outside.js'), null);
  });

  it('follows the imports of every check to modules that stay inside the process', () => {
    // The real check modules reach only core and graph modules. This guards the walk itself: a
    // check that reached nothing would pass the isolation rule without being looked at.
    const reached = new Set<string>();
    const builtIn = new Set<string>();
    const queue = [...REPOSITORY.keys()].filter((file) => file.startsWith('src/checks/'));
    assert.ok(queue.length >= 5);
    while (queue.length > 0) {
      const file = queue.shift();
      if (file === undefined || reached.has(file)) continue;
      reached.add(file);
      for (const { specifier } of importsOf(fileOf(REPOSITORY, file))) {
        if (specifier.startsWith('node:')) {
          builtIn.add(specifier);
          continue;
        }
        assert.ok(specifier.startsWith('./') || specifier.startsWith('../'), `${file} imports ${specifier}`);
        const target = resolveImport(file, specifier);
        assert.ok(target !== null && REPOSITORY.has(target), `${file} imports ${specifier}, which is no source file`);
        queue.push(target);
      }
    }
    assert.ok([...reached].some((file) => file.startsWith('src/core/')));
    // Hashing is the one thing a check takes from the runtime.
    assert.deepEqual([...builtIn], ['node:crypto']);
    assert.ok(
      [...reached].every(
        (file) => file.startsWith('src/checks/') || file.startsWith('src/core/') || file.startsWith('src/graph/'),
      ),
      [...reached].join(' '),
    );
  });
});

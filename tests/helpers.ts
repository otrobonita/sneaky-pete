// Shared helpers for the tests. Not a test file itself.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { loadCatalog, loadRecallMatrix, packageRoot } from '../src/content/load.js';
import type { RunReport, Trigger } from '../src/core/types.js';
import { DirectoryRepositoryView } from '../src/repo/directory-view.js';
import { MemoryRepositoryView } from '../src/repo/memory-view.js';
import { scanLaneZero } from '../src/report/scan.js';
import { runCli } from '../src/surfaces/cli.js';

/** The repository root: the folder that holds the catalog, the documents and the sources. */
export const ROOT = packageRoot();

/** The time every test run records. */
export const NOW = '2026-12-19T10:00:00.000Z';

export const TRIGGER: Trigger = { kind: 'manual', source: 'test', environment: null };

export const CATALOG = loadCatalog();
export const RECALL = loadRecallMatrix();

export interface ScanOptions {
  seed?: number;
  now?: string;
  history?: ReadonlyMap<string, readonly string[]>;
  repositoryCommit?: string | null;
}

/** A lane 0 scan of a repository held in memory. */
export function scanTree(files: ReadonlyMap<string, string>, options: ScanOptions = {}): RunReport {
  return scanLaneZero({
    reader: new MemoryRepositoryView(files, options.history),
    catalog: CATALOG,
    recall: RECALL,
    seed: options.seed ?? 0,
    now: options.now ?? NOW,
    repositoryCommit: options.repositoryCommit ?? null,
    trigger: TRIGGER,
    gateSteps: [],
  });
}

/** A repository of one or more files, as a map. */
export function tree(files: Record<string, string>): Map<string, string> {
  return new Map(Object.entries(files));
}

export interface CliResult {
  code: number;
  stdout: string;
  stderr: string;
}

/**
 * Runs one command in this process and collects what it writes. `contentRoot` points the
 * command at another folder for the catalog and the recall matrix.
 */
export function cli(argv: readonly string[], cwd: string = ROOT, contentRoot?: string): CliResult {
  let stdout = '';
  let stderr = '';
  const code = runCli(argv, {
    stdout: (text) => {
      stdout += text;
    },
    stderr: (text) => {
      stderr += text;
    },
    cwd,
    ...(contentRoot === undefined ? {} : { contentRoot }),
  });
  return { code, stdout, stderr };
}

/** A new, empty folder outside the repository. Remove it with `removeFolder`. */
export function temporaryFolder(): string {
  return mkdtempSync(join(tmpdir(), 'sneaky-pete-test-'));
}

export function removeFolder(folder: string): void {
  rmSync(folder, { recursive: true, force: true });
}

/** Writes a repository held in memory to a folder. */
export function writeTree(folder: string, files: ReadonlyMap<string, string>): void {
  for (const [file, content] of files) {
    const target = join(folder, ...file.split('/'));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content, 'utf8');
  }
}

/** The repository itself, as a map that a test can change without touching the disk. */
export function repositoryCopy(): Map<string, string> {
  const view = new DirectoryRepositoryView(ROOT);
  return new Map(view.list('**').map((file) => [file, view.read(file)]));
}

/** Replaces one occurrence. Fails when the text to replace is absent, so no test is vacuous. */
export function replaceOnce(text: string, from: string | RegExp, to: string): string {
  const changed = text.replace(from, to);
  if (changed === text) throw new Error(`Nothing to replace: ${String(from)}`);
  return changed;
}

/** The content of one file of a copy. Fails when the file is absent. */
export function fileOf(files: ReadonlyMap<string, string>, file: string): string {
  const content = files.get(file);
  if (content === undefined) throw new Error(`The copy holds no ${file}.`);
  return content;
}

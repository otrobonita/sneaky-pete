import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { matchesGlob } from '../core/glob.js';
import { sha256Hex } from '../core/hash.js';
import { type IgnoreRule, isIgnored, parseIgnoreFile } from '../core/ignore.js';
import { compareCodeUnits } from '../core/text.js';
import type { FileRecord, RepositoryReader, SkippedFiles } from './reader.js';

/** Files larger than this are counted and not read. */
export const MAX_FILE_BYTES = 2 * 1024 * 1024;

// Never part of the first-party source: git's own data, installed packages, Sneaky Pete's state.
const ALWAYS_SKIPPED = new Set(['.git', 'node_modules', '.sneaky-pete']);

function isBinary(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length, 8192);
  for (let i = 0; i < limit; i++) {
    if (bytes[i] === 0) return true;
  }
  return false;
}

/**
 * A repository read from a directory. It reads and nothing else: it follows no link, runs no
 * program and opens no connection. Files that git would ignore are left out, because they are
 * not part of the source. This reader cannot read git history.
 */
export class DirectoryRepositoryView implements RepositoryReader {
  readonly historyAvailable = false;
  readonly skipped: Readonly<SkippedFiles>;
  private readonly counts: SkippedFiles = { binary: 0, tooLarge: 0, links: 0 };
  private readonly contents = new Map<string, string>();
  private readonly records = new Map<string, FileRecord>();

  constructor(root: string) {
    this.walk(root, '', []);
    this.skipped = { ...this.counts };
  }

  private walk(directory: string, relative: string, inherited: readonly IgnoreRule[]): void {
    const entries = readdirSync(directory, { withFileTypes: true }).sort((a, b) =>
      compareCodeUnits(a.name, b.name),
    );
    let rules = inherited;
    const ignoreFile = entries.find((entry) => entry.name === '.gitignore' && entry.isFile());
    if (ignoreFile !== undefined) {
      const text = readFileSync(join(directory, '.gitignore'), 'utf8');
      rules = [...inherited, ...parseIgnoreFile(text, relative)];
    }
    for (const entry of entries) {
      const path = relative === '' ? entry.name : `${relative}/${entry.name}`;
      if (entry.isSymbolicLink()) {
        this.counts.links++;
        continue;
      }
      if (entry.isDirectory()) {
        if (ALWAYS_SKIPPED.has(entry.name) || isIgnored(rules, path, true)) continue;
        this.walk(join(directory, entry.name), path, rules);
        continue;
      }
      if (!entry.isFile() || isIgnored(rules, path, false)) continue;
      const full = join(directory, entry.name);
      if (statSync(full).size > MAX_FILE_BYTES) {
        this.counts.tooLarge++;
        continue;
      }
      const bytes = readFileSync(full);
      if (isBinary(bytes)) {
        this.counts.binary++;
        continue;
      }
      this.contents.set(path, bytes.toString('utf8'));
      this.records.set(path, { file: path, sha256: sha256Hex(bytes), bytes: bytes.length });
    }
  }

  list(glob: string): string[] {
    return [...this.contents.keys()].filter((file) => matchesGlob(glob, file)).sort(compareCodeUnits);
  }

  read(file: string): string {
    const content = this.contents.get(file);
    if (content === undefined) throw new Error(`No such file in the repository view: ${file}`);
    return content;
  }

  history(_file: string): string[] {
    return [];
  }

  fileRecords(): FileRecord[] {
    return [...this.records.values()].sort((a, b) => compareCodeUnits(a.file, b.file));
  }
}

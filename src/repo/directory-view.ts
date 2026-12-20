import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { matchesGlob } from '../core/glob.js';
import { sha256Hex } from '../core/hash.js';
import { type IgnoreRule, isIgnored, parseIgnoreFile } from '../core/ignore.js';
import { compareCodeUnits } from '../core/text.js';
import { gitDirectoryOf } from './git.js';
import { readIndex } from './index.js';
import type { FileRecord, GitIndexInfo, RepositoryReader, SkippedFiles } from './reader.js';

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

/** Every directory that has a path underneath it. */
function ancestorDirectories(paths: Iterable<string>): Set<string> {
  const directories = new Set<string>();
  for (const path of paths) {
    const parts = path.split('/');
    for (let i = 1; i < parts.length; i++) directories.add(parts.slice(0, i).join('/'));
  }
  return directories;
}

/**
 * A repository read from a directory. It reads and nothing else: it follows no link, runs no
 * program and opens no connection. Files that git would ignore are left out, because they are
 * not part of the source. A file that the git index tracks is read whatever an ignore rule says
 * (specification, section 4.5). This reader cannot read git history.
 */
export class DirectoryRepositoryView implements RepositoryReader {
  readonly historyAvailable = false;
  readonly skipped: Readonly<SkippedFiles>;
  readonly gitIndex: GitIndexInfo | null;
  private readonly counts: SkippedFiles = { binary: 0, tooLarge: 0, links: 0 };
  private readonly contents = new Map<string, string>();
  private readonly records = new Map<string, FileRecord>();
  private readonly tracked: ReadonlySet<string>;
  private readonly trackedDirectories: ReadonlySet<string>;
  private trackedIgnored = 0;

  constructor(root: string) {
    const gitDirectory = gitDirectoryOf(root);
    let note: string | null = null;
    let hasIndex = false;
    if (gitDirectory === null) {
      this.tracked = new Set<string>();
    } else {
      const index = readIndex(gitDirectory);
      if (index === null) {
        this.tracked = new Set<string>();
      } else {
        hasIndex = true;
        if (index.usable) {
          this.tracked = index.tracked;
        } else {
          this.tracked = new Set<string>();
          note = index.note;
        }
      }
    }
    this.trackedDirectories = ancestorDirectories(this.tracked);
    this.walk(root, '', [], false, false);
    this.skipped = { ...this.counts };
    this.gitIndex = hasIndex ? { trackedIgnored: this.trackedIgnored, note } : null;
  }

  private walk(
    directory: string,
    relative: string,
    inheritedRules: readonly IgnoreRule[],
    ignoredByRule: boolean,
    alwaysSkipped: boolean,
  ): void {
    const entries = readdirSync(directory, { withFileTypes: true }).sort((a, b) =>
      compareCodeUnits(a.name, b.name),
    );
    let rules = inheritedRules;
    const ignoreFile = entries.find((entry) => entry.name === '.gitignore' && entry.isFile());
    if (ignoreFile !== undefined) {
      const text = readFileSync(join(directory, '.gitignore'), 'utf8');
      rules = [...inheritedRules, ...parseIgnoreFile(text, relative)];
    }
    for (const entry of entries) {
      const path = relative === '' ? entry.name : `${relative}/${entry.name}`;
      if (entry.isSymbolicLink()) {
        this.counts.links++;
        continue;
      }
      if (entry.isDirectory()) {
        const byRule = ignoredByRule || isIgnored(rules, path, true);
        const always = alwaysSkipped || ALWAYS_SKIPPED.has(entry.name);
        if ((byRule || always) && !this.trackedDirectories.has(path)) continue;
        this.walk(join(directory, entry.name), path, rules, byRule, always);
        continue;
      }
      if (!entry.isFile()) continue;
      const itself = isIgnored(rules, path, false);
      const skipped = ignoredByRule || alwaysSkipped || itself;
      const isTracked = this.tracked.has(path);
      if (skipped && !isTracked) continue;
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
      if (isTracked && (ignoredByRule || itself)) this.trackedIgnored++;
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

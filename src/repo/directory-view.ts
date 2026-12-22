import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { matchesGlob } from '../core/glob.js';
import { sha256Hex } from '../core/hash.js';
import { type IgnoreRule, isIgnored, parseIgnoreFile } from '../core/ignore.js';
import { compareCodeUnits } from '../core/text.js';
import { isBinaryBytes, MAX_FILE_BYTES } from './file-bytes.js';
import { GitHistoryReader } from './git-history.js';
import { gitCommonDirectoryOf, gitDirectoryOf, readHeadCommit } from './git.js';
import { readIndex } from './index.js';
import type { FileRecord, GitIndexInfo, RepositoryReader, SkippedFiles } from './reader.js';

export { MAX_FILE_BYTES } from './file-bytes.js';

// Never part of the first-party source: git's own data, installed packages, Sneaky Pete's state.
const ALWAYS_SKIPPED = new Set(['.git', 'node_modules', '.sneaky-pete']);

/** Count the ordinary files in a folder that the read will skip whole. */
function countFiles(directory: string): number {
  let count = 0;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) count += countFiles(join(directory, entry.name));
    else if (entry.isFile()) count += 1;
  }
  return count;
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
 * (specification, section 4.5). It reads earlier versions, newest first, from the objects of
 * the git directory.
 */
export class DirectoryRepositoryView implements RepositoryReader {
  readonly skipped: Readonly<SkippedFiles>;
  readonly gitIndex: GitIndexInfo | null;
  private readonly counts: SkippedFiles = { binary: 0, tooLarge: 0, links: 0 };
  private readonly contents = new Map<string, string>();
  private readonly records = new Map<string, FileRecord>();
  private readonly tracked: ReadonlySet<string>;
  private readonly trackedDirectories: ReadonlySet<string>;
  private readonly historyReader: GitHistoryReader | null;
  private readonly historyOpenNote: string | null;
  private trackedIgnored = 0;
  private ignored = 0;
  private invalidNames = 0;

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
    let historyReader: GitHistoryReader | null = null;
    let historyOpenNote: string | null = null;
    if (gitDirectory !== null) {
      const head = readHeadCommit(root);
      if (head !== null) {
        const opened = GitHistoryReader.open(gitCommonDirectoryOf(gitDirectory, root), head);
        historyReader = opened.reader;
        historyOpenNote = opened.note;
      }
    }
    this.historyReader = historyReader;
    this.historyOpenNote = historyOpenNote;
    this.trackedDirectories = ancestorDirectories(this.tracked);
    this.walk(root, '', [], false, false);
    const skipped: SkippedFiles = { ...this.counts };
    if (this.ignored > 0) skipped.ignored = this.ignored;
    if (this.invalidNames > 0) skipped.invalidNames = this.invalidNames;
    this.skipped = skipped;
    this.gitIndex = hasIndex ? { trackedIgnored: this.trackedIgnored, note } : null;
  }

  /** False when the folder has no git history this reader can read. */
  get historyAvailable(): boolean {
    return this.historyReader !== null && this.historyReader.ok;
  }

  /** Why git history could not be read, or null when it was read or there is none. */
  get historyNote(): string | null {
    return this.historyReader !== null ? this.historyReader.note : this.historyOpenNote;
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
        if ((byRule || always) && !this.trackedDirectories.has(path)) {
          if (entry.name !== '.git') this.ignored += countFiles(join(directory, entry.name));
          continue;
        }
        try {
          this.walk(join(directory, entry.name), path, rules, byRule, always);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            this.invalidNames += 1;
            continue;
          }
          throw error;
        }
        continue;
      }
      if (!entry.isFile()) continue;
      const itself = isIgnored(rules, path, false);
      const skipped = ignoredByRule || alwaysSkipped || itself;
      const isTracked = this.tracked.has(path);
      if (skipped && !isTracked) {
        this.ignored += 1;
        continue;
      }
      const full = join(directory, entry.name);
      let size: number;
      try {
        size = statSync(full).size;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
          this.invalidNames += 1;
          continue;
        }
        throw error;
      }
      if (size > MAX_FILE_BYTES) {
        this.counts.tooLarge++;
        continue;
      }
      const bytes = readFileSync(full);
      if (isBinaryBytes(bytes)) {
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

  history(file: string): string[] {
    if (this.historyReader === null) return [];
    const versions = this.historyReader.history(file);
    const current = this.contents.get(file);
    if (current !== undefined && versions[0] === current) versions.shift();
    return versions;
  }

  fileRecords(): FileRecord[] {
    return [...this.records.values()].sort((a, b) => compareCodeUnits(a.file, b.file));
  }
}

// Reads the earlier contents of a file from the commit graph of a git directory. It walks the
// commit objects reachable from HEAD, reads their trees and blobs from loose objects and pack
// files, and returns the distinct contents of one path, newest first. Only Node built-ins are
// used and no git program is run (specification, section 4.5).

import { compareCodeUnits } from '../core/text.js';
import { isBinaryBytes, MAX_FILE_BYTES } from './file-bytes.js';
import { GitObjectError, GitObjectStore } from './git-objects.js';

export interface GitCommit {
  oid: string;
  tree: string;
  parents: string[];
  time: number;
}

interface TreeEntry {
  mode: string;
  oid: string;
}

const OBJECT_ID = /^[0-9a-f]{40}$/;

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isTreeMode(mode: string): boolean {
  return mode === '40000' || mode === '040000';
}

/** A regular file in a tree; a symlink and a submodule are not read. */
function isFileMode(mode: string): boolean {
  return mode === '100644' || mode === '100755';
}

/** Whether a path can name a tracked file: no empty, dot or dot-dot segment. */
function isPlainPath(path: string): boolean {
  if (path === '' || path.startsWith('/')) return false;
  return path.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..');
}

function parseCommit(oid: string, data: Buffer): GitCommit {
  const text = data.toString('utf8');
  const blank = text.indexOf('\n\n');
  const header = blank >= 0 ? text.slice(0, blank) : text;
  let tree = '';
  const parents: string[] = [];
  let time = 0;
  for (const line of header.split('\n')) {
    if (line.startsWith('tree ')) tree = line.slice(5).trim();
    else if (line.startsWith('parent ')) parents.push(line.slice(7).trim());
    else if (line.startsWith('committer ')) {
      const match = / (\d+) ([+-]\d{4})$/.exec(line);
      if (match?.[1] !== undefined) time = Number(match[1]);
    }
  }
  if (!OBJECT_ID.test(tree)) throw new GitObjectError(`The commit ${oid} has no tree.`);
  return { oid, tree, parents, time };
}

function parseTree(data: Buffer): Map<string, TreeEntry> {
  const entries = new Map<string, TreeEntry>();
  let at = 0;
  while (at < data.length) {
    const space = data.indexOf(0x20, at);
    if (space < 0) throw new GitObjectError('A tree entry has no mode.');
    const nul = data.indexOf(0, space + 1);
    if (nul < 0 || nul + 21 > data.length) throw new GitObjectError('A tree entry is truncated.');
    const mode = data.toString('ascii', at, space);
    const name = data.toString('utf8', space + 1, nul);
    const oid = data.toString('hex', nul + 1, nul + 21);
    entries.set(name, { mode, oid });
    at = nul + 21;
  }
  return entries;
}

/**
 * The earlier contents of files in the history of one repository. `history(file)` returns the
 * distinct contents of that path, newest first. A problem found while reading is kept in `note`
 * and the reader never throws.
 */
export class GitHistoryReader {
  private readonly store: GitObjectStore;
  private readonly commits: readonly GitCommit[];
  private readonly trees = new Map<string, Map<string, TreeEntry>>();
  private readonly texts = new Map<string, string | null>();
  private problem: string | null;
  private binaryVersions = 0;
  private oversizedVersions = 0;

  private constructor(store: GitObjectStore, commits: readonly GitCommit[], problem: string | null) {
    this.store = store;
    this.commits = commits;
    this.problem = problem;
  }

  /**
   * Opens the history that HEAD names. Returns a reader, or a note that says why no history can
   * be read through this repository.
   */
  static open(commonDirectory: string, headOid: string): { reader: GitHistoryReader | null; note: string | null } {
    try {
      if (!OBJECT_ID.test(headOid)) {
        return { reader: null, note: 'The git history could not be read: HEAD is not a SHA-1 commit.' };
      }
      const store = new GitObjectStore(commonDirectory);
      const head = store.read(headOid);
      if (head === null) {
        return { reader: null, note: `The git history could not be read: the HEAD commit ${headOid} is missing.` };
      }
      if (head.type !== 'commit') {
        return { reader: null, note: `The git history could not be read: ${headOid} is not a commit.` };
      }
      const commits = new Map<string, GitCommit>();
      const pending = [headOid];
      const missing = new Set<string>();
      while (pending.length > 0) {
        const oid = pending.pop();
        if (oid === undefined || commits.has(oid) || missing.has(oid)) continue;
        const object = store.read(oid);
        if (object === null) {
          missing.add(oid);
          continue;
        }
        if (object.type !== 'commit') throw new GitObjectError(`The object ${oid} is not a commit.`);
        const commit = parseCommit(oid, object.data);
        commits.set(oid, commit);
        for (const parent of commit.parents) pending.push(parent);
      }
      const sorted = [...commits.values()].sort(
        (a, b) => b.time - a.time || compareCodeUnits(a.oid, b.oid),
      );
      const note =
        missing.size === 0
          ? null
          : `The git history is incomplete: ${String(missing.size)} commit object${missing.size === 1 ? ' is' : 's are'} missing.`;
      return { reader: new GitHistoryReader(store, sorted, note), note: null };
    } catch (error) {
      return { reader: null, note: `The git history could not be read: ${messageOf(error)}` };
    }
  }

  /** History stays queryable after a per-file read error; `note` records the failure. */
  get ok(): boolean {
    return true;
  }

  /** Why the history is incomplete or unreadable, or null when it was read whole. */
  get note(): string | null {
    const skipped: string[] = [];
    if (this.binaryVersions > 0) skipped.push(`${String(this.binaryVersions)} binary`);
    if (this.oversizedVersions > 0) skipped.push(`${String(this.oversizedVersions)} oversized`);
    if (skipped.length === 0) return this.problem;
    const count = this.binaryVersions + this.oversizedVersions;
    const why = `The git history skipped ${skipped.join(' and ')} version${count === 1 ? '' : 's'} that could not be read as text.`;
    return this.problem === null ? why : `${this.problem} ${why}`;
  }

  /** Distinct earlier contents of `file`, newest first. */
  history(file: string): string[] {
    if (!isPlainPath(file)) return [];
    const out: string[] = [];
    const seen = new Set<string>();
    for (const commit of this.commits) {
      try {
        const blob = this.blobAt(commit.tree, file);
        if (blob === null) continue;
        const text = this.textOf(blob);
        if (text === null || seen.has(text)) continue;
        seen.add(text);
        out.push(text);
      } catch (error) {
        // A bad object for one path must not turn off history for every later file.
        this.problem = `The git history could not be read: ${messageOf(error)}`;
        break;
      }
    }
    return out;
  }

  private blobAt(treeOid: string, file: string): string | null {
    const parts = file.split('/');
    let oid = treeOid;
    for (let i = 0; i < parts.length; i++) {
      const entry = this.treeOf(oid).get(parts[i] ?? '');
      if (entry === undefined) return null;
      if (i === parts.length - 1) return isFileMode(entry.mode) ? entry.oid : null;
      if (!isTreeMode(entry.mode)) return null;
      oid = entry.oid;
    }
    return null;
  }

  private treeOf(oid: string): Map<string, TreeEntry> {
    const cached = this.trees.get(oid);
    if (cached !== undefined) return cached;
    const object = this.store.read(oid);
    if (object === null) throw new GitObjectError(`The tree object ${oid} is missing.`);
    if (object.type !== 'tree') throw new GitObjectError(`The object ${oid} is not a tree.`);
    const tree = parseTree(object.data);
    this.trees.set(oid, tree);
    return tree;
  }

  private textOf(oid: string): string | null {
    const cached = this.texts.get(oid);
    if (cached !== undefined) return cached;
    let object;
    try {
      object = this.store.read(oid);
    } catch (error) {
      if (error instanceof GitObjectError && /too large/i.test(error.message)) {
        this.oversizedVersions += 1;
        this.texts.set(oid, null);
        return null;
      }
      throw error;
    }
    if (object === null) throw new GitObjectError(`The blob object ${oid} is missing.`);
    if (object.type !== 'blob') throw new GitObjectError(`The object ${oid} is not a blob.`);
    let text: string | null;
    if (object.data.length > MAX_FILE_BYTES) {
      this.oversizedVersions += 1;
      text = null;
    } else if (isBinaryBytes(object.data)) {
      this.binaryVersions += 1;
      text = null;
    } else text = object.data.toString('utf8');
    this.texts.set(oid, text);
    return text;
  }
}

import { existsSync, readFileSync, statSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';

const OBJECT_ID = /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/;
// A reference name is read from the repository, so it is checked before it is used as a path.
const SAFE_REF = /^refs\/[A-Za-z0-9._/-]+$/;

function readTrimmed(path: string): string | null {
  try {
    return readFileSync(path, 'utf8').trim();
  } catch {
    return null;
  }
}

/** True when `candidate` is `root` itself or somewhere below it. A `.git` pointer may not escape. */
function isInside(root: string, candidate: string): boolean {
  const fromRoot = relative(resolve(root), resolve(candidate));
  return fromRoot === '' || (!fromRoot.startsWith('..') && !isAbsolute(fromRoot));
}

/**
 * The path of the git directory of a repository, or null when `root` is not the top of a git
 * repository. A `.git` that is a file points at the real git directory of a linked worktree.
 */
export function gitDirectoryOf(root: string): string | null {
  const gitDirectory = join(root, '.git');
  const stat = statSync(gitDirectory, { throwIfNoEntry: false });
  if (stat === undefined) return null;
  if (stat.isDirectory()) return gitDirectory;
  if (stat.isFile()) {
    const pointer = /^gitdir:\s*(.+)$/.exec(readTrimmed(gitDirectory) ?? '');
    if (pointer?.[1] === undefined) return null;
    const resolved = resolve(root, pointer[1]);
    if (!isInside(root, resolved)) return null;
    return resolved;
  }
  return null;
}

/**
 * The git directory that holds the shared objects and references of a worktree, usually the git
 * directory itself.
 */
export function gitCommonDirectoryOf(gitDirectory: string, root: string): string {
  const common = readTrimmed(join(gitDirectory, 'commondir'));
  if (common === null) return gitDirectory;
  const resolved = resolve(gitDirectory, common);
  // A `commondir` pointer is repository content too: it may not lead outside the folder read.
  return isInside(root, resolved) ? resolved : gitDirectory;
}

/**
 * The commit that HEAD names, read from the files of the git directory. No program is run.
 * Returns null when `root` is not the top of a git repository, or has no commit yet.
 */
export function readHeadCommit(root: string): string | null {
  const gitDirectory = gitDirectoryOf(root);
  if (gitDirectory === null) return null;
  const head = readTrimmed(join(gitDirectory, 'HEAD'));
  if (head === null) return null;
  if (OBJECT_ID.test(head)) return head;
  const reference = /^ref:\s*(.+)$/.exec(head)?.[1];
  if (reference === undefined || !SAFE_REF.test(reference) || reference.split('/').includes('..')) {
    return null;
  }
  const commonDirectory = gitCommonDirectoryOf(gitDirectory, root);
  for (const directory of [gitDirectory, commonDirectory]) {
    const loose = readTrimmed(join(directory, ...reference.split('/')));
    if (loose !== null && OBJECT_ID.test(loose)) return loose;
  }
  const packedPath = join(commonDirectory, 'packed-refs');
  if (existsSync(packedPath)) {
    for (const line of (readTrimmed(packedPath) ?? '').split('\n')) {
      const match = /^([0-9a-f]{40,64}) (\S+)$/.exec(line.trim());
      if (match?.[1] !== undefined && match[2] === reference && OBJECT_ID.test(match[1])) {
        return match[1];
      }
    }
  }
  return null;
}

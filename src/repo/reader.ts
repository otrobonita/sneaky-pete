import { sha256Hex } from '../core/hash.js';
import type { RepositoryView } from '../core/types.js';

/** What the evidence chain records about one file that was read (specification, section 9.2). */
export interface FileRecord {
  file: string; // repository-relative, forward slashes
  sha256: string; // of the file's bytes
  bytes: number;
}

/** Files that were listed and not read, by reason. */
export interface SkippedFiles {
  binary: number;
  tooLarge: number;
  links: number;
}

/**
 * A repository reader as the engine sees it. A check gets the narrower `RepositoryView`: it can
 * list and read, and nothing else.
 */
export interface RepositoryReader extends RepositoryView {
  /** One record per readable file, sorted by path. */
  fileRecords(): FileRecord[];
  readonly skipped: Readonly<SkippedFiles>;
}

/** The record of a file whose content is held as text. Its bytes are the UTF-8 encoding. */
export function recordOfText(file: string, content: string): FileRecord {
  const bytes = Buffer.from(content, 'utf8');
  return { file, sha256: sha256Hex(bytes), bytes: bytes.length };
}

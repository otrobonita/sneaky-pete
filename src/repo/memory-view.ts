import { matchesGlob } from '../core/glob.js';
import { compareCodeUnits } from '../core/text.js';
import { type FileRecord, type GitIndexInfo, type RepositoryReader, type SkippedFiles, recordOfText } from './reader.js';

/** A repository held in memory. The bench and the tests use it; nothing touches the disk. */
export class MemoryRepositoryView implements RepositoryReader {
  readonly historyAvailable: boolean;
  readonly skipped: Readonly<SkippedFiles> = { binary: 0, tooLarge: 0, links: 0 };
  readonly gitIndex: GitIndexInfo | null = null;
  readonly historyNote: string | null = null;
  private readonly files: Map<string, string>;
  private readonly earlier: Map<string, string[]>;

  /**
   * @param files   path to content, with repository-relative paths and forward slashes
   * @param history path to earlier contents, newest first. Leave it out for "no history reader".
   */
  constructor(files: ReadonlyMap<string, string>, history?: ReadonlyMap<string, readonly string[]>) {
    this.files = new Map(files);
    this.earlier = new Map();
    for (const [file, versions] of history ?? []) this.earlier.set(file, [...versions]);
    this.historyAvailable = history !== undefined;
  }

  list(glob: string): string[] {
    return [...this.files.keys()].filter((file) => matchesGlob(glob, file)).sort(compareCodeUnits);
  }

  read(file: string): string {
    const content = this.files.get(file);
    if (content === undefined) throw new Error(`No such file in the repository view: ${file}`);
    return content;
  }

  history(file: string): string[] {
    return [...(this.earlier.get(file) ?? [])];
  }

  fileRecords(): FileRecord[] {
    return this.list('**').map((file) => recordOfText(file, this.read(file)));
  }
}

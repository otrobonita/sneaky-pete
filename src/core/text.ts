// Text helpers shared by the checks. Nothing here reads a file, a clock or the network.

/** Compare two strings by UTF-16 code units. Core output never uses a locale comparison. */
export function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

// What ends a line (specification, section 3.2): a line feed, a carriage return, the pair of
// both, or one of the two Unicode line separators. Some languages end a line, and with it a
// comment, at each of these. A check that reads line by line must do the same, or a file that
// ends its lines in an unusual way would hide what it holds.
const LINE_BREAK = /\r\n|[\n\r\u2028\u2029]/;
const LINE_FEED = 0x0a;
const CARRIAGE_RETURN = 0x0d;
const LINE_SEPARATOR = 0x2028;
const PARAGRAPH_SEPARATOR = 0x2029;

/** Lines without their terminators. A final line break does not add an empty last line. */
export function splitLines(content: string): string[] {
  const lines = content.split(LINE_BREAK);
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

/** The 1-based line that holds the character at `index`, counted as `splitLines` counts. */
export function lineOfIndex(content: string, index: number): number {
  let line = 1;
  const end = Math.min(index, content.length);
  for (let i = 0; i < end; i++) {
    const code = content.charCodeAt(i);
    if (code === LINE_FEED || code === LINE_SEPARATOR || code === PARAGRAPH_SEPARATOR) {
      line++;
    } else if (code === CARRIAGE_RETURN && content.charCodeAt(i + 1) !== LINE_FEED) {
      // A carriage return before a line feed is half of one line break. The line feed counts.
      line++;
    }
  }
  return line;
}

/** Shannon entropy in bits per character. */
export function shannonEntropy(text: string): number {
  const counts = new Map<string, number>();
  let total = 0;
  for (const character of text) {
    counts.set(character, (counts.get(character) ?? 0) + 1);
    total++;
  }
  if (total === 0) return 0;
  let bits = 0;
  for (const count of counts.values()) {
    const share = count / total;
    bits -= share * Math.log2(share);
  }
  return bits;
}

export function baseName(file: string): string {
  const slash = file.lastIndexOf('/');
  return slash < 0 ? file : file.slice(slash + 1);
}

/** The lower-case extension with its dot, or '' when the name has none. */
export function extensionOf(file: string): string {
  const base = baseName(file);
  const dot = base.lastIndexOf('.');
  return dot <= 0 ? '' : base.slice(dot).toLowerCase();
}

export type CommentStyle = 'hash' | 'slash' | 'none';

const SLASH_EXTENSIONS = new Set([
  '.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs', '.go', '.java', '.kt', '.cs',
  '.php', '.rs', '.c', '.h', '.cpp', '.swift', '.scala', '.groovy',
]);
const HASH_EXTENSIONS = new Set([
  '.sh', '.bash', '.zsh', '.py', '.rb', '.yml', '.yaml', '.toml', '.conf', '.cfg', '.ini',
  '.properties', '.ps1', '.tf', '.env', '.mk',
]);
const NO_COMMENT_EXTENSIONS = new Set(['.json', '.pem', '.crt', '.key', '.csv', '.lock']);
const DOC_EXTENSIONS = new Set(['.md', '.mdx', '.txt', '.rst', '.adoc']);

/** Prose files. The agent-residue checks do not read them: a warning in a README is not a flaw. */
export function isDocumentation(file: string): boolean {
  return DOC_EXTENSIONS.has(extensionOf(file));
}

export function commentStyleOf(file: string): CommentStyle {
  const extension = extensionOf(file);
  if (SLASH_EXTENSIONS.has(extension)) return 'slash';
  if (HASH_EXTENSIONS.has(extension)) return 'hash';
  if (NO_COMMENT_EXTENSIONS.has(extension) || DOC_EXTENSIONS.has(extension)) return 'none';
  const base = baseName(file);
  if (base === 'Jenkinsfile') return 'slash';
  // Dot files, container files, make files and scripts without an extension use '#'.
  return base.startsWith('.') || extension === '' ? 'hash' : 'none';
}

/**
 * Removes a comment from one line: a whole-line comment, or one that follows code and sits
 * outside quotes. Returns '' for a line that is only a comment.
 */
export function stripComment(line: string, style: CommentStyle): string {
  if (style === 'none') return line;
  if (style === 'slash') {
    const trimmed = line.trimStart();
    if (trimmed.startsWith('*')) return '';
    if (trimmed.startsWith('/*')) {
      const start = line.length - trimmed.length;
      const end = line.indexOf('*/', start + 2);
      if (end < 0) return '';
      // A closed one-line block comment does not hide code after it.
      return stripComment(line.slice(end + 2), style);
    }
  }
  let quote = '';
  for (let i = 0; i < line.length; i++) {
    const character = line.charAt(i);
    if (quote !== '') {
      if (character === '\\') i++;
      else if (character === quote) quote = '';
      continue;
    }
    if (character === '"' || character === "'" || character === '`') {
      quote = character;
      continue;
    }
    const previous = i === 0 ? ' ' : line.charAt(i - 1);
    if (style === 'hash' && character === '#' && /\s/.test(previous)) return line.slice(0, i);
    if (
      style === 'slash' &&
      character === '/' &&
      line.charAt(i + 1) === '/' &&
      /[\s;,{})]/.test(previous)
    ) {
      return line.slice(0, i);
    }
  }
  return line;
}

/** Splits an identifier into lower-case words: `apiSecretKey`, `API_SECRET-KEY` and so on. */
export function identifierWords(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word !== '');
}

// The two markers of section 8.1 of the specification. The file marker is built from two parts
// so that a source file which only names it is not itself marked.
export const SYNTHETIC_FILE_MARKER = 'sneaky-pete:' + 'synthetic-fixture';
export const SYNTHETIC_VALUE_MARKER = 'SPFIXTURE';

/** How many lines at the top of a file are read for the file marker. */
export const SYNTHETIC_MARKER_LINES = 5;

/** True when one of the first five lines of a file carries the synthetic-fixture marker. */
export function isMarkedSynthetic(content: string): boolean {
  const breaks = new RegExp(LINE_BREAK.source, 'g');
  let end = content.length;
  for (let line = 1; line <= SYNTHETIC_MARKER_LINES; line++) {
    const match = breaks.exec(content);
    if (match === null) break;
    if (line === SYNTHETIC_MARKER_LINES) end = match.index;
  }
  return content.slice(0, end).includes(SYNTHETIC_FILE_MARKER);
}

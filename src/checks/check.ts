// The contract between a lane 0 check and the engine. A check reads the repository only through
// `RepositoryView`. It opens no file, runs no program and makes no request.

import {
  baseName,
  commentStyleOf,
  extensionOf,
  isDocumentation,
  isMarkedSynthetic,
  splitLines,
  stripComment,
} from '../core/text.js';
import type { CatalogId, RepositoryView } from '../core/types.js';

export interface Detection {
  detector: string; // stable name of the rule part that fired
  file: string;
  line: number; // 1-based line in the working tree; 0 when the value is only in history
  inHistory: boolean;
  detail: string; // a redacted value that tells two detections on one line apart, or ''
  what: string; // one sentence: what was read
  fix: string; // one sentence: what to do about it
}

export interface CheckOutcome {
  detections: Detection[];
  filesChecked: number;
  skippedSynthetic: string[]; // files left out because they carry the synthetic-fixture marker
  skippedOutOfScope: number; // files the rule does not read: documentation, tests and the like
}

export interface LaneZeroCheck {
  catalogId: CatalogId;
  /** A short phrase for the status line: "secrets in source". */
  looksFor: string;
  /** What this check leaves out when the reader cannot read history. '' when nothing. */
  historyNote: string;
  run(view: RepositoryView): CheckOutcome;
}

/** The stable subject of a detection: file, detector and, where needed, the redacted value. */
export function subjectOf(detection: Detection): string {
  const detector = detection.inHistory ? `history.${detection.detector}` : detection.detector;
  const detail = detection.detail === '' ? '' : `:${detection.detail}`;
  return `${detection.file}#${detector}${detail}`;
}

const TEST_SEGMENTS = new Set([
  'test', 'tests', '__tests__', 'spec', 'specs', 'e2e', 'fixtures', '__fixtures__', '__mocks__',
  'mocks', 'testdata', 'testing',
]);

/** Test code and test data, by path. */
export function isTestPath(file: string): boolean {
  const segments = file.toLowerCase().split('/');
  const base = segments.pop() ?? '';
  if (segments.some((segment) => TEST_SEGMENTS.has(segment))) return true;
  return /[._-](?:test|spec)\.[a-z0-9]+$/.test(base) || /^test_.+\.py$/.test(base) || base === 'conftest.py';
}

const LOCK_FILES = new Set([
  'package-lock.json', 'npm-shrinkwrap.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lock',
  'composer.lock', 'Cargo.lock', 'Gemfile.lock', 'poetry.lock', 'uv.lock', 'go.sum',
]);

/** Generated files that hold no hand-written lines: lockfiles, minified bundles, source maps. */
export function isGeneratedFile(file: string): boolean {
  const base = baseName(file);
  return LOCK_FILES.has(base) || /\.min\.(?:js|css)$/.test(base) || extensionOf(file) === '.map';
}

export interface FileSelection {
  files: { file: string; content: string }[];
  skippedSynthetic: string[];
  skippedOutOfScope: number;
}

/**
 * The files a check reads. Files that carry the synthetic-fixture marker are always left out
 * and named, so the exclusion shows in the evidence.
 */
export function selectFiles(
  view: RepositoryView,
  inScope: (file: string) => boolean,
): FileSelection {
  const selection: FileSelection = { files: [], skippedSynthetic: [], skippedOutOfScope: 0 };
  for (const file of view.list('**')) {
    if (!inScope(file)) {
      selection.skippedOutOfScope++;
      continue;
    }
    const content = view.read(file);
    if (isMarkedSynthetic(content)) {
      selection.skippedSynthetic.push(file);
      continue;
    }
    selection.files.push({ file, content });
  }
  return selection;
}

/** The lines of a source file with its comments removed, as line checks must read them. */
export function readCodeLines(file: string, content: string): string[] {
  const style = commentStyleOf(file);
  return splitLines(content).map((line) => stripComment(line, style));
}

/** The brace block that encloses a line, or a short window for top-level code. */
export function codeBlockAround(lines: readonly string[], index: number): readonly string[] {
  let depth = 0;
  let start = -1;
  outer: for (let j = index; j >= 0; j -= 1) {
    const code = lines[j] ?? '';
    for (let i = code.length - 1; i >= 0; i -= 1) {
      const ch = code.charAt(i);
      if (ch === '}') depth += 1;
      else if (ch === '{') {
        if (depth === 0) {
          start = j;
          break outer;
        }
        depth -= 1;
      }
    }
  }
  if (start < 0) return [lines[index] ?? ''];
  depth = 0;
  for (let j = start; j < lines.length; j += 1) {
    const code = lines[j] ?? '';
    for (let i = 0; i < code.length; i += 1) {
      const ch = code.charAt(i);
      if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) return lines.slice(start, j + 1);
      }
    }
  }
  return lines.slice(start);
}

/** Hand-written files that are not prose. The agent-residue checks read these. */
export function isCodeOrConfiguration(file: string): boolean {
  return !isDocumentation(file) && !isGeneratedFile(file);
}

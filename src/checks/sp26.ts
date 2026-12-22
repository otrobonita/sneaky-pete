// SP-26: the address of an outbound request is tainted, with no allow-list on the path
// (specification, section 3).

import { commentStyleOf, splitLines, stripComment } from '../core/text.js';
import type { RepositoryView } from '../core/types.js';
import {
  type CheckOutcome,
  type Detection,
  type LaneZeroCheck,
  isCodeOrConfiguration,
  isTestPath,
  selectFiles,
} from './check.js';

const DETECTOR = 'ssrf';
const OUTBOUND = /\b(?:httpGet|httpPost|httpRequest|axios(?:\.\w+)?|request|fe[t]ch)\s*\(/;
const ALLOWLIST = /startsWith\s*\(|allow(?:list|List)|ALLOW(?:ED|_LIST)|hostname|new URL\s*\(/;
const WHAT = 'The address of an outbound request is tainted, with no allow-list on the path.';
const FIX = 'Resolve the address against an allow-list of hosts before the request.';

/** The nearest enclosing brace block, or a short window for top-level code. */
function blockBefore(lines: readonly string[], index: number): readonly string[] {
  let depth = 0;
  let start = Math.max(0, index - 3);
  for (let j = index; j >= 0; j -= 1) {
    const code = lines[j] ?? '';
    for (let i = code.length - 1; i >= 0; i -= 1) {
      const ch = code.charAt(i);
      if (ch === '}') depth += 1;
      else if (ch === '{') {
        if (depth === 0) return lines.slice(j, index + 1);
        depth -= 1;
      }
    }
  }
  return lines.slice(start, index + 1);
}

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    const style = commentStyleOf(file);
    const lines = splitLines(content).map((line) => stripComment(line, style));
    lines.forEach((line, index) => {
      if (!OUTBOUND.test(line)) return;
      if (blockBefore(lines, index).some((candidate) => ALLOWLIST.test(candidate))) return;
      detections.push({
        detector: DETECTOR,
        file,
        line: index + 1,
        inHistory: false,
        detail: '',
        what: WHAT,
        fix: FIX,
      });
    });
  }
  return {
    detections,
    filesChecked: selection.files.length,
    skippedSynthetic: selection.skippedSynthetic,
    skippedOutOfScope: selection.skippedOutOfScope,
  };
}

export const sp26: LaneZeroCheck = {
  catalogId: 'SP-26',
  looksFor: 'server-side requests to tainted addresses',
  historyNote: '',
  run,
};

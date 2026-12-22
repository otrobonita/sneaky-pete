// SP-33: a list endpoint or body parser has no size limit (specification, section 3).

import { codeBlockAround, readCodeLines } from './check.js';
import type { RepositoryView } from '../core/types.js';
import {
  type CheckOutcome,
  type Detection,
  type LaneZeroCheck,
  isCodeOrConfiguration,
  isTestPath,
  selectFiles,
} from './check.js';

const DETECTOR = 'unbounded-input';
const UNBOUNDED = /\.map\s*\(/;
const BOUND = /\.length\b|\bsize\b|\blimit\b/i;
const WHAT = 'A list parsed from the request is used with no maximum size.';
const FIX = 'Reject an input larger than a fixed maximum before using it.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    const lines = readCodeLines(file, content);
    lines.forEach((line, index) => {
      if (!UNBOUNDED.test(line)) return;
      if (codeBlockAround(lines, index).some((candidate) => BOUND.test(candidate))) return;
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

export const sp33: LaneZeroCheck = {
  catalogId: 'SP-33',
  looksFor: 'unbounded inputs',
  historyNote: '',
  run,
};

// SP-50: a retrieval query with no per-user or per-tenant filter
// (specification, section 3).

import { readCodeLines } from './check.js';
import type { RepositoryView } from '../core/types.js';
import {
  type CheckOutcome,
  type Detection,
  type LaneZeroCheck,
  isCodeOrConfiguration,
  isTestPath,
  selectFiles,
} from './check.js';

const DETECTOR = 'retrieval-without-isolation';
const UNFILTERED = /\.query\s*\(\s*query\s*\)/;
const WHAT = 'A retrieval query has no per-user or per-tenant filter.';
const FIX = 'Add the caller’s user or tenant filter to the retrieval query.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    readCodeLines(file, content).forEach((line, index) => {
      if (!UNFILTERED.test(line)) return;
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

export const sp50: LaneZeroCheck = {
  catalogId: 'SP-50',
  looksFor: 'retrieval stores without per-user isolation',
  historyNote: '',
  run,
};

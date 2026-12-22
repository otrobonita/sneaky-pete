// SP-34: a catch block around a guard continues as success (specification, section 3).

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

const DETECTOR = 'error-fails-open';
const CATCH = /\bcatch\b/;
const ALLOWS = /\breturn\s+true\b/;
const WHAT = 'A catch block around a guard continues as success.';
const FIX = 'Return deny when the guard throws, and log the failure.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    const lines = readCodeLines(file, content);
    if (!lines.some((line) => CATCH.test(line))) continue;
    lines.forEach((line, index) => {
      if (!ALLOWS.test(line)) return;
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

export const sp34: LaneZeroCheck = {
  catalogId: 'SP-34',
  looksFor: 'guards that fail open',
  historyNote: '',
  run,
};

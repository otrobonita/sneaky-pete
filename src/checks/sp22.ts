// SP-22: a secret-like or personal field is logged (specification, section 3).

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

const DETECTOR = 'secret-in-log';
const LOG_SECRET = /\b(?:console\.(?:log|error|warn|info|debug)|logger\.\w+)\s*\([^)]*\b(?:password|passwd|secret|token)\b/i;
const WHAT = 'A secret-like or personal field is passed to a log call.';
const FIX = 'Log only a stable identifier, never the field itself.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    readCodeLines(file, content).forEach((line, index) => {
      if (!LOG_SECRET.test(line)) return;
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

export const sp22: LaneZeroCheck = {
  catalogId: 'SP-22',
  looksFor: 'secrets and personal fields in logs',
  historyNote: '',
  run,
};

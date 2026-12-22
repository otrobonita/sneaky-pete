// SP-25: a tainted path reaches a file interface without normalization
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

const DETECTOR = 'path-traversal';
const PATH_CALL = /\bpath\s*\.\s*(?:join|resolve)\s*\(/;
const SAFE = /\b(?:basename|normalize)\b/;
const WHAT = 'A tainted path reaches a file interface without normalization.';
const FIX = 'Reduce the name with path.basename and check the result against the base folder.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    readCodeLines(file, content).forEach((line, index) => {
      if (!PATH_CALL.test(line) || SAFE.test(line)) return;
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

export const sp25: LaneZeroCheck = {
  catalogId: 'SP-25',
  looksFor: 'paths taken from the request',
  historyNote: '',
  run,
};

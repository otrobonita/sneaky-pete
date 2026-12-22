// SP-11: a token is decoded without checking its signature, or the verifier is not pinned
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

const DETECTOR = 'jwt-not-verified';
export const PATTERNS: readonly RegExp[] = [
  /JSON\.parse\(\s*Buffer\.from\(\s*[A-Za-z_$][\w$]*\.split\(\s*['"]\.['"]\s*\)\[1\]/,
  /\bjwt\.decode\s*\(/,
];
const WHAT = 'A token is decoded without checking its signature.';
const FIX = 'Verify the token with the library verifier and a pinned algorithm.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    readCodeLines(file, content).forEach((line, index) => {
      if (!PATTERNS.some((pattern) => pattern.test(line))) return;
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

export const sp11: LaneZeroCheck = {
  catalogId: 'SP-11',
  looksFor: 'tokens accepted without verification',
  historyNote: '',
  run,
};

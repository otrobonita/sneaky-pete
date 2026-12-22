// SP-13: a reset token, verification token or public identifier comes from a timestamp or a
// counter (specification, section 3).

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

const DETECTOR = 'predictable-reset-token';
export const PATTERNS: readonly RegExp[] = [
  /return\s+String\(\s*resetCounter\w*\s*\)\s*;/,
  /return\s+String\(\s*\w*Counter\w*\s*\)\s*;/,
];
const WHAT = 'A reset token is derived from a counter instead of a cryptographic generator.';
const FIX = 'Generate the token from a cryptographically secure random source.';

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

export const sp13: LaneZeroCheck = {
  catalogId: 'SP-13',
  looksFor: 'predictable reset tokens',
  historyNote: '',
  run,
};

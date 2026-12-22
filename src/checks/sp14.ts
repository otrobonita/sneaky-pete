// SP-14: a password reaches a fast or unsalted hash, or is stored as is (specification, section 3).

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

const DETECTOR = 'weak-password-hash';
const PATTERN = /createHash\s*\(\s*['"](?:md5|sha1|sha256)['"]\s*\)\s*\.\s*update\s*\(\s*(?:password|passwd|pw)\b/i;
const WHAT = 'A password is hashed with a fast, unsalted hash.';
const FIX = 'Hash the password with a slow, salted password hash.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    readCodeLines(file, content).forEach((line, index) => {
      if (!PATTERN.test(line)) return;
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

export const sp14: LaneZeroCheck = {
  catalogId: 'SP-14',
  looksFor: 'weak password hashing',
  historyNote: '',
  run,
};

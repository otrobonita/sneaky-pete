// SP-31: a login route has no rate limit (specification, section 3).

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

const DETECTOR = 'no-brute-force-limit';
const CHECK_PASSWORD = /\bcheckPassword\s*\(/;
const LIMIT = /limitAttempts|rateLimit|rate.?limit/i;
const WHAT = 'A login route checks the password with no rate limit on the path.';
const FIX = 'Throttle the attempt per account before the password is checked.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    const lines = readCodeLines(file, content);
    lines.forEach((line, index) => {
      if (!CHECK_PASSWORD.test(line)) return;
      if (codeBlockAround(lines, index).some((candidate) => LIMIT.test(candidate))) return;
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

export const sp31: LaneZeroCheck = {
  catalogId: 'SP-31',
  looksFor: 'login routes with no brute-force limit',
  historyNote: '',
  run,
};

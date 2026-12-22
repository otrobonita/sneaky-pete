// SP-15: a redirect target is taken from the request without an allow-list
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

const DETECTOR = 'open-redirect';
const PATTERN = /\bredirect\s*\(\s*[A-Za-z_$][\w$]*\s*\)/;
const WHAT = 'A redirect target comes from the request without an allow-list.';
const FIX = 'Resolve the target against an allow-list before redirecting.';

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

export const sp15: LaneZeroCheck = {
  catalogId: 'SP-15',
  looksFor: 'redirects without an allow-list',
  historyNote: '',
  run,
};

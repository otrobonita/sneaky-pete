// SP-18: a development default is left on in production configuration (specification, section 3).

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

const DETECTOR = 'development-default-in-production';
const DEBUG_FLAG = /\bdebug\s*:\s*true\b/i;
const VERBOSE_ERRORS = /\bverboseErrors\s*:\s*true\b/;
const WHAT = 'A development default is left on in production configuration.';
const FIX = 'Turn the debug default off outside development.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    let reported = false;
    readCodeLines(file, content).forEach((line, index) => {
      if (reported || (!DEBUG_FLAG.test(line) && !VERBOSE_ERRORS.test(line))) return;
      reported = true;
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

export const sp18: LaneZeroCheck = {
  catalogId: 'SP-18',
  looksFor: 'development defaults left on',
  historyNote: '',
  run,
};

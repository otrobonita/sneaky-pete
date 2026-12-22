// SP-29: a handler declares a type with no runtime schema parse on the path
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

const DETECTOR = 'missing-runtime-validation';
const ANY_TYPE = /:\s*any\b/;
const PARSE = /\.parse\s*\(/;
const WHAT = 'A handler declares a type at compile time only, with no runtime schema parse.';
const FIX = 'Parse the input with a runtime schema before it reaches the sink.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    if (PARSE.test(content)) continue;
    readCodeLines(file, content).forEach((line, index) => {
      if (!ANY_TYPE.test(line)) return;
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

export const sp29: LaneZeroCheck = {
  catalogId: 'SP-29',
  looksFor: 'input checked at compile time only',
  historyNote: '',
  run,
};

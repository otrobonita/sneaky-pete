// SP-30: the whole request body is passed to a create or update on a model that has
// privileged fields (specification, section 3).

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

const DETECTOR = 'mass-assignment';
const WHOLE_BODY = /\.(?:update|create)\s*\(\s*[^,()]+\s*,\s*(?:body|req\.body)\b/;
const WHAT = 'The whole request body is passed to a create or update.';
const FIX = 'Pick the allowed fields explicitly before the write.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    readCodeLines(file, content).forEach((line, index) => {
      if (!WHOLE_BODY.test(line)) return;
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

export const sp30: LaneZeroCheck = {
  catalogId: 'SP-30',
  looksFor: 'privileged fields writable by the caller',
  historyNote: '',
  run,
};

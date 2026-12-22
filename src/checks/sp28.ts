// SP-28: the server uses a price, total, quantity, discount or role from the request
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

const DETECTOR = 'trusts-client-computed-value';
const CLIENT_VALUE = /\bcharge\s*\([^)]*\.\s*(?:price|total|amount|quantity|discount|role)\b/;
const WHAT = 'The server uses a price or another value from the request where an authoritative value exists.';
const FIX = 'Look the price up on the server instead of taking it from the request.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    readCodeLines(file, content).forEach((line, index) => {
      if (!CLIENT_VALUE.test(line)) return;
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

export const sp28: LaneZeroCheck = {
  catalogId: 'SP-28',
  looksFor: 'values the client computed and the server trusted',
  historyNote: '',
  run,
};

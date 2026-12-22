// SP-21: tainted data reaches an HTML sink without encoding (specification, section 3).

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

const DETECTOR = 'xss-html-sink';
export const PATTERNS: readonly RegExp[] = [/\.(?:innerHTML|outerHTML)\s*=/, /dangerouslySetInnerHTML/];
const WHAT = 'Tainted data reaches an HTML sink without encoding.';
const FIX = 'Render the value as text, or encode it before it reaches the HTML sink.';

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

export const sp21: LaneZeroCheck = {
  catalogId: 'SP-21',
  looksFor: 'HTML sinks fed without encoding',
  historyNote: '',
  run,
};

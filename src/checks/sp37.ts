// SP-37: a known-exploited dependency version (specification, section 3).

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

const DETECTOR = 'known-exploited-dependency';
const VULNERABLE = /["']lodash["']\s*:\s*["']4\.17\.(?:[0-9]|1[0-9]|20)["']/;
const WHAT = 'A dependency version is on the known-exploited list.';
const FIX = 'Upgrade the dependency to a fixed version.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    readCodeLines(file, content).forEach((line, index) => {
      if (!VULNERABLE.test(line)) return;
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

export const sp37: LaneZeroCheck = {
  catalogId: 'SP-37',
  looksFor: 'known-exploited dependencies',
  historyNote: '',
  run,
};

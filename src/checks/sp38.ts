// SP-38: an unpinned direct dependency in a deployable app (specification, section 3).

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

const DETECTOR = 'unpinned-dependency';
const WILDCARD = /["'][\w-]+["']\s*:\s*["'][*^~]/;
const WHAT = 'A direct dependency is unpinned.';
const FIX = 'Pin the dependency to an exact version and commit the lockfile.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    readCodeLines(file, content).forEach((line, index) => {
      if (!WILDCARD.test(line)) return;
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

export const sp38: LaneZeroCheck = {
  catalogId: 'SP-38',
  looksFor: 'unpinned dependencies',
  historyNote: '',
  run,
};

// SP-40: a container runs as root (specification, section 3).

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

const DETECTOR = 'unsafe-container-setting';
const USER_ROOT = /^\s*USER\s+root\b/i;
const WHAT = 'A container runs as root.';
const FIX = 'Create an unprivileged user and run the container as that user.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    if (!file.endsWith('Dockerfile') && !file.endsWith('.dockerfile')) continue;
    readCodeLines(file, content).forEach((line, index) => {
      if (!USER_ROOT.test(line)) return;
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

export const sp40: LaneZeroCheck = {
  catalogId: 'SP-40',
  looksFor: 'unsafe container defaults',
  historyNote: '',
  run,
};

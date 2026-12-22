// SP-39: a weak setting in a pipeline workflow (specification, section 3).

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

const DETECTOR = 'weak-pipeline-setting';
const WRITE_ALL = /^\s*permissions\s*:\s*write-all\b/;
const WHAT = 'A pipeline workflow grants the token write-all permissions.';
const FIX = 'Grant readonly permissions, or only the scopes the job needs.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    if (!file.endsWith('.yml') && !file.endsWith('.yaml')) continue;
    readCodeLines(file, content).forEach((line, index) => {
      if (!WRITE_ALL.test(line)) return;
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

export const sp39: LaneZeroCheck = {
  catalogId: 'SP-39',
  looksFor: 'weak pipeline settings',
  historyNote: '',
  run,
};

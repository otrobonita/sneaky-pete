// SP-32: a costly operation is called with no quota guard per identity
// (specification, section 3).

import { codeBlockAround, readCodeLines } from './check.js';
import type { RepositoryView } from '../core/types.js';
import {
  type CheckOutcome,
  type Detection,
  type LaneZeroCheck,
  isCodeOrConfiguration,
  isTestPath,
  selectFiles,
} from './check.js';

const DETECTOR = 'no-cost-quota';
const COSTLY = /\bcallModel\s*\(/;
const QUOTA = /checkQuota|quota/i;
const WHAT = 'A costly operation is called with no quota guard per identity.';
const FIX = 'Budget the operation per identity before the call.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    const lines = readCodeLines(file, content);
    lines.forEach((line, index) => {
      if (!COSTLY.test(line)) return;
      if (codeBlockAround(lines, index).some((candidate) => QUOTA.test(candidate))) return;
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

export const sp32: LaneZeroCheck = {
  catalogId: 'SP-32',
  looksFor: 'costly calls without a quota guard',
  historyNote: '',
  run,
};

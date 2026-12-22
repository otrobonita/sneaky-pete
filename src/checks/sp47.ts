// SP-47: untrusted content drives a tool that has side effects, with no approval step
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

const DETECTOR = 'untrusted-content-tool-call';
const TOOL_CALL = /\brunTool\s*\(/;
const APPROVAL = /\bapprove\s*\(/;
const WHAT = 'Untrusted content drives a tool that has side effects, with no approval step.';
const FIX = 'Require an approval step before the tool runs.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    const lines = readCodeLines(file, content);
    lines.forEach((line, index) => {
      if (!TOOL_CALL.test(line)) return;
      if (codeBlockAround(lines, index).some((candidate) => APPROVAL.test(candidate))) return;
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

export const sp47: LaneZeroCheck = {
  catalogId: 'SP-47',
  looksFor: 'untrusted content driving side-effect tools',
  historyNote: '',
  run,
};

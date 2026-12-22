// SP-44: a guard whose every path returns allow (specification, section 3).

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

const DETECTOR = 'placeholder-allows-all';
const ALWAYS_TRUE = /^\s*return\s+true\s*;\s*$/;
const FUNCTION_LINE = /\bfunction\b/;
const WHAT = 'A guard returns true on every path.';
const FIX = 'Make the guard check the caller, or delete it so it cannot look like a check.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    const lines = readCodeLines(file, content);
    for (let index = 1; index < lines.length; index += 1) {
      const line = lines[index] ?? '';
      const previous = lines[index - 1] ?? '';
      if (!ALWAYS_TRUE.test(line) || !FUNCTION_LINE.test(previous)) continue;
      detections.push({
        detector: DETECTOR,
        file,
        line: index + 1,
        inHistory: false,
        detail: '',
        what: WHAT,
        fix: FIX,
      });
    }
  }
  return {
    detections,
    filesChecked: selection.files.length,
    skippedSynthetic: selection.skippedSynthetic,
    skippedOutOfScope: selection.skippedOutOfScope,
  };
}

export const sp44: LaneZeroCheck = {
  catalogId: 'SP-44',
  looksFor: 'placeholder guards that always allow',
  historyNote: '',
  run,
};

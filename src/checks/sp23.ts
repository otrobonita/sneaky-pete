// SP-23: tainted data is concatenated into a raw-query interface (specification, section 3).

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

const DETECTOR = 'raw-sql-injection';
const PATTERN = /\.(?:query|raw|execute)\s*\(\s*['"`][^)]*['"`]\s*\+/;
const WHAT = 'A request value is concatenated into a raw query.';
const FIX = 'Pass the value as a query parameter instead of concatenating it.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    readCodeLines(file, content).forEach((line, index) => {
      if (!PATTERN.test(line)) return;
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

export const sp23: LaneZeroCheck = {
  catalogId: 'SP-23',
  looksFor: 'raw queries built by concatenation',
  historyNote: '',
  run,
};

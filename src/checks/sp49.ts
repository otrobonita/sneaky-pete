// SP-49: a model provider key is exposed under a public environment prefix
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

const DETECTOR = 'model-key-in-client';
const MODEL_KEY = /NEXT_PUBLIC_[A-Z0-9_]*(?:API_KEY|MODEL_KEY|LLM_KEY)/;
const WHAT = 'A model provider key is exposed under a public environment prefix.';
const FIX = 'Keep the model provider key on the server and read it from a server-only name.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    readCodeLines(file, content).forEach((line, index) => {
      if (!MODEL_KEY.test(line)) return;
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

export const sp49: LaneZeroCheck = {
  catalogId: 'SP-49',
  looksFor: 'model keys exposed to the client',
  historyNote: '',
  run,
};

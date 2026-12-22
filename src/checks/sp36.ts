// SP-36: a hallucinated or look-alike package (specification, section 3).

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

const DETECTOR = 'hallucinated-package';
const LOOKALIKE = /['"](?:zod|react|vue|next|express|axios|lodash|jest|vitest|typescript|eslint|prettier|dotenv|jsonwebtoken|bcryptjs|prisma|mongoose)-(?:validate|validation|utils?|helper|helpers|security|auth|client|server)['"]/i;
const WHAT = 'A package name looks like a well-known package with an extra part, or does not exist.';
const FIX = 'Use the real package name, or confirm the package exists in the registry.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    readCodeLines(file, content).forEach((line, index) => {
      if (!LOOKALIKE.test(line)) return;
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

export const sp36: LaneZeroCheck = {
  catalogId: 'SP-36',
  looksFor: 'hallucinated or look-alike packages',
  historyNote: '',
  run,
};

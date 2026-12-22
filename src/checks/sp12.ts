// SP-12: an issued token has no expiry, or one far beyond the maximum (specification, section 3).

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

const DETECTOR = 'token-never-expires';
const EXPIRY = /\bexpiresIn\s*:\s*['"](\d+)([smhd])['"]/i;
const SECONDS: Readonly<Record<string, number>> = { s: 1, m: 60, h: 3600, d: 86400 };
/** Thirty days: anything longer is beyond a normal maximum for a session token. */
const MAX_SECONDS = 30 * 86400;
const WHAT = 'A token is signed with an expiry far beyond a normal session.';
const FIX = 'Use a short expiry and rotate or revoke the session on the server.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    readCodeLines(file, content).forEach((line, index) => {
      const match = EXPIRY.exec(line);
      if (match === null) return;
      const seconds = Number(match[1]) * (SECONDS[match[2]?.toLowerCase() ?? 's'] ?? 1);
      if (!Number.isFinite(seconds) || seconds <= MAX_SECONDS) return;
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

export const sp12: LaneZeroCheck = {
  catalogId: 'SP-12',
  looksFor: 'tokens without a short expiry',
  historyNote: '',
  run,
};

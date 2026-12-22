// SP-19: a CORS configuration allows credentials together with any origin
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

const DETECTOR = 'cors-credentials-any-origin';
const ORIGIN = /Access-Control-Allow-Origin/i;
const CREDENTIALS = /Access-Control-Allow-Credentials/i;
const WHAT = 'A CORS configuration allows credentials together with any origin.';
const FIX = 'Allow credentials only for an explicit list of origins.';

function reflectsOrigin(line: string): boolean {
  if (/['"]\*['"]/.test(line)) return true;
  if (/headers?\s*\.\s*get\s*\(\s*['"]origin['"]\s*\)/i.test(line)) return true;
  return /\bheaders?\s*\.\s*origin\b/i.test(line);
}

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    const lines = readCodeLines(file, content);
    if (!lines.some((line) => CREDENTIALS.test(line) && /\btrue\b/i.test(line))) continue;
    lines.forEach((line, index) => {
      if (!ORIGIN.test(line) || !reflectsOrigin(line)) return;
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

export const sp19: LaneZeroCheck = {
  catalogId: 'SP-19',
  looksFor: 'CORS that reflects any origin with credentials',
  historyNote: '',
  run,
};

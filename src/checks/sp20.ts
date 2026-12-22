// SP-20: a cookie is set without the HttpOnly, Secure and SameSite flags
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

const DETECTOR = 'insecure-cookie-flags';
const COOKIE = /['"](?:session|sid|token)=|Set-Cookie/i;
const WHAT = 'A cookie is set without the HttpOnly, Secure and SameSite flags.';
const FIX = 'Set the cookie with HttpOnly, Secure and SameSite.';

function hasFlags(line: string): boolean {
  return /HttpOnly/i.test(line) && /Secure/i.test(line) && /SameSite/i.test(line);
}

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    readCodeLines(file, content).forEach((line, index) => {
      if (!COOKIE.test(line) || hasFlags(line)) return;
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

export const sp20: LaneZeroCheck = {
  catalogId: 'SP-20',
  looksFor: 'cookies without secure flags',
  historyNote: '',
  run,
};
